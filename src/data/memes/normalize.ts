import type { MemeToken } from './types';
import { dedupeTokens, num, preferHttps } from './types';

interface GeckoPool {
  attributes?: Record<string, unknown>;
  relationships?: {
    base_token?: { data?: { id?: string } };
  };
}

export function normalizeGeckoPools(payload: unknown, sourceTab: 'new' | 'trending'): MemeToken[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  const included = (payload as { included?: unknown }).included;
  if (!Array.isArray(data)) return [];
  const tokensById = new Map<string, Record<string, unknown>>();
  if (Array.isArray(included)) {
    for (const row of included) {
      if (!row || typeof row !== 'object') continue;
      const id = (row as { id?: string }).id;
      const attributes = (row as { attributes?: Record<string, unknown> }).attributes;
      if (id && attributes) tokensById.set(id, attributes);
    }
  }
  const tokens: MemeToken[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const pool = row as GeckoPool;
    const attr = pool.attributes ?? {};
    const relId = pool.relationships?.base_token?.data?.id ?? '';
    const address = relId.includes('_') ? relId.slice(relId.indexOf('_') + 1) : '';
    const meta = tokensById.get(relId);
    const symbol = String(meta?.symbol ?? String(attr.name ?? '').split('/')[0] ?? '').trim();
    const name = String(meta?.name ?? symbol).trim();
    if (!address || !symbol) continue;
    const marketCap = num(attr.market_cap_usd);
    const fdv = num(attr.fdv_usd);
    const created = typeof attr.pool_created_at === 'string' ? Date.parse(attr.pool_created_at) : undefined;
    const change = attr.price_change_percentage as { h24?: unknown } | undefined;
    const volume = attr.volume_usd as { h24?: unknown } | undefined;
    tokens.push({
      id: `solana:${address}`,
      chain: 'solana',
      address,
      name: name || symbol,
      symbol,
      iconUrl: preferHttps(meta?.image_url),
      priceUsd: num(attr.base_token_price_usd),
      marketCapUsd: marketCap,
      fdvUsd: fdv,
      capBasis: marketCap !== undefined ? 'market cap' : 'fdv',
      liquidityUsd: num(attr.reserve_in_usd),
      volume24hUsd: num(volume?.h24),
      change24hPct: num(change?.h24),
      createdAt: created && Number.isFinite(created) ? created : undefined,
      poolAddress: typeof attr.address === 'string' ? attr.address : undefined,
      source: 'geckoterminal',
      highRisk: true,
    });
  }
  const cleaned = dedupeTokens(tokens);
  if (sourceTab === 'new') {
    cleaned.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  }
  return cleaned;
}

interface DexPair {
  chainId?: string;
  pairAddress?: string;
  priceUsd?: string;
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  baseToken?: { address?: string; name?: string; symbol?: string };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
  liquidity?: { usd?: number };
  info?: { imageUrl?: string; websites?: unknown; socials?: unknown };
}

export function normalizeDexPairs(payload: unknown): MemeToken[] {
  const pairs = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { pairs?: unknown }).pairs)
      ? ((payload as { pairs: DexPair[] }).pairs)
      : [];
  const best = new Map<string, MemeToken>();
  for (const pair of pairs as DexPair[]) {
    if (pair.chainId !== 'solana') continue;
    const address = pair.baseToken?.address;
    const symbol = pair.baseToken?.symbol?.trim();
    if (!address || !symbol) continue;
    const marketCap = num(pair.marketCap);
    const fdv = num(pair.fdv);
    const token: MemeToken = {
      id: `solana:${address}`,
      chain: 'solana',
      address,
      name: pair.baseToken?.name?.trim() || symbol,
      symbol,
      iconUrl: preferHttps(pair.info?.imageUrl),
      priceUsd: num(pair.priceUsd),
      marketCapUsd: marketCap,
      fdvUsd: fdv,
      capBasis: marketCap !== undefined ? 'market cap' : 'fdv',
      liquidityUsd: num(pair.liquidity?.usd),
      volume24hUsd: num(pair.volume?.h24),
      change24hPct: num(pair.priceChange?.h24),
      createdAt: typeof pair.pairCreatedAt === 'number' ? pair.pairCreatedAt : undefined,
      poolAddress: pair.pairAddress,
      source: 'dexscreener',
      highRisk: true,
    };
    const current = best.get(address);
    if (!current || (token.liquidityUsd ?? 0) > (current.liquidityUsd ?? 0)) best.set(address, token);
  }
  return dedupeTokens([...best.values()]);
}

export function normalizePumpCoins(payload: unknown): MemeToken[] {
  if (!Array.isArray(payload)) return [];
  const tokens: MemeToken[] = [];
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const address = typeof item.mint === 'string' ? item.mint : '';
    const symbol = typeof item.symbol === 'string' ? item.symbol.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim() : symbol;
    if (!address || !symbol) continue;
    const marketCap = num(item.usd_market_cap ?? item.market_cap);
    const created = num(item.created_timestamp);
    tokens.push({
      id: `solana:${address}`,
      chain: 'solana',
      address,
      name: name || symbol,
      symbol,
      iconUrl: preferHttps(item.image_uri),
      priceUsd: undefined,
      marketCapUsd: marketCap,
      fdvUsd: marketCap,
      capBasis: 'market cap',
      liquidityUsd: num(item.virtual_sol_reserves),
      volume24hUsd: undefined,
      change24hPct: undefined,
      createdAt: created && created < 10_000_000_000_000 ? created : undefined,
      source: 'pumpfun',
      highRisk: true,
    });
  }
  return dedupeTokens(tokens);
}

/** Pump.fun's frontend API currently answers browser origins with 403. */
export function pumpIsBlocked(status: number, body: unknown): boolean {
  if (status === 403 || status === 401) return true;
  if (body && typeof body === 'object') {
    const message = String((body as { message?: unknown }).message ?? (body as { error?: unknown }).error ?? '');
    if (/cors|not allowed|forbidden/i.test(message)) return true;
  }
  return false;
}
