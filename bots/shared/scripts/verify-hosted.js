// P1 only. No mutation endpoint, transaction signing, notification or key output.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { lookup } from 'node:dns/promises';
import dotenv from 'dotenv';

const root = new URL('../../../', import.meta.url);
const archive = name => JSON.parse(readFileSync(new URL('docs/valantyr/12-validation/runs/' + name + '.json', root)));
const p1 = archive('p1');
const wallet = archive('wallet-2');
if (p1.network !== 'testnet' || p1.contract !== wallet.contract) throw new Error('Inconsistent P1 deployment');

const expected = [];
for (const [tag, market] of Object.entries(p1.markets)) {
  const steps = [
    ['mkt_new', 'create'], ['buy', 'buy-yes'], ['buy', 'buy-no'],
    ['propose', 'propose'], ['evidence', 'propose'],
    ...(tag === 'challenge' ? [['dispute', 'dispute'], ['arb_res', 'arbitrate']] : [['final', 'finalize']]),
    ['claim', 'claim'], ['claim_lp', 'lp'],
  ];
  for (const [name, step] of steps) {
    const receipt = p1.tx[tag + '-' + step];
    expected.push({ id: String(market.id), name, ledger: receipt.ledger, tx_hash: receipt.hash,
      evidence: name === 'evidence' ? market.evidence_hash : undefined });
  }
}
for (const event of wallet.events) expected.push({ ...event, id: String(wallet.market.id) });

export function verifyIndexed(rows) {
  if (!Array.isArray(rows) || rows.length !== expected.length) {
    throw new Error('P1 event count mismatch. Expected ' + expected.length + ', received ' + rows?.length);
  }
  const ids = new Set();
  const transactions = new Set();
  for (const row of rows) {
    if (!row.event_id || ids.has(row.event_id)) throw new Error('Missing or duplicate event ID');
    ids.add(row.event_id);
    const match = expected.find(e => e.tx_hash === row.tx_hash && e.name === row.name);
    if (!match || match.ledger !== row.ledger || row.topics?.[0] !== row.name ||
        String(row.topics?.[1]) !== match.id || transactions.has(row.tx_hash + row.name) ||
        (match.evidence && match.evidence !== row.data) ||
        (match.event_id && (match.event_id !== row.event_id ||
          !isDeepStrictEqual(row.topics, match.topics) || !isDeepStrictEqual(row.data, match.data)))) {
      throw new Error('Archived event mismatch at ' + row.event_id);
    }
    transactions.add(row.tx_hash + row.name);
  }
  return { verifiedEvents: ids.size, transactions: new Set(rows.map(row => row.tx_hash)).size };
}

// SHA-256 of the original RPC export (ordered rows, two-space JSON, final LF).
// PostgREST can return the same instant as +00:00 instead of Z.
export function verifySnapshot(rows) {
  const stats = verifyIndexed(rows);
  const canonical = rows.map(row => ({
    event_id: row.event_id, tx_hash: row.tx_hash,
    ledger_closed_at: new Date(row.ledger_closed_at).toISOString().replace('.000Z', 'Z'),
    contract_id: row.contract_id, name: row.name, topics: row.topics, data: row.data, ledger: row.ledger,
  })).sort((a, b) => a.ledger - b.ledger || a.event_id.localeCompare(b.event_id));
  const sha256 = createHash('sha256').update(JSON.stringify(canonical, null, 2) + '\n').digest('hex');
  if (sha256 !== 'b6a4265f70e94243164359cdc9487078f1706911c4692d4e84d0c29897a14301') {
    throw new Error('P1 event snapshot mismatch. Check event IDs, timestamps, topics and payloads.');
  }
  return { ...stats, sha256 };
}

function configuration() {
  const read = name => {
    try { return dotenv.parse(readFileSync(new URL(name, root))); }
    catch (e) { if (e.code !== 'ENOENT') throw e; return {}; }
  };
  // An explicit, pinned P1 profile supplies both clients. Never fall back to
  // another project's credentials when a single setting is absent.
  if (process.env.VALANTYR_HOSTED_PROJECT !== undefined) {
    const url = 'https://wjgrcwrzolutluwdinwn.supabase.co';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (process.env.VALANTYR_HOSTED_PROJECT !== 'wjgrcwrzolutluwdinwn' ||
        process.env.SUPABASE_URL !== url || !key?.startsWith('sb_secret_')) {
      throw new Error('Invalid hosted P1 profile');
    }
    return { url: new URL(url), key };
  }
  const bot = read('.env');
  const web = read('frontend/.env.local');
  const host = process.env.SUPABASE_URL || bot.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || bot.SUPABASE_SERVICE_ROLE_KEY;
  if (!host || !key) throw new Error('Missing server Supabase configuration');
  const url = new URL(host);
  if (url.href !== url.origin + '/' || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url.origin)) {
    throw new Error('Expected a hosted Supabase project origin');
  }
  if (web.SUPABASE_URL && new URL(web.SUPABASE_URL).origin !== url.origin) {
    throw new Error('The frontend and bot Supabase projects differ');
  }
  if (web.SUPABASE_SERVICE_ROLE_KEY && web.SUPABASE_SERVICE_ROLE_KEY !== key) {
    throw new Error('The frontend and bot server credentials differ. Verify separately.');
  }
  if (key.split('.').length === 3) {
    let payload;
    try { payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')); }
    catch { throw new Error('Cannot parse server key metadata'); }
    if (payload.ref !== url.hostname.split('.')[0] || payload.role !== 'service_role') {
      throw new Error('Server role or project reference mismatch');
    }
  } else if (!key.startsWith('sb_secret_')) throw new Error('Expected a server key');
  return { url, key };
}

export async function checkHosted() {
  const { url, key } = configuration();
  try { await lookup(url.hostname); }
  catch (error) { throw new Error('Hosted project DNS lookup failed (' + error.code + '). No key sent.'); }
  const query = new URL('/rest/v1/contract_events', url);
  query.searchParams.set('select', 'event_id,tx_hash,ledger_closed_at,contract_id,name,topics,data,ledger');
  query.searchParams.set('contract_id', 'eq.' + p1.contract);
  query.searchParams.set('ledger', 'gte.' + Math.min(...expected.map(e => e.ledger)));
  query.searchParams.append('ledger', 'lte.' + Math.max(...expected.map(e => e.ledger)));
  query.searchParams.set('limit', String(expected.length + 1));
  const headers = { apikey: key };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const response = await fetch(query, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Hosted event query failed. HTTP ' + response.status);
  return verifySnapshot(await response.json());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log('Hosted P1 event history', await checkHosted()); }
  catch (error) { console.error('[hosted audit]', error.message); process.exitCode = 1; }
}
