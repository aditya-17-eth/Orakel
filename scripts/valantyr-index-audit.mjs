// Read only. Check an indexed P1 frontend against the archived market receipts.
// The three archived markets must remain reproducible after further markets open.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const run = JSON.parse(readFileSync(new URL('../docs/valantyr/12-validation/runs/p1.json', import.meta.url)));
const wallet = JSON.parse(readFileSync(new URL('../docs/valantyr/12-validation/runs/wallet-2.json', import.meta.url)));
assert.equal(run.contract, wallet.contract);
assert.equal(run.accounts.trader, wallet.trader);
assert.equal(run.accounts.admin, wallet.admin);
const port = Number(process.argv[2] ?? 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536, 'Expected a local frontend port');
async function get(path) {
  const response = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
    signal: AbortSignal.timeout(15000), redirect: 'error',
  });
  assert.equal(response.status, 200, path);
  const body = await response.json();
  assert.notEqual(body.configured, false, 'Indexer unavailable for ' + path);
  return body;
}

const transactions = new Set();
const ids = new Set();
const expected = { trader: [], admin: [] };
let count = 0;
for (const [tag, market] of Object.entries(run.markets)) {
  ids.add(String(market.id));
  const path = 'markets/' + market.id;
  const { events } = await get(path + '/timeline');
  const { points, totalVolume } = await get(path + '/trades?range=ALL');
  const steps = [
    ['mkt_new', 'create'], ['buy', 'buy-yes'], ['buy', 'buy-no'],
    ['propose', 'propose'], ['evidence', 'propose'],
    ...(tag === 'challenge' ? [['dispute', 'dispute'], ['arb_res', 'arbitrate']] : [['final', 'finalize']]),
    ['claim', 'claim'], ['claim_lp', 'lp'],
  ];
  assert.deepEqual(events.map(x => x.name), steps.map(([name]) => name), tag);
  for (const [i, event] of events.entries()) {
    const receipt = run.tx[tag + '-' + steps[i][1]];
    assert.equal(event.txHash, receipt.hash, tag + ' ' + event.name);
    assert.equal(event.ledger, receipt.ledger);
    transactions.add(event.txHash);
    if (['buy', 'claim', 'claim_lp'].includes(event.name)) {
      const role = event.name === 'claim_lp' ? 'admin' : 'trader';
      assert.equal(event.actor, run.accounts[role]);
      expected[role].push(event.txHash);
    }
  }
  assert.deepEqual(points.map(p => p.txHash), events.slice(1, 3).map(e => e.txHash));
  assert.equal(totalVolume, 30);
  assert.equal(events[4].evidenceHash, market.evidence_hash);
  assert.equal(events[3].outcome, market.receiptAfterClaims.proposed_outcome);
  assert.equal(events.at(-3).outcome, market.receiptAfterClaims.final_outcome);
  assert.equal(events.at(-2).amount, Number(market.claimRaw) / 1e7);
  assert.equal(events.at(-1).amount, Number(market.lpRaw) / 1e7);
  count += events.length;
}
// Market 2 also exercises sell, partial liquidity removal and two LP payouts.
const walletId = String(wallet.market.id);
ids.add(walletId);
const history = await get('markets/' + walletId + '/timeline');
assert.deepEqual(history.events.map(e => [e.name, e.ledger, e.txHash]),
  wallet.events.map(e => [e.name, e.ledger, e.tx_hash]));
const trades = await get('markets/' + walletId + '/trades?range=ALL');
const archiveTrades = wallet.events.filter(e => ['buy','sell'].includes(e.name));
assert.deepEqual(trades.points.map(p => [p.action, p.txHash, Math.round(p.volume * 1e7)]),
  archiveTrades.map(e => [e.name, e.tx_hash, Number(e.data[e.name === 'buy' ? 1 : 2])]));
assert.equal(Math.round(trades.totalVolume * 1e7), 310418146);
for (const [i,e] of wallet.events.entries()) {
  const observed = history.events[i];
  transactions.add(e.tx_hash);
  if (e.name === 'evidence') assert.equal(observed.evidenceHash, e.data);
  if (e.name === 'propose' || e.name === 'final') assert.equal(observed.outcome, e.data);
  if (e.name === 'liq_rem') assert.equal(observed.lpSharesBurned, Number(e.data) / 1e7);
  if (['liq_add','claim','claim_lp'].includes(e.name)) assert.equal(observed.amount, Number(e.data) / 1e7);
  if (['buy','sell','liq_add','liq_rem','claim','claim_lp'].includes(e.name)) {
    const role = e.topics[2] === wallet.trader ? 'trader' : 'admin';
    assert.equal(observed.actor, run.accounts[role]);
    expected[role].push(e.tx_hash);
  }
}
count += history.events.length;
assert.equal(count,29);
assert.equal(transactions.size,26);
for (const [role, hashes] of Object.entries(expected)) {
  const { activity } = await get('portfolio/' + run.accounts[role] + '/activity');
  const original = activity.filter(row => ids.has(row.marketId));
  assert.deepEqual(original.map(row => row.txHash).sort(), hashes.sort(), role);
}
const leaderboard = await get('leaderboard');
assert.equal(leaderboard.status, 'ok');
const trader = leaderboard.rows.find(x => x.wallet === run.accounts.trader);
assert(trader, 'Expected the rehearsal trader in the ranked accounts');
assert(trader.trades >= 7 && trader.markets >= 3 && BigInt(trader.volume) >= 910418146n);
console.log('P1 history matches', { events: count, transactions: transactions.size,
  trader: expected.trader.length, admin: expected.admin.length,
  rankedTrades: trader.trades, rankedVolumeRaw: trader.volume });
