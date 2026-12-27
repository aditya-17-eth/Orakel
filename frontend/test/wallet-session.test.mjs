import { test } from "node:test";
import assert from "node:assert/strict";
import { isPickerDismissal, labelVarial, verifySessionAddress } from "../src/lib/wallet-session.ts";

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
