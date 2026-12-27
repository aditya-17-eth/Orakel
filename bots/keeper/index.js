// Keeper bot: proposes outcomes for open price markets past resolve_time.
//
// One job, its own key (KEEPER_SECRET), a 60s loop, a 10-minute Telegram
// heartbeat, and Telegram on every action and every error. It never proposes
// twice (only Open markets qualify) and never proposes on uncertainty (an
// unparseable question, an untracked asset, or a missing oracle sample all
// alert-and-skip). LIE_MODE inverts the outcome for the adversarial test.
//
// Legacy deployments keep their existing ABI. V1 requires a published rule
// for an exact historical tick and commits the evidence bytes in propose.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHealth, heartbeat, supervise } from '../shared/operations.js';
import { proposalJournal } from './journal.js';
import { simulate, invoke, InvokeError, sendTelegram, loadKeypair, formatCriteriaLink } from '../shared/index.js';
import { xdr, u64, u32, addr } from '../shared/scval.js';
import { CONTRACT_ID, LIE_MODE, deployment, checkDeployment, submitServer, server } from '../shared/config.js';
import { proposal, evaluatePrice, validateRules, verifyAbi } from '../shared/settlement.js';
import { saveBytes, recordProposal } from '../shared/evidence-files.js';
import { feedFor, getSupportedAssets, priceAt, roundToBoundary } from '../shared/reflector.js';
import { oracleForCategory } from '../shared/oracle.js';
import { stockAsset, stockFeed, stockOracle, stockPriceAt } from '../shared/kraken-stock.js';
import { parseMarket, Outcome } from '../shared/parse.js';
import { pinEvidence, pinBytes } from './pinata.js';

const LOOP_MS = 60_000;
const HEARTBEAT_MS = 10 * 60_000;
const MARKET_STATE_OPEN = 0;

const OUTCOME_NAME = { [Outcome.YES]: 'YES', [Outcome.NO]: 'NO', [Outcome.VOID]: 'VOID' };
const CMP_TEXT = { gte: '>=', gt: '>', lte: '<=', lt: '<' };

const checking = process.argv.includes('--check');
const scope = deployment.network + ':' + CONTRACT_ID;
const directory = join(process.env.KEEPER_STATE_DIR ??
  fileURLToPath(new URL('./.valantyr-keeper/', import.meta.url)), deployment.network, CONTRACT_ID);
const health = join(directory, 'health.json');
let keeper;
let degraded = false;

async function notify(message) {
  if (checking) { console.info(message); return; }
  return sendTelegram(message);
}
let lastHeartbeat = 0;

// Per-market alert dedup: the last reason we alerted about for each market.
// A market whose situation is unchanged (e.g. market 0 with no oracle data)
// alerts once and then stays silent — the 10-min heartbeat proves liveness.
// A *changed* reason re-alerts; a successful proposal clears the entry.
const lastAlertReason = new Map();

/**
 * Send a per-market alert only when its reason differs from the last one sent
 * for that market. Non-action notifications (skips, errors) go through here so
 * a persistent condition can't spam the group every 60s.
 */
