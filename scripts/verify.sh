#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

echo "Checking bot modules"
npm test --prefix "$repo_dir/bots/shared"
npm test --prefix "$repo_dir/bots/keeper"
npm test --prefix "$repo_dir/bots/watcher"
npm test --prefix "$repo_dir/bots/liquidator"

echo "Checking Soroban contract"
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-pool/Cargo.toml" \
  -- --check
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-deployer/Cargo.toml" \
  -- --check
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-market/Cargo.toml" \
  --lib
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-pool/Cargo.toml" \
  --lib
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-deployer/Cargo.toml" \
  --lib

echo "Checking frontend"
npm run lint --prefix "$repo_dir/frontend"
npm exec --prefix "$repo_dir/frontend" -- tsc --noEmit --incremental false
npm run build --prefix "$repo_dir/frontend"

echo "All local verification checks passed."
