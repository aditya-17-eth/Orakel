import { test } from "node:test";
import assert from "node:assert/strict";
import { isPickerDismissal, labelVarial, verifySessionAddress, verifyFreighterNetwork, liquidityError, walletErrorMessage, matchesWalletSession } from "../src/lib/wallet-session.ts";

test("LP errors distinguish disconnected Varial from an uncertain submission", () => {
  const failure = { code: -1, message: "Freighter is not connected" };
  assert.match(liquidityError("Wallet network check", failure), /Varial.*No transaction was sent/);
  assert.match(liquidityError("Submission", failure), /Check activity before retrying/);
  assert.doesNotMatch(liquidityError("Liquidity preview", {}), /object Object/);
});

test("only an explicit wallet picker close is silent", () => {
  assert.equal(isPickerDismissal({ code: -1, message: "The user closed the modal." }), true);
  for (const failure of [null, "closed", new Error("offline"),
    { code: -1, message: "No wallet has been connected." },
    { code: -3, message: "The user closed the modal." }]) {
    assert.equal(isPickerDismissal(failure), false);
  }
});

test("silent Freighter checks reject locked, switched or revoked accounts", async () => {
  const read = result => () => Promise.resolve(result);
  assert.equal(await verifySessionAddress("A", "freighter", read({ address: "A" })), "A");
  for (const result of [{ address: "" }, { address: "B" }, { address: "A", error: "denied" }]) {
    await assert.rejects(verifySessionAddress("A", "freighter", read(result)), /Reconnect/);
  }
  assert.equal(await verifySessionAddress("A", "xbull", assert.fail), "A");
});

test("Varial network checks require the authorized account and a live passphrase", async () => {
  const account = async () => ({ address: "A" });
  assert.equal(await verifyFreighterNetwork("A", account, async () => ({ networkPassphrase: "testnet" })), "testnet");
  await assert.rejects(verifyFreighterNetwork("A", async () => ({ address: "B" }), assert.fail), /Reconnect/);
  await assert.rejects(verifyFreighterNetwork("A", account, async () => ({ networkPassphrase: "", error: { message: "Locked" } })), /Locked/);
  assert.equal(walletErrorMessage({ code: -1, message: "Freighter is not connected" }), "Freighter is not connected");
  assert.equal(walletErrorMessage({}), "No response details available.");
});

test("wallet sessions bind the authorized address to the actual selected adapter", () => {
  const session = { address: "A", walletId: "freighter" };
  assert.equal(matchesWalletSession(session, "A", "freighter"), true);
  assert.equal(matchesWalletSession(session, "A", "xbull"), false);
  assert.equal(matchesWalletSession(session, "B", "freighter"), false);
  assert.equal(matchesWalletSession(null, "A", "freighter"), false);
});

test("Varial keeps the existing Freighter session ID and wallet implementation", () => {
  class Adapter {
    productId = "freighter";
    productUrl = "https://freighter.app";
    productIcon = "";
    productName = "Freighter";
    isAvailable() { return true; }
  }
  const original = new Adapter();
  const wallet = labelVarial(original);
  assert.equal(wallet, original);
  assert.equal(wallet.productName, "Varial Wallet");
  assert.equal(wallet.productId, "freighter");
  assert.equal(wallet.productUrl, "https://varialwallet.com/");
  assert.equal(wallet.isAvailable(), true);
});
