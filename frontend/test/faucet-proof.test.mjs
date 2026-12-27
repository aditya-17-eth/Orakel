import test from "node:test";
import assert from "node:assert/strict";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { buildFaucetChallenge, verifyFaucetChallenge, faucetAsset, VUSD_SAC } from "../src/lib/faucet-proof.ts";

test("VUSD claims bind an exact testnet wallet, purpose and fresh signature", () => {
  const key = Keypair.random();
  const other = Keypair.random();
  const issuedAt = 1_800_000_000_000;
  const tx = TransactionBuilder.fromXDR(buildFaucetChallenge(key.publicKey(), issuedAt), Networks.TESTNET);
  tx.sign(key);
  const xdr = tx.toXDR();
  assert.equal(verifyFaucetChallenge(key.publicKey(), issuedAt, xdr, issuedAt), true);
  assert.equal(verifyFaucetChallenge(other.publicKey(), issuedAt, xdr, issuedAt), false);
  assert.equal(verifyFaucetChallenge(key.publicKey(), issuedAt + 1, xdr, issuedAt + 1), false);
  assert.equal(verifyFaucetChallenge(key.publicKey(), issuedAt, xdr, issuedAt + 301000), false);
  const unsigned = buildFaucetChallenge(key.publicKey(), issuedAt);
  assert.equal(verifyFaucetChallenge(key.publicKey(), issuedAt, unsigned, issuedAt), false);
  assert.equal(faucetAsset.contractId(Networks.TESTNET), VUSD_SAC);
});
