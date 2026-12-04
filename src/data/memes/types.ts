import type { Candle } from '../types';

export interface MemeToken {
  id: string;
  chain: 'solana';
  address: string;
  name: string;
  symbol: string;
  iconUrl?: string;
  priceUsd?: number;
  marketCapUsd?: number;
  fdvUsd?: number;
  capBasis: 'market cap' | 'fdv';
  liquidityUsd?: number;
  volume24hUsd?: number;
  change24hPct?: number;
  createdAt?: number;
  poolAddress?: string;
  source: 'geckoterminal' | 'dexscreener' | 'pumpfun';
  highRisk: true;
}

export interface MemeSource {
  id: string;
  listNew(signal?: AbortSignal): Promise<MemeToken[]>;
  listTrending(signal?: AbortSignal): Promise<MemeToken[]>;
  search(query: string, signal?: AbortSignal): Promise<MemeToken[]>;
  candles(token: MemeToken, signal?: AbortSignal): Promise<Candle[]>;
}

export class SourceUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceUnavailable';
  }
}

const QUOTE_SYMBOLS = new Set(['SOL', 'WSOL', 'USDC', 'USDT', 'USD1']);

export function isQuoteAsset(symbol: string): boolean {
  return QUOTE_SYMBOLS.has(symbol.toUpperCase());
}

export function preferHttps(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  if (!url.startsWith('https://')) return undefined;
  return url;
}

export function num(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function dedupeTokens(tokens: MemeToken[]): MemeToken[] {
  const seen = new Set<string>();
  const out: MemeToken[] = [];
  for (const token of tokens) {
    if (!token.address || isQuoteAsset(token.symbol)) continue;
    if (seen.has(token.address)) continue;
    seen.add(token.address);
    out.push(token);
  }
  return out;
}
