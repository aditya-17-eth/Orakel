#!/usr/bin/env node

const [rpcUrl, admin, arbiter, usdcSac] = process.argv.slice(2);
const accountPattern = /^G[A-Z2-7]{55}$/;
const contractPattern = /^C[A-Z2-7]{55}$/;
const failures = [];

let rpc;
try {
  rpc = new URL(rpcUrl);
} catch {
  failures.push("MAINNET_RPC_URL must be a valid URL");
}

if (rpc?.protocol !== "https:") {
  failures.push("MAINNET_RPC_URL must use HTTPS");
}
if (!accountPattern.test(admin ?? "")) {
  failures.push("MAINNET_ADMIN must be a valid Stellar G address");
}
if (!accountPattern.test(arbiter ?? "")) {
  failures.push("MAINNET_ARBITER must be a valid Stellar G address");
}
if (!contractPattern.test(usdcSac ?? "")) {
  failures.push("MAINNET_USDC_SAC must be a valid Soroban C address");
}
if (admin && arbiter && admin === arbiter) {
  failures.push("MAINNET_ADMIN and MAINNET_ARBITER must be different accounts");
}

if (failures.length > 0) {
  console.error("Invalid Mainnet configuration:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Mainnet RPC and address formats verified.");
