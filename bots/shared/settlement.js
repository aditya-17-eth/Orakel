// V1 settlement protocol. No wallet, RPC or filesystem access in this module.
import { createHash } from 'node:crypto';
import { Networks } from '@stellar/stellar-sdk';
import { parseMarket, invertOutcome, Outcome, usdToRaw } from './parse.js';
import { stockAsset, stockPair, stockOracle, stockDecimals, stockInterval } from './kraken-stock.js';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const serialize = value => Buffer.from(JSON.stringify(value) + '\n', 'utf8');
export const labels = ['YES', 'NO', 'VOID'];

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

export function validateDeployment({ abi, network, passphrase, contract, demoContract, demoMarket, invert }) {
  check(['legacy', 'v1'].includes(abi), 'Unknown market ABI');
  check((network === 'testnet' && passphrase === Networks.TESTNET) ||
    (network === 'mainnet' && passphrase === Networks.PUBLIC), 'Network/passphrase mismatch');
  if (invert) {
    check(abi === 'v1' && network === 'testnet' && contract === demoContract &&
      /^C[A-Z2-7]{55}$/.test(contract) && /^(0|[1-9]\d*)$/.test(demoMarket ?? ''),
    'Inversion requires a designated testnet v1 contract and market');
  }
}

export function verifyAbi(market, abi) {
  const v1 = Object.hasOwn(market, 'evidence_hash');
  check(abi === (v1 ? 'v1' : 'legacy'), 'Configured ABI disagrees with market storage');
}

