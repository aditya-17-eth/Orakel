import assert from 'node:assert/strict';
import test from 'node:test';
import { stockFeed, stockObservation, stockPair, stockUrl } from '../kraken-stock.js';
import { criteriaRef, evaluatePrice, proposal, replay, rulesFor } from '../settlement.js';
import { Networks } from '@stellar/stellar-sdk';

const end = 1799078400;
const start = end - 3600;
const contract = 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT';
const feed = stockFeed('testnet', contract);
const candle = (time, close, trades) => [time, close, close, close, close, close, '1.00', trades];
const response = (...rows) => ({ error: [], result: { [stockPair]: rows } });
const historical = (close, trades = 4) => response(candle(start, close, trades), candle(end, '999.99', 1));
const market = {
  id: 8, category: 'tokenized_stock', question: 'Will NVDAX/USD be at or above $142 at 2027-01-04 16:00:00 UTC?',
  resolve_time: end, lock_time: start - 60, dispute_window: 7200,
};
market.criteria_ref = criteriaRef(rulesFor(market, feed));

test('requires the exact, completed and traded NVDAx/USD candle', () => {
  const url = stockUrl(start);
  assert.equal(url.searchParams.get('asset_class'), 'tokenized_asset');
  assert.equal(url.searchParams.get('pair'), 'NVDAx/USD');
  assert.equal(stockObservation(historical('142.00'), end, end - 1), null);
  assert.equal(stockObservation(response(candle(start, '142.00', 1)), end, end), null);
  assert.equal(stockObservation(historical('142.00', 0), end, end), null);
  assert.equal(stockObservation(response(candle(start - 3600, '145.00', 1), candle(end, '145.00', 1)), end, end), null);
  assert.throws(() => stockObservation(historical('142.0001'), end, end), /precision/);
  assert.equal(stockObservation(historical('142.00'), end, end).price, 14200n);
});

test('exact close decides the threshold and evidence binds the eligible candle', () => {
  const equal = stockObservation(historical('142.00'), end, end);
  const below = stockObservation(historical('141.99'), end, end);
  assert.equal(evaluatePrice(market, feed, equal), 0);
  assert.equal(evaluatePrice(market, feed, below), 1);
  assert.throws(() => evaluatePrice(market, feed, { ...equal, candle: { ...equal.candle, trades: 0 } }), /candle evidence/);
  assert.throws(() => rulesFor({ ...market, lock_time: start + 1 }, feed), /trading lock/);
  const proposer = 'test-payer';
  const evidence = proposal(market, feed, equal, proposer, {
    network: 'testnet', passphrase: Networks.TESTNET, contract, abi: 'v1',
  });
  assert.equal(replay(evidence.bytes, { ...market, proposer, proposed_outcome: 0,
    evidence_hash: Buffer.from(evidence.hash, 'hex') }, feed).expected, 'YES');
});
