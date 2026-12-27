import * as StellarSdk from "@stellar/stellar-sdk";
import { Buffer } from "buffer";

export const FAUCET_AMOUNT = "25";
export const FAUCET_COOLDOWN_SECONDS = 86400;
export const VUSD_ISSUER = "GB4KN7LR53YXXW63UNEXDJW4752LVTEZHIUWZYLTHFYQW5A4TZWR2DJZ";
export const VUSD_SAC = "CBORQKUZVGXANCLIIY23H2GXGO6ZFEHAEGQ7M3MJLB52LJLNKUAM2OZX";
export const faucetAsset = new StellarSdk.Asset("VUSD", VUSD_ISSUER);
const challengeName = "valantyr_faucet";
const maxAge = 5 * 60 * 1000;

function commitment(address: string, issuedAt: number) {
  return StellarSdk.hash(Buffer.from(JSON.stringify({
    purpose: challengeName, address, issuedAt, network: "testnet", asset: VUSD_SAC, amount: FAUCET_AMOUNT,
  })));
}

export function buildFaucetChallenge(address: string, issuedAt: number) {
  return new StellarSdk.TransactionBuilder(new StellarSdk.Account(address, "0"), {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: StellarSdk.Networks.TESTNET,
  }).addOperation(StellarSdk.Operation.manageData({ name: challengeName, value: commitment(address, issuedAt) }))
    .setTimeout(300).build().toXDR();
}

export function verifyFaucetChallenge(address: string, issuedAt: number, signedXdr: string, now = Date.now()): boolean {
  if (!StellarSdk.StrKey.isValidEd25519PublicKey(address) || !Number.isSafeInteger(issuedAt) ||
      Math.abs(now - issuedAt) > maxAge || signedXdr.length > 8192) return false;
  try {
    const tx = StellarSdk.TransactionBuilder.fromXDR(signedXdr, StellarSdk.Networks.TESTNET);
    if (!(tx instanceof StellarSdk.Transaction) || tx.source !== address || tx.sequence !== "1" || tx.operations.length !== 1) return false;
    const operation = tx.operations[0];
    if (operation.type !== "manageData" || operation.name !== challengeName || !operation.value ||
        (operation.source && operation.source !== address)) return false;
    if (!Buffer.from(operation.value).equals(commitment(address, issuedAt))) return false;
    const key = StellarSdk.Keypair.fromPublicKey(address);
    return tx.signatures.some(signature => key.verify(tx.hash(), signature.signature()));
  } catch {
    return false;
  }
}
