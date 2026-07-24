// Permissionless leverage liquidator.
//
// Every pass simulates `liquidate` for each open position. The leverage
// contract performs the real market sale inside simulation and reverts when
// executable proceeds prove the position healthy, so this worker never trusts
// an off-chain spot-price approximation. No Telegram integration lives here;
// process logs are intended for the deployment platform's alerting pipeline.

import {
  InvokeError,
  invoke,
  loadKeypair,
  simulate,
} from '../shared/index.js';
import { LEVERAGE_CONTRACT_ID } from '../shared/config.js';
import { addr, i128, u64 } from '../shared/scval.js';
import {
  isExpectedLiquidationError,
  isOpenPosition,
} from './policy.js';

const LOOP_MS = Number(process.env.LIQUIDATOR_POLL_MS ?? '30000');
const HEARTBEAT_MS = 10 * 60_000;

let signer;
let lastHeartbeat = 0;

function validateConfig() {
  if (!/^C[A-Z2-7]{55}$/.test(LEVERAGE_CONTRACT_ID)) {
    throw new Error(
      'LEVERAGE_CONTRACT_ID must be a Stellar contract ID beginning with C.'
    );
  }
  if (!Number.isInteger(LOOP_MS) || LOOP_MS < 5_000) {
    throw new Error('LIQUIDATOR_POLL_MS must be an integer of at least 5000.');
  }
}

async function tryLiquidate(positionId) {
  try {
    const { hash, returnValue } = await invoke(
      LEVERAGE_CONTRACT_ID,
      'liquidate',
      [addr(signer.publicKey()), u64(positionId), i128(0n)],
      { signer }
    );
    console.info(
      `[liquidator] liquidated position ${positionId} tx=${hash}`,
      returnValue ?? ''
    );
    return true;
  } catch (error) {
    if (
      error instanceof InvokeError &&
      isExpectedLiquidationError(error)
    ) {
      return false;
    }
    console.error(
      `[liquidator] position ${positionId} failed:`,
      error?.message ?? error
    );
    return false;
  }
}

export async function runPass() {
  let open = 0;
  let liquidated = 0;
  let index = 0;

  while (true) {
    const count = Number(
      await simulate(LEVERAGE_CONTRACT_ID, 'active_position_count', [])
    );
    if (index >= count) break;
    let id;
    try {
      id = Number(
        await simulate(LEVERAGE_CONTRACT_ID, 'active_position_id', [
          u64(index),
        ])
      );
    } catch (error) {
      console.error(
        `[liquidator] failed to read active index ${index}:`,
        error?.message ?? error
      );
      index += 1;
      continue;
    }
    let position;
    try {
      position = await simulate(
        LEVERAGE_CONTRACT_ID,
        'get_position',
        [u64(id)]
      );
    } catch (error) {
      console.error(
        `[liquidator] failed to read position ${id}:`,
        error?.message ?? error
      );
      continue;
    }
    if (!isOpenPosition(position)) {
      index += 1;
      continue;
    }
    open += 1;
    if (await tryLiquidate(id)) {
      liquidated += 1;
      // The contract swaps the final active ID into this index.
      continue;
    }
    index += 1;
  }

  if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
    lastHeartbeat = Date.now();
    console.info(
      `[liquidator] alive scanned=${open} liquidated=${liquidated}`
    );
  }
}

async function loop() {
  try {
    await runPass();
  } catch (error) {
    console.error('[liquidator] pass failed:', error?.message ?? error);
  } finally {
    setTimeout(loop, LOOP_MS);
  }
}

async function main() {
  validateConfig();
  signer = loadKeypair('LIQUIDATOR_SECRET');
  lastHeartbeat = Date.now();
  console.info(`[liquidator] started as ${signer.publicKey()}`);
  await loop();
}

if (process.env.NODE_ENV !== 'test') {
  main().catch((error) => {
    console.error('[liquidator] fatal:', error);
    process.exitCode = 1;
  });
}
