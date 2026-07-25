#!/usr/bin/env node

const [address, network = "mainnet"] = process.argv.slice(2);

if (!/^G[A-Z2-7]{55}$/.test(address ?? "")) {
  console.error("Usage: node scripts/verify-arbiter.mjs G... [mainnet|testnet]");
  process.exit(2);
}
if (!["mainnet", "testnet"].includes(network)) {
  console.error('Network must be "mainnet" or "testnet".');
  process.exit(2);
}

const horizon =
  network === "mainnet"
    ? "https://horizon.stellar.org"
    : "https://horizon-testnet.stellar.org";
const response = await fetch(`${horizon}/accounts/${address}`, {
  headers: { Accept: "application/json" },
});
if (!response.ok) {
  console.error(`Unable to load arbiter account (${response.status}).`);
  process.exit(1);
}

const account = await response.json();
const medium = Number(account.thresholds?.med_threshold ?? 0);
const signers = (account.signers ?? [])
  .map((signer) => ({
    key: String(signer.key),
    weight: Number(signer.weight ?? 0),
  }))
  .filter((signer) => signer.weight > 0);
const totalWeight = signers.reduce((sum, signer) => sum + signer.weight, 0);
const singleSignerCanAuthorize = signers.some(
  (signer) => signer.weight >= medium,
);

const failures = [];
if (medium < 2) failures.push("medium threshold must be at least 2");
if (signers.length < 3) failures.push("at least 3 positive-weight signers are required");
if (totalWeight < medium) failures.push("signer weights cannot meet the medium threshold");
if (singleSignerCanAuthorize) {
  failures.push("one signer can meet the medium threshold alone");
}

if (failures.length > 0) {
  console.error(`Arbiter ${address} is not a safe 2-of-3 account:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  `Arbiter verified on ${network}: ${signers.length} signers, medium threshold ${medium}, total weight ${totalWeight}.`,
);
