import { config } from '../../config';
import type { Candle } from '../types';
import { HttpError, readJson, RequestGate } from '../scheduler';
import { MemeFeed } from './feed';
import { normalizeDexPairs, normalizeGeckoPools, normalizePumpCoins, pumpIsBlocked } from './normalize';
import { SourceUnavailable, type MemeSource, type MemeToken } from './types';

const geckoGate = new RequestGate(config.geckoGapMs);
const dexGate = new RequestGate(config.dexGapMs);

async function gatedJson(url: string, gate: RequestGate, signal?: AbortSignal): Promise<unknown> {
  await gate.wait(signal);
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (response.status === 429) {
    gate.backoff();
    throw new HttpError('Rate limited', 429);
  }
  const body = await readJson(response);
  gate.recover();
  return body;
}

export function createGeckoSource(fetchGate = geckoGate): MemeSource {
  const base = config.endpoints.gecko;
  return {
    id: 'geckoterminal',
    async listNew(signal) {
      const payload = await gatedJson(`${base}/networks/solana/new_pools?include=base_token&page=1`, fetchGate, signal);
      return normalizeGeckoPools(payload, 'new');
    },
    async listTrending(signal) {
      const payload = await gatedJson(`${base}/networks/solana/trending_pools?include=base_token&page=1`, fetchGate, signal);
      return normalizeGeckoPools(payload, 'trending');
    },
    async search(query, signal) {
      const payload = await gatedJson(
        `${base}/search/pools?query=${encodeURIComponent(query)}&network=solana`,
        fetchGate,
        signal,
      );
      return normalizeGeckoPools(payload, 'trending');
    },
    async candles(token, signal) {
      if (!token.poolAddress) return [];
      const payload = await gatedJson(
        `${base}/networks/solana/pools/${encodeURIComponent(token.poolAddress)}/ohlcv/minute?aggregate=5&limit=120&currency=usd`,
        fetchGate,
        signal,
      );
      return parseGeckoOhlcv(payload);
    },
  };
}

export function parseGeckoOhlcv(payload: unknown): Candle[] {
  if (!payload || typeof payload !== 'object') return [];
  const list = (payload as { data?: { attributes?: { ohlcv_list?: unknown } } }).data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  const candles: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [time, open, high, low, close, volume] = row;
    if (typeof time !== 'number' || typeof open !== 'number' || typeof close !== 'number') continue;
    candles.push({
      time,
      open,
      high: typeof high === 'number' ? high : open,
      low: typeof low === 'number' ? low : open,
      close,
      volume: typeof volume === 'number' ? volume : 0,
    });
  }
  candles.sort((a, b) => a.time - b.time);
  return candles;
}

export function createDexSource(fetchGate = dexGate): MemeSource {
  const base = config.endpoints.dexscreener;
  return {
    id: 'dexscreener',
    async listNew(signal) {
      const profiles = await gatedJson(`${base}/token-profiles/latest/v1`, fetchGate, signal);
      return hydrateDexProfiles(profiles, fetchGate, signal);
    },
    async listTrending(signal) {
      const boosts = await gatedJson(`${base}/token-boosts/top/v1`, fetchGate, signal);
      return hydrateDexProfiles(boosts, fetchGate, signal);
    },
    async search(query, signal) {
      const payload = await gatedJson(`${base}/latest/dex/search?q=${encodeURIComponent(query)}`, fetchGate, signal);
      return normalizeDexPairs(payload);
    },
    async candles() {
      return [];
    },
  };
}

async function hydrateDexProfiles(payload: unknown, gate: RequestGate, signal?: AbortSignal): Promise<MemeToken[]> {
  if (!Array.isArray(payload)) return [];
  const addresses = payload
    .filter((row) => row && typeof row === 'object' && (row as { chainId?: string }).chainId === 'solana')
    .map((row) => (row as { tokenAddress?: string }).tokenAddress)
    .filter((address): address is string => typeof address === 'string')
    .slice(0, 30);
  if (!addresses.length) return [];
  const pairs = await gatedJson(`${config.endpoints.dexscreener}/tokens/v1/solana/${addresses.join(',')}`, gate, signal);
  return normalizeDexPairs(pairs);
}

export function createPumpSource(): MemeSource {
  return {
    id: 'pumpfun',
    async listNew(signal) {
      return pumpList(signal);
    },
    async listTrending(signal) {
      return pumpList(signal);
    },
    async search() {
      return [];
    },
    async candles() {
      return [];
    },
  };
}

async function pumpList(signal?: AbortSignal): Promise<MemeToken[]> {
  let response: Response;
  try {
    response = await fetch(
      `${config.endpoints.pump}/coins?offset=0&limit=30&sort=created_timestamp&order=DESC&includeNsfw=false`,
      { signal, headers: { Accept: 'application/json' } },
    );
  } catch {
    throw new SourceUnavailable('Pump.fun blocks browser requests (CORS). Using GeckoTerminal Solana pools instead.');
  }
  const text = await response.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    body = text;
  }
  if (pumpIsBlocked(response.status, body) || !response.ok) {
    throw new SourceUnavailable('Pump.fun blocks browser requests (CORS). Using GeckoTerminal Solana pools instead.');
  }
  return normalizePumpCoins(body);
}

export function createLiveMemeFeed(): MemeFeed {
  return new MemeFeed({
    pump: createPumpSource(),
    gecko: createGeckoSource(),
    dex: createDexSource(),
  });
}
