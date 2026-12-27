#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
# All contract crates use the same Soroban SDK toolchain. Sharing one target
# avoids compiling identical dependencies into four multi-gigabyte directories.
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$repo_dir/target}"

echo "Checking bot modules"
npm audit --prefix "$repo_dir/bots/shared" --omit=dev --audit-level=high
npm audit --prefix "$repo_dir/bots/keeper" --omit=dev --audit-level=high
npm audit --prefix "$repo_dir/bots/watcher" --omit=dev --audit-level=high
npm audit --prefix "$repo_dir/bots/liquidator" --omit=dev --audit-level=high
npm test --prefix "$repo_dir/bots/shared"
npm test --prefix "$repo_dir/bots/keeper"
npm test --prefix "$repo_dir/bots/watcher"
npm test --prefix "$repo_dir/bots/liquidator"

echo "Checking Soroban contract"
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-market-hardened/Cargo.toml" \
  -- --check
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-deployer/Cargo.toml" \
  -- --check
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-pool/Cargo.toml" \
  -- --check
cargo fmt --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-deployer/Cargo.toml" \
  -- --check
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-market-hardened/Cargo.toml" \
  --lib --locked
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-deployer/Cargo.toml" \
  --lib --locked
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-pool/Cargo.toml" \
  --lib --locked
cargo test --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-deployer/Cargo.toml" \
  --lib --locked
cargo build --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-market-hardened/Cargo.toml" \
  --target wasm32v1-none --release --locked
cargo build --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/prediction-deployer/Cargo.toml" \
  --target wasm32v1-none --release --locked
cargo build --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-pool/Cargo.toml" \
  --target wasm32v1-none --release --locked
cargo build --manifest-path \
  "$repo_dir/contracts/orakel-contracts/contracts/leverage-deployer/Cargo.toml" \
  --target wasm32v1-none --release --locked

echo "Checking frontend"
npm audit --prefix "$repo_dir/frontend" --omit=dev --audit-level=high
npm run lint --prefix "$repo_dir/frontend"
npm exec --prefix "$repo_dir/frontend" -- \
  tsc --project "$repo_dir/frontend/tsconfig.json" --noEmit --incremental false
npm run build --prefix "$repo_dir/frontend"

echo "All local verification checks passed."
