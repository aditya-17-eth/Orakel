import * as StellarSdk from "@stellar/stellar-sdk";
import crypto from "node:crypto";
import { config } from "./stellar";
import {
  CHALLENGE_DATA_NAME,
  CHALLENGE_TTL_MS,
  canonicalProfileString,
  type Profile,
  type ProfileInput,
} from "./profile";

export interface ProfileRow {
  wallet_address: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  updated_at?: string;
}

export function rowToProfile(r: ProfileRow): Profile {
  return {
    address: r.wallet_address,
    displayName: r.display_name ?? "",
    avatarUrl: r.avatar_url ?? "",
    bio: r.bio ?? "",
    updatedAt: r.updated_at,
  };
}

/**
 * Verify the signed ownership challenge: fresh timestamp, the manageData
 * commitment matches the submitted profile, and a valid ed25519 signature from
 * the claimed address. Never touches the network — the tx is not submittable.
 */
export function verifyProfileChallenge(
  address: string,
  input: ProfileInput,
  issuedAt: number,
  signedXdr: string
): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(issuedAt) || Math.abs(Date.now() - issuedAt) > CHALLENGE_TTL_MS) {
    return { ok: false, error: "Challenge expired — sign and submit again." };
  }

  let tx: StellarSdk.Transaction;
  try {
    const parsed = StellarSdk.TransactionBuilder.fromXDR(signedXdr, config.networkPassphrase);
    if (!(parsed instanceof StellarSdk.Transaction)) {
      return { ok: false, error: "Unexpected challenge transaction type." };
    }
    tx = parsed;
  } catch {
    return { ok: false, error: "Malformed challenge transaction." };
  }

  if (tx.source !== address) {
    return { ok: false, error: "Challenge source does not match the address." };
  }

  const op = tx.operations[0];
  if (!op || op.type !== "manageData" || op.name !== CHALLENGE_DATA_NAME || !op.value) {
    return { ok: false, error: "Challenge is missing the expected commitment." };
  }

  const expected = crypto
    .createHash("sha256")
    .update(canonicalProfileString(address, input, issuedAt))
    .digest();
  const got = Buffer.isBuffer(op.value) ? op.value : Buffer.from(op.value as Uint8Array);
  if (!expected.equals(got)) {
    return { ok: false, error: "Signed payload does not match the submitted profile." };
  }

  let kp: StellarSdk.Keypair;
  try {
    kp = StellarSdk.Keypair.fromPublicKey(address);
  } catch {
    return { ok: false, error: "Invalid wallet address." };
  }
  const hash = tx.hash();
  const signed = tx.signatures.some((s) => {
    try {
      return kp.verify(hash, s.signature());
    } catch {
      return false;
    }
  });
  if (!signed) {
    return { ok: false, error: "Signature verification failed." };
  }

  return { ok: true };
}