async function alertOnce(id, reasonKey, message) {
  degraded = true;
  if (lastAlertReason.get(id) === reasonKey) return;
  lastAlertReason.set(id, reasonKey);
  await notify(message);
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

/** Format a raw oracle integer as a human USD string (display only). */
function rawToUsd(raw, decimals) {
  const s = BigInt(raw).toString().padStart(decimals + 1, '0');
  const intPart = s.slice(0, s.length - decimals);
  const fracPart = s.slice(s.length - decimals).replace(/0+$/, '');
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

async function processMarket(id, supportedByOracle) {
  const m = await simulate(CONTRACT_ID, 'get_market', [u64(id)]);
  verifyAbi(m, deployment.abi);
  if (LIE_MODE && String(id) !== deployment.demoMarket) return false;
  const journal = deployment.abi === 'v1' && !checking
    ? proposalJournal(directory, deployment, id, recordProposal) : null;
  if (journal && await journal.reconcile(m, tx => submitServer.getTransaction(tx))) return false;
  if (m.state !== MARKET_STATE_OPEN) return false;        // not Open -> never propose twice
  const stock = deployment.abi === 'v1' && m.category === 'tokenized_stock';
  const oracle = stock ? stockOracle : oracleForCategory(m.category);
  if (!oracle) return false;                               // category has no configured oracle
  if (nowSeconds() < Number(m.resolve_time)) return false; // too early
  // This market is watched + eligible; from here every path notifies Telegram.

  const parsed = parseMarket(m);
  if (!parsed.confident) {
    await alertOnce(id, 'unparseable', `⚠️ keeper: skipping market ${id} — ${parsed.reason}`);
    return true;
  }
  // Lazy per-pass metadata prevents an unavailable, unused FX feed from
  // disabling all crypto markets. Failed lookups are retried on the next pass.
  if (!supportedByOracle.has(oracle)) supportedByOracle.set(oracle, stock ? new Set([stockAsset]) : getSupportedAssets(oracle));
  const supportedAssets = await supportedByOracle.get(oracle);
  if (!supportedAssets.has(parsed.asset)) {
    await alertOnce(id, `unsupported:${parsed.asset}`, `⚠️ keeper: skipping market ${id} — asset ${parsed.asset} not tracked by its source`);
    return true;
  }

  const resolveTs = Number(m.resolve_time);
  const feed = stock ? stockFeed(deployment.network, CONTRACT_ID) : deployment.abi === 'v1' ? await feedFor(oracle) : null;
  if (feed) validateRules(m, feed);
  const priceData = stock ? await stockPriceAt(parsed.asset, resolveTs) : await priceAt(parsed.asset, resolveTs, oracle, feed?.resolution);
  if (!priceData) {
    const age = nowSeconds() - resolveTs;
    const action = feed && age >= 21600 ? 'document outage and review manual VOID' :
      feed && age >= 3600 ? 'escalate to operator' : 'retry on next scan';
    await alertOnce(id, 'noprice:' + action, 'Keeper: no committed source observation for market ' +
      id + ' at ' + (feed ? resolveTs : roundToBoundary(resolveTs)) + ' — ' + action);
    return true;
  }

  if (checking) {
    const expected = feed ? evaluatePrice(m, feed, priceData) : parsed.decide(priceData.price, priceData.decimals);
    console.info('[keeper] market ' + id + ' observation ' + priceData.sampledTimestamp + ' ' + OUTCOME_NAME[expected]);
    return true;
  }

  if (feed) {
    const commitment = proposal(m, feed, priceData, keeper.publicKey(), deployment);
    await saveBytes('evidence', commitment.bytes);
    const cid = await pinBytes(commitment.bytes, commitment.hash);
    // Read again after oracle and storage I/O. A competing keeper may have won.
    const latest = await simulate(CONTRACT_ID, 'get_market', [u64(id)]);
    if (latest.state !== MARKET_STATE_OPEN) return false;
    verifyAbi(latest, deployment.abi);
    validateRules(latest, feed);
    if (latest.criteria_ref !== m.criteria_ref || String(latest.id) !== String(id)) {
      throw new Error('Market changed before proposal');
    }
    const { hash } = await invoke(CONTRACT_ID, 'propose', [
      u64(id), addr(keeper.publicKey()), u32(commitment.outcome),
      xdr.ScVal.scvBytes(Buffer.from(commitment.hash, 'hex')),
    ], { signer: keeper, beforeSubmit: (tx, maxTime) => journal.begin(tx, commitment.hash, cid, maxTime) });
    await journal.confirm(hash);
    await notify('Keeper proposed ' + OUTCOME_NAME[commitment.outcome] +
      ' on market ' + id + ' sha256=' + commitment.hash + ' tx=' + hash +
      (cid ? ' ipfs://' + cid : ''));
    lastAlertReason.delete(id);
    return true;
  }
  const outcome = parsed.decide(priceData.price, priceData.decimals);

  const evidence = {
    market_id: id,
    question: m.question,
    category: m.category,
    criteria_ref: m.criteria_ref,
    asset: parsed.asset,
    comparator: parsed.comparator,
    threshold_usd: parsed.thresholdUsd,
    resolve_time: resolveTs,
    reflector_contract: oracle,
    queried_timestamp: priceData.queriedTimestamp,
    sampled_timestamp: priceData.sampledTimestamp,
    reflector_price_raw: priceData.price.toString(),
    reflector_decimals: priceData.decimals,
    reflector_price_usd: rawToUsd(priceData.price, priceData.decimals),
    decision: OUTCOME_NAME[outcome],
    lie_mode: LIE_MODE,
    decided_at: new Date().toISOString(),
  };

  const cid = await pinEvidence(evidence, `orakel-market-${id}-proposal`);
  const { hash } = await invoke(CONTRACT_ID, 'propose', [u64(id), addr(keeper.publicKey()), u32(outcome)], { signer: keeper });

  await notify(
    `✅ keeper proposed market ${id}: ${OUTCOME_NAME[outcome]}${LIE_MODE ? ' (LIE_MODE)' : ''}\n` +
    `${parsed.asset}/USD ${rawToUsd(priceData.price, priceData.decimals)} ${CMP_TEXT[parsed.comparator]} $${parsed.thresholdUsd}\n` +
    `evidence: ${formatCriteriaLink(cid)}\ntx: ${hash}`,
  );
  lastAlertReason.delete(id); // proposal succeeded — reset dedup for this market
  return true;
}

async function runPass() {
  degraded = false;
  const supportedByOracle = new Map();
  let watched = 0;
  const count = Number(await simulate(CONTRACT_ID, 'market_count', []));
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid market count');
  for (let id = 0; id < count; id++) {
    try {
      if (await processMarket(id, supportedByOracle)) watched++;
    } catch (err) {
      const code = err instanceof InvokeError ? err.code : null;
      await alertOnce(id, `error:${code ?? err?.message ?? err}`, `❌ keeper error on market ${id}: ${err?.message ?? err}${code != null ? ` (contract #${code})` : ''}`);
    }
  }

  if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
    lastHeartbeat = Date.now();
    await notify(`Keeper ${degraded ? 'degraded' : 'alive'}, ${watched} market(s) watched`);
  }
  return { count, watched, degraded };
}

async function main() {
  if (process.argv.length > 3 || (process.argv[2] && !['--check', '--health'].includes(process.argv[2]))) {
    throw new Error('Usage: node bots/keeper/index.js [--check|--health]');
  }
  checkDeployment();
  if (process.argv.includes('--health')) {
    console.info(checkHealth(health, scope, 180000));
    return;
  }
  if (!checking) keeper = loadKeypair('KEEPER_SECRET');
  let started = false;
  const result = await supervise({
    name: 'keeper', once: checking, interval: LOOP_MS,
    status: checking ? undefined : heartbeat(health, scope),
    step: async () => {
      if (!started) {
        const network = await server.getNetwork();
        if (network.passphrase !== deployment.passphrase) throw new Error('RPC network mismatch');
        if (submitServer !== server && (await submitServer.getNetwork()).passphrase !== deployment.passphrase) {
          throw new Error('Submit RPC network mismatch');
        }
        lastHeartbeat = Date.now();
        if (!checking) await notify('Keeper started as ' + keeper.publicKey() + ', LIE_MODE=' + LIE_MODE);
        started = true;
      }
      return runPass();
    },
    onFailure: (error, failures) => notify('Keeper scan unavailable (' + failures + '): ' + error.message),
    onRecovery: failures => notify('Keeper scan resumed after ' + failures + ' failure(s)'),
  });
  if (checking) {
    console.info('[keeper] read-only', result);
    if (result.degraded) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[keeper] fatal:', err.message);
  process.exitCode = 1;
});
