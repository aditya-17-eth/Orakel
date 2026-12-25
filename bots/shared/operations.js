import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

// State is local. Persist in the same directory and replace only after flushing.
// A failed write leaves the old file readable and is never treated as an ACK.
export function writeState(path, value) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, JSON.stringify(value) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  renameSync(temp, path);
}

export function readState(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export function backoff(attempt, random = Math.random) {
  const ceiling = Math.min(60000, 1000 * 2 ** Math.min(attempt - 1, 6));
  return Math.round(ceiling * (0.75 + random() / 4));
}

// Serialized passes only. Never race a timed-out writer with a fresh writer.
// Bound the actual HTTP requests instead. A one-shot audit propagates errors.
export async function supervise({ name, step, interval, signal, once = false,
  sleep = wait, status = () => {}, onFailure = () => {}, onRecovery = () => {} }) {
  let failures = 0;
  while (!signal?.aborted) {
    let delay;
    try {
      const result = await step();
      status({ ...result, failures: 0, ok: !result.degraded });
      if (failures) await onRecovery(failures);
      failures = 0;
      if (result.more) continue;
      if (once) return result;
      delay = interval;
    } catch (error) {
      failures++;
      delay = backoff(failures);
      status({ ok: false, failures, retryMs: delay });
      if (once) throw error;
      console.warn('[' + name + '] pass failed, retry in ' + delay + ' ms:', error.message);
      if (failures === 1 || failures % 10 === 0) await onFailure(error, failures);
    }
    if (signal?.aborted) return;
    try { await sleep(delay, undefined, { signal }); }
    catch (error) { if (!signal?.aborted) throw error; }
  }
}

export function heartbeat(file, deployment) {
  return state => writeState(file, { deployment, updated: Date.now(), ...state });
}

export function checkHealth(file, deployment, maxAge, now = Date.now()) {
  const state = readState(file);
  if (!state || state.deployment !== deployment || state.ok !== true ||
      !Number.isSafeInteger(state.updated) || state.updated > now || now - state.updated > maxAge) {
    throw new Error('Worker heartbeat missing, degraded, stale or from another deployment');
  }
  return state;
}