// Require the whole question to match. Legacy markets retain the older grammar.
export function rulesFor(market, { network, contract, oracle, resolution, decimals }) {
  const parsed = parseMarket(market);
  const time = Number(market.resolve_time);
  check(Number.isSafeInteger(time) && Number.isSafeInteger(Number(market.dispute_window)),
    'Unsafe time value in JSON rules');
  challengeDeadline(market.resolve_time, market.dispute_window);
  const iso = new Date(time * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const phrase = {gte:'at or above', gt:'above', lte:'at or below', lt:'below'}[parsed.comparator];
  check(parsed.confident && /^[0-9]+(?:\.[0-9]+)?$/.test(parsed.thresholdUsd) &&
    market.question === 'Will ' + parsed.asset + '/USD be ' + phrase + ' $' + parsed.thresholdUsd + ' at ' + iso + ' UTC?',
  'Unsupported v1 question or inconsistent resolve time (use ungrouped dollar amounts)');
  check(Number.isSafeInteger(resolution) && resolution > 0 && time % resolution === 0, 'Off-grid resolution');
  check(Number.isInteger(decimals) && decimals >= 0 && decimals <= 38, 'Unsupported feed precision');
  check(oracle && contract && ['testnet','mainnet'].includes(network), 'Missing deployment identity');
  // Verify representability before creation, including excess fractional digits.
  parsed.decide(0n, decimals);
  const stock = market.category === 'tokenized_stock';
  if (stock) {
    check(parsed.asset === stockAsset && oracle === stockOracle && decimals === stockDecimals &&
      resolution === stockInterval && Number(market.lock_time) <= time - stockInterval,
    'Invalid tokenized stock source or trading lock');
  }
  return {
    version: 1, network, contract, category: market.category, question: market.question,
    lock_time: Number(market.lock_time), resolve_time: time, dispute_window: Number(market.dispute_window),
    oracle, resolution, decimals, asset: parsed.asset, comparator: parsed.comparator,
    threshold_usd: parsed.thresholdUsd, sampling: stock ? 'closed_candle' : 'exact', secondary: 'advisory only',
    ...(stock ? { source: 'Kraken Spot OHLC', pair: stockPair, asset_class: 'tokenized_asset',
      candle_start: time - stockInterval, candle_end: time, price_field: 'close', require_trades: true } : {}),
    unavailable: 'Retry. Escalate after one hour. If still unavailable after six hours, document the outage and propose VOID for review.',
    void_payout: 'floor((YES + NO) / 2) raw units per position'
  };
}

export const criteriaRef = rules => 'sha256:' + digest(serialize(rules));

export function validateRules(market, feed) {
  const rules = rulesFor(market, feed);
  check(market.criteria_ref === criteriaRef(rules), 'Published criteria do not match the configured rule');
  return rules;
}

export function evaluatePrice(market, feed, observation) {
  const rules = validateRules(market, feed);
  check(observation && observation.queriedTimestamp === rules.resolve_time &&
    observation.sampledTimestamp === rules.resolve_time, 'Missing or mismatched historical tick');
  check(observation.decimals === rules.decimals, 'Unexpected feed precision');
  check(typeof observation.price === 'bigint' && observation.price > 0n &&
    observation.price < (1n << 127n), 'Invalid oracle price');
  if (rules.sampling === 'closed_candle') {
    const candle = observation.candle;
    check(candle && candle.pair === rules.pair && candle.start === rules.candle_start && candle.end === rules.candle_end &&
      Number.isSafeInteger(candle.trades) && candle.trades > 0 && typeof candle.close === 'string' &&
      /^\d+\.\d{2}$/.test(candle.close) && usdToRaw(candle.close, rules.decimals) === observation.price,
    'Missing or mismatched completed candle evidence');
  }
  return parseMarket(market).decide(observation.price, rules.decimals);
}

export function proposal(market, feed, observation, proposer, deployment) {
  validateDeployment(deployment);
  check(deployment.abi === 'v1' && deployment.contract === feed.contract &&
    deployment.network === feed.network, 'Unexpected evidence deployment');
  const expected = evaluatePrice(market, feed, observation);
  const invert = deployment.invert && String(market.id) === deployment.demoMarket;
  const outcome = invert ? invertOutcome(expected) : expected;
  const bundle = {
    version: 1, market_id: String(market.id), proposer, criteria_ref: market.criteria_ref,
    rules: rulesFor(market, feed), observed_at: observation.sampledTimestamp,
    raw_price: observation.price.toString(), proposed_outcome: outcome, demo_inversion: invert,
    ...(observation.candle ? { candle: observation.candle } : {})
  };
  const bytes = serialize(bundle);
  return { bytes, hash: digest(bytes), outcome, expected };
}

// The expected digest and market must be obtained independently of the file.
export function replay(bytes, market, feed) {
  const hash = digest(bytes);
  check(market.evidence_hash && Buffer.from(market.evidence_hash).toString('hex') === hash,
    'Evidence bytes disagree with the on-chain commitment');
  const bundle = JSON.parse(bytes.toString('utf8'));
  check(bundle.version === 1 && bundle.market_id === String(market.id) &&
    bundle.proposer === market.proposer && bundle.criteria_ref === market.criteria_ref &&
    bundle.proposed_outcome === market.proposed_outcome, 'Proposal identity mismatch');
  check(criteriaRef(bundle.rules) === market.criteria_ref, 'Evidence rules mismatch');
  check(typeof bundle.raw_price === 'string' && /^[1-9]\d{0,38}$/.test(bundle.raw_price),
    'Invalid raw price encoding');
  const expected = evaluatePrice(market, feed, {
    queriedTimestamp: Number(market.resolve_time), sampledTimestamp: bundle.observed_at,
    decimals: bundle.rules.decimals, price: BigInt(bundle.raw_price), candle: bundle.candle
  });
  return { hash, integrity: true, expected: labels[expected], proposed: labels[bundle.proposed_outcome],
    agrees: expected === bundle.proposed_outcome,
    settled: market.outcome == null ? null : labels[market.outcome] };
}

// Mirror the Soroban u64 seconds domain without losing precision in JS.
// Local time only schedules attempts. The contract decides against ledger time.
function seconds(value) {
  check(typeof value === 'bigint' || Number.isSafeInteger(value) ||
    (typeof value === 'string' && /^[0-9]{1,20}$/.test(value)), 'Invalid seconds');
  const raw = BigInt(value);
  check(raw >= 0n && raw <= 0xffffffffffffffffn, 'Seconds outside u64 range');
  return raw;
}

export function challengeDeadline(start, window) {
  return seconds(seconds(start) + seconds(window));
}

export function finalizable(market, now) {
  return market.state === 1 && seconds(now) >= challengeDeadline(market.proposal_time, market.dispute_window);
}

export function shouldChallenge(market, expected, watcher, now) {
  return market.state === 1 && market.proposer !== watcher && !finalizable(market, now) &&
    [Outcome.YES, Outcome.NO].includes(expected) && expected !== market.proposed_outcome;
}
