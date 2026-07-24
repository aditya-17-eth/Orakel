"use client";

import * as StellarSdk from "@stellar/stellar-sdk";
import { config } from "./stellar";
import {
  CHALLENGE_DATA_NAME,
  canonicalProfileString,
  type ProfileInput,
} from "./profile";

async function sha256(input: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes.buffer as ArrayBuffer);
  return new Uint8Array(digest);
}

/**
 * Build the never-submittable ownership challenge. It's a Stellar transaction
 * sourced by the user's own address with a single manageData op whose value is
 * sha256(canonical profile payload + issuedAt). The wallet signs it via the
 * normal signTransaction path; the server verifies the signature + the commitment
 * without ever submitting it (sequence "0", so it can't land on-chain).
 */
export async function buildProfileChallengeXdr(
  address: string,
  input: ProfileInput,
  issuedAt: number
): Promise<string> {
  const digest = await sha256(canonicalProfileString(address, input, issuedAt));
  const tx = new StellarSdk.TransactionBuilder(new StellarSdk.Account(address, "0"), {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      StellarSdk.Operation.manageData({
        name: CHALLENGE_DATA_NAME,
        value: Buffer.from(digest),
      })
    )
    .setTimeout(300)
    .build();
  return tx.toXDR();
}
