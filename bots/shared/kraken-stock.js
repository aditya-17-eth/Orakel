import { usdToRaw } from './parse.js';

export const stockAsset = 'NVDAX';
export const stockPair = 'NVDAx/USD';
export const stockInterval = 3600;
export const stockDecimals = 2;
export const stockOracle = 'https://api.kraken.com/0/public/OHLC';

export function stockFeed(network, contract) {
  return { network, contract, oracle: stockOracle, resolution: stockInterval, decimals: stockDecimals };
}

export function stockUrl(candleStart) {
  const url = new URL(stockOracle);
  url.search = new URLSearchParams({
    pair: stockPair, asset_class: 'tokenized_asset', interval: '60', since: String(candleStart - 1),
  }).toString();
  return url;
}

export function stockObservation(response, endsAt, now) {
  if (!Number.isSafeInteger(endsAt) || endsAt % stockInterval !== 0 || now < endsAt) return null;
  if (!Array.isArray(response?.error) || response.error.length || !Array.isArray(response.result?.[stockPair])) {
    throw new Error('Kraken NVDAx/USD OHLC data unavailable');
  }
  const rows = response.result[stockPair];
  const start = endsAt - stockInterval;
  // Kraken always appends the running interval. Its close is never eligible.
  const matching = rows.slice(0, -1).filter(row => row?.[0] === start);
  if (matching.length !== 1 || !Number.isSafeInteger(rows.at(-1)?.[0]) || rows.at(-1)[0] < endsAt) return null;
  const row = matching[0];
  if (!Number.isSafeInteger(row[7]) || row[7] <= 0) return null; // no carried-forward close
  if (typeof row[4] !== 'string' || !/^\d+\.\d{2}$/.test(row[4])) throw new Error('Invalid NVDAx/USD closing price precision');
  const price = usdToRaw(row[4], stockDecimals);
  if (price <= 0n) throw new Error('Nonpositive NVDAx/USD closing price');
  return { price, decimals: stockDecimals, queriedTimestamp: endsAt, sampledTimestamp: endsAt,
    candle: { pair: stockPair, start, end: endsAt, close: row[4], trades: row[7] } };
}

export async function stockPriceAt(symbol, endsAt, now = Math.floor(Date.now() / 1000)) {
  if (symbol !== stockAsset) throw new Error('Only NVDAx/USD is supported for tokenized stock settlement');
  if (now < endsAt) return null;
  const response = await fetch(stockUrl(endsAt - stockInterval), {
    headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Kraken OHLC HTTP ' + response.status);
  return stockObservation(await response.json(), endsAt, now);
}
