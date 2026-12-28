import test from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { faucetAsset } from "../src/lib/faucet-proof.ts";
import { trustlineSigningError, trustlineSigningRequirements, trustlineSubmissionError } from "../src/lib/faucet-trustline.ts";

test("trustline requires the actual signing threshold without counting duplicate signatures", () => {
  const source = Keypair.random();
  const other = Keypair.random();
  const tx = new TransactionBuilder(new Account(source.publicKey(), "10"), {
    fee: "100", networkPassphrase: Networks.TESTNET,
  }).addOperation(Operation.changeTrust({ asset: faucetAsset })).setTimeout(120).build();
  const signer = key => ({ key: key.publicKey(), type: "ed25519_public_key", weight: 1 });
  const account = { thresholds: { low_threshold: 1, med_threshold: 2 }, signers: [signer(source), signer(other)] };

  assert.deepEqual(trustlineSigningRequirements(account, source.publicKey()), { requiredWeight: 2, walletWeight: 1 });
  tx.sign(source);
  assert.match(trustlineSigningError(account, tx), /requires signing weight 2.*supplied weight 1/);
  assert.equal(trustlineSigningError({ ...account, thresholds: { low_threshold: 1, med_threshold: 1 } }, tx), null);
  assert.equal(trustlineSigningError({ ...account, signers: [{ key: source.publicKey(), type: "preauth_tx", weight: 2 }] }, tx), null);
  tx.sign(source);
  assert.match(trustlineSigningError(account, tx), /supplied weight 1/);
  tx.sign(other);
  assert.equal(trustlineSigningError(account, tx), null);
});

test("Horizon trustline errors explain authorization, reserve and sequence issues", () => {
  const failure = (transaction, operations = []) => ({ response: { data: { extras: {
    result_codes: { transaction, operations },
  } } } });
  assert.match(trustlineSubmissionError(failure("tx_bad_auth")), /multisig/);
  assert.match(trustlineSubmissionError(failure("tx_failed", ["op_bad_auth"])), /signatures/);
  assert.match(trustlineSubmissionError(failure("tx_failed", ["op_low_reserve"])), /more available test XLM/);
  assert.match(trustlineSubmissionError(failure("tx_bad_seq")), /sequence changed/);
  assert.equal(trustlineSubmissionError(new Error("Wallet disconnected")), null);
});
