import { NextRequest, NextResponse } from "next/server";
import * as StellarSdk from "@stellar/stellar-sdk";
import { IS_P1, P1 } from "@/lib/networks";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { trustlineSigningRequirements } from "@/lib/faucet-trustline";
import { FAUCET_AMOUNT, FAUCET_COOLDOWN_SECONDS, faucetAsset, VUSD_ISSUER, VUSD_SAC, verifyFaucetChallenge } from "@/lib/faucet-proof";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const horizon = new StellarSdk.Horizon.Server("https://horizon-testnet.stellar.org");
const options = { headers: { "Cache-Control": "no-store" } };
const walletKey = (address: string) => "vusd:" + address;

function distributor() {
  if (!IS_P1 || !process.env.VUSD_FAUCET_SECRET || faucetAsset.contractId(StellarSdk.Networks.TESTNET) !== VUSD_SAC) return null;
  try {
    const key = StellarSdk.Keypair.fromSecret(process.env.VUSD_FAUCET_SECRET);
    return key.publicKey() === VUSD_ISSUER || key.publicKey() === P1.admin ? null : key;
  } catch {
    return null;
  }
}

function httpStatus(error: unknown): number | undefined {
  const e = error as { response?: { status?: number }; status?: number } | null;
  return e?.response?.status ?? e?.status;
}

async function accountStatus(address: string) {
  try {
    const account = await horizon.loadAccount(address);
    const line = account.balances.find(b => (b.asset_type === "credit_alphanum4" || b.asset_type === "credit_alphanum12") &&
      b.asset_code === faucetAsset.getCode() && b.asset_issuer === faucetAsset.getIssuer());
    return {
      exists: true, hasTrustline: !!line, balance: line?.balance ?? "0",
      trustlineSigning: trustlineSigningRequirements(account, address),
    };
  } catch (error) {
    if (httpStatus(error) === 404) return { exists: false, hasTrustline: false, balance: "0" };
    throw error;
  }
}

export async function GET(req: NextRequest) {
  const supabase = getSupabaseAdmin();
  const configured = !!distributor() && !!supabase;
  const address = req.nextUrl.searchParams.get("address");
  if (!address) return NextResponse.json({ configured, amount: FAUCET_AMOUNT }, options);
  if (!StellarSdk.StrKey.isValidEd25519PublicKey(address)) return NextResponse.json({ error: "Invalid wallet address." }, { ...options, status: 400 });
  if (!IS_P1) return NextResponse.json({ configured: false, amount: FAUCET_AMOUNT }, options);
  try {
    const status = await accountStatus(address);
    let nextAvailableAt: string | null = null;
    if (configured && supabase) {
      const { data, error } = await supabase.from("faucet_requests").select("last_requested_at").eq("wallet", walletKey(address)).maybeSingle();
      if (error) return NextResponse.json({ configured: false, amount: FAUCET_AMOUNT, ...status, error: "Faucet storage unavailable." }, options);
      if (data?.last_requested_at) {
        const next = Date.parse(data.last_requested_at) + FAUCET_COOLDOWN_SECONDS * 1000;
        if (next > Date.now()) nextAvailableAt = new Date(next).toISOString();
      }
    }
    return NextResponse.json({ configured, amount: FAUCET_AMOUNT, ...status, nextAvailableAt }, options);
  } catch {
    return NextResponse.json({ error: "Testnet account data unavailable." }, { ...options, status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const sender = distributor();
  const supabase = getSupabaseAdmin();
  if (!sender || !supabase) return NextResponse.json({ error: "The test VUSD faucet is not configured." }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || typeof body.address !== "string" || typeof body.issuedAt !== "number" ||
      typeof body.signedXdr !== "string" || !verifyFaucetChallenge(body.address, body.issuedAt, body.signedXdr)) {
    return NextResponse.json({ error: "Sign a fresh claim from the connected testnet wallet." }, { status: 401 });
  }
  const address = body.address;
  if ([VUSD_ISSUER, P1.admin, sender.publicKey()].includes(address)) return NextResponse.json({ error: "This account is not eligible for the test faucet." }, { status: 400 });

  const key = walletKey(address);
  const senderLock = "vusd:distributor:" + sender.publicKey();
  let lockedAt: string | null = null;
  let claimedAt: string | null = null;
  let uncertain = false;
  try {
    const recipient = await accountStatus(address);
    if (!recipient.exists || !recipient.hasTrustline) return NextResponse.json({ error: "Fund your testnet account and add the VUSD trustline first." }, { status: 409 });

    // Serialize the funded distributor across server instances using the atomic
    // existing faucet-slot RPC. A crash retains the short lock until expiry.
    const { data: lock, error: lockError } = await supabase.rpc("claim_faucet_slot", { p_wallet: senderLock, p_cooldown_seconds: 90 });
    if (lockError) throw new Error("Faucet storage unavailable.");
    if (!lock?.[0]?.allowed) return NextResponse.json({ error: "The faucet is processing another claim. Try again shortly." }, { status: 429 });
    lockedAt = lock[0].next_available_at;

    const source = await horizon.loadAccount(sender.publicKey());
    const available = source.balances.find(b => (b.asset_type === "credit_alphanum4" || b.asset_type === "credit_alphanum12") &&
      b.asset_code === "VUSD" && b.asset_issuer === VUSD_ISSUER);
    if (!available || Number(available.balance) < Number(FAUCET_AMOUNT)) return NextResponse.json({ error: "The test VUSD faucet needs replenishing." }, { status: 503 });

    const { data: slot, error: slotError } = await supabase.rpc("claim_faucet_slot", { p_wallet: key, p_cooldown_seconds: FAUCET_COOLDOWN_SECONDS });
    if (slotError) throw new Error("Faucet storage unavailable.");
    if (!slot?.[0]?.allowed) return NextResponse.json({ error: "You have already claimed test VUSD within 24 hours.", nextAvailableAt: slot?.[0]?.next_available_at }, { status: 429 });
    claimedAt = slot[0].next_available_at;

    const tx = new StellarSdk.TransactionBuilder(source, { fee: StellarSdk.BASE_FEE, networkPassphrase: StellarSdk.Networks.TESTNET })
      .addOperation(StellarSdk.Operation.payment({ destination: address, asset: faucetAsset, amount: FAUCET_AMOUNT }))
      .setTimeout(60).build();
    tx.sign(sender);
    uncertain = true;
    const result = await horizon.submitTransaction(tx);
    uncertain = false;
    return NextResponse.json({ ok: true, amount: FAUCET_AMOUNT, hash: result.hash }, options);
  } catch (error) {
    // A definitive Horizon rejection can be retried. A transport failure may
    // have landed, so retain the cooldown until the transaction is reconciled.
    if (uncertain && httpStatus(error) === 400) uncertain = false;
    if (claimedAt && !uncertain) await supabase.from("faucet_requests").delete()
      .eq("wallet", key).eq("last_requested_at", claimedAt);
    return NextResponse.json({ error: uncertain
      ? "Confirmation unavailable. Check your testnet wallet balance and transaction history before retrying."
      : "The test VUSD claim could not be completed. Check your trustline and retry.", uncertain }, { status: uncertain ? 503 : 502 });
  } finally {
    // On uncertainty, retain the short distributor lock to avoid building
    // another transaction from an ambiguous source sequence.
    if (lockedAt && !uncertain) await supabase.from("faucet_requests").delete()
      .eq("wallet", senderLock).eq("last_requested_at", lockedAt);
  }
}
