#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

: "${MAINNET_RPC_URL:?Set MAINNET_RPC_URL to a trusted Stellar Mainnet RPC endpoint.}"
: "${MAINNET_ADMIN:?Set MAINNET_ADMIN to the intended G... admin account.}"
: "${MAINNET_ARBITER:?Set MAINNET_ARBITER to the intended 2-of-3 G... arbiter account.}"
: "${MAINNET_USDC_SAC:?Set MAINNET_USDC_SAC to the verified Mainnet USDC SAC.}"

node "$repo_dir/scripts/verify-mainnet-config.mjs" \
  "$MAINNET_RPC_URL" "$MAINNET_ADMIN" "$MAINNET_ARBITER" "$MAINNET_USDC_SAC"

echo "Verifying production dependency severity gate"
npm audit --prefix "$repo_dir/frontend" --omit=dev --audit-level=high

echo "Verifying arbiter signer thresholds"
node "$repo_dir/scripts/verify-arbiter.mjs" "$MAINNET_ARBITER" mainnet

echo "Running complete local verification"
"$repo_dir/scripts/verify.sh"

echo "Mainnet code preflight passed."
echo "Deployment must still use both atomic deployer contracts, independently verify"
echo "the USDC SAC, and complete an independent contract/security review."
