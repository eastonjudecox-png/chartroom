import { config, type InstrumentDef } from '../config';
import type { Candle, Quote } from './types';
import { changePct } from './types';
import { discoverIndexes, type UniverseEntry } from './instruments';

export interface AssetCtx {
  funding?: string;
  prevDayPx?: string;
  dayNtlVlm?: string;
  markPx?: string;
  midPx?: string;
  oraclePx?: string;
}

export interface MetaAndCtxs {
  universe: UniverseEntry[];
  ctxs: AssetCtx[];
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseMids(payload: unknown): Record<string, number> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(payload)) {
    const price = num(value);
    if (price !== null && price > 0) out[key] = price;
  }
  return out;
}

export function parseMetaAndCtxs(payload: unknown): MetaAndCtxs {
  if (!Array.isArray(payload) || payload.length < 2) return { universe: [], ctxs: [] };
  const meta = payload[0] as { universe?: unknown };
  const ctxs = Array.isArray(payload[1]) ? (payload[1] as AssetCtx[]) : [];
  const universe: UniverseEntry[] = [];
  if (meta && Array.isArray(meta.universe)) {
    for (const row of meta.universe) {
      if (!row || typeof row !== 'object') continue;
      const item = row as Record<string, unknown>;
      if (typeof item.name !== 'string') continue;
      universe.push({
        name: item.name,
        szDecimals: typeof item.szDecimals === 'number' ? item.szDecimals : 4,
        maxLeverage: typeof item.maxLeverage === 'number' ? item.maxLeverage : 1,
        isDelisted: item.isDelisted === true,
      });
    }
  }
  return { universe, ctxs };
}

export function parseCandles(payload: unknown): Candle[] {
  if (!Array.isArray(payload)) return [];
  const candles: Candle[] = [];
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const timeMs = num(item.t);
    const open = num(item.o);
    const high = num(item.h);
    const low = num(item.l);
    const close = num(item.c);
    if (timeMs === null || open === null || high === null || low === null || close === null) continue;
    candles.push({
      time: Math.floor(timeMs / 1000),
      open,
      high,
      low,
      close,
      volume: num(item.v) ?? 0,
    });
  }
  candles.sort((a, b) => a.time - b.time);
  return candles;
}

export function buildInstruments(core: readonly InstrumentDef[], xyzUniverse: UniverseEntry[]): InstrumentDef[] {
  const indexes = discoverIndexes(xyzUniverse);
  const seen = new Set(core.map((item) => item.coin));
  return [...core.map((item) => ({ ...item })), ...indexes.filter((item) => !seen.has(item.coin))];
}

export function quoteFromParts(
  instrument: InstrumentDef,
  mids: Record<string, number>,
  ctx: AssetCtx | undefined,
  spark: number[],
): Quote {
  const mid = ctx ? num(ctx.midPx) : null;
  const mark = ctx ? num(ctx.markPx) : null;
  const last = mids[instrument.coin] ?? mid ?? mark;
  const prev = ctx ? num(ctx.prevDayPx) : null;
  return {
    coin: instrument.coin,
    symbol: instrument.symbol,
    name: instrument.name,
    kind: instrument.kind,
    price: last,
    mark,
    prevDay: prev,
    changePct: changePct(last, prev),
    funding: ctx ? num(ctx.funding) : null,
    volumeUsd: ctx ? num(ctx.dayNtlVlm) : null,
    szDecimals: instrument.szDecimals ?? (instrument.kind === 'index' ? 2 : 4),
    maxLeverage: instrument.maxLeverage ?? config.maxLeverage,
    spark,
  };
}

export function indexCtx(universe: UniverseEntry[], ctxs: AssetCtx[], coin: string): AssetCtx | undefined {
  const index = universe.findIndex((entry) => entry.name === coin);
  return index >= 0 ? ctxs[index] : undefined;
}

export interface InfoClient {
  post(body: unknown, signal?: AbortSignal): Promise<unknown>;
}

export function createInfoClient(fetchImpl: typeof fetch = fetch): InfoClient {
  return {
    async post(body, signal) {
      const response = await fetchImpl(config.endpoints.hyperliquid, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
      if (response.status === 429) {
        const error = new Error('Rate limited');
        (error as Error & { status?: number }).status = 429;
        throw error;
      }
      if (!response.ok) throw new Error(`Hyperliquid ${response.status}`);
      return response.json() as Promise<unknown>;
    },
  };
}

export const candleLookbackMs: Record<string, number> = {
  '1m': 6 * 60 * 60 * 1000,
  '5m': 24 * 60 * 60 * 1000,
  '15m': 3 * 24 * 60 * 60 * 1000,
  '1h': 14 * 24 * 60 * 60 * 1000,
  '4h': 60 * 24 * 60 * 60 * 1000,
  '1d': 365 * 24 * 60 * 60 * 1000,
};
