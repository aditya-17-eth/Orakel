"use client";

import * as StellarSdk from "@stellar/stellar-sdk";
import { config } from "./stellar";
import {
  WALLET_ACTION_DATA_NAME,
  canonicalWalletAction,
  type WalletActionPayload,
} from "./wallet-action";

async function sha256(input: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes.buffer as ArrayBuffer
  );
  return new Uint8Array(digest);
}

export async function buildWalletActionChallengeXdr(
  action: string,
  address: string,
  payload: WalletActionPayload,
  issuedAt: number
): Promise<string> {
  const digest = await sha256(
    canonicalWalletAction(action, address, payload, issuedAt)
  );
  return new StellarSdk.TransactionBuilder(
    new StellarSdk.Account(address, "0"),
    {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: config.networkPassphrase,
    }
  )
    .addOperation(
      StellarSdk.Operation.manageData({
        name: WALLET_ACTION_DATA_NAME,
        value: Buffer.from(digest),
      })
    )
    .setTimeout(300)
    .build()
    .toXDR();
}
