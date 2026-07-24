import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isExpectedLiquidationError,
  isOpenPosition,
} from './policy.js';

test('only open positions are scanned', () => {
  assert.equal(isOpenPosition({ status: 0 }), true);
  assert.equal(isOpenPosition({ status: 1 }), false);
  assert.equal(isOpenPosition(null), false);
});

test('normal liquidation races are ignored but unknown failures are surfaced', () => {
  assert.equal(isExpectedLiquidationError({ code: 12 }), true);
  assert.equal(isExpectedLiquidationError({ code: 13 }), true);
  assert.equal(isExpectedLiquidationError({ code: 17 }), true);
  assert.equal(isExpectedLiquidationError({ code: 23 }), false);
  assert.equal(isExpectedLiquidationError(new Error('rpc down')), false);
});
