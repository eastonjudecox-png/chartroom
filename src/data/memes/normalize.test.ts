import { describe, expect, it } from 'vitest';
import geckoFixture from './fixtures/gecko-trending.json';
import dexFixture from './fixtures/dex-token.json';
import { MemeFeed } from './feed';
import { normalizeDexPairs, normalizeGeckoPools, normalizePumpCoins, pumpIsBlocked } from './normalize';
import { SourceUnavailable, type MemeSource, type MemeToken } from './types';

describe('meme normalizers', () => {
  it('normalizes GeckoTerminal pools and included token metadata', () => {
    const tokens = normalizeGeckoPools(geckoFixture, 'trending');
    expect(tokens).toHaveLength(2);
    const first = tokens[0]!;
    expect(first.chain).toBe('solana');
    expect(first.address).toBe('BB843oCDKgqZyQXiGfF5RAHF1ZYsEBQx8oxGq5dPZqHq');
    expect(first.symbol).toBe('BB84');
    expect(first.name).toBe('BB84');
    expect(first.iconUrl).toMatch(/^https:\/\//);
    expect(first.capBasis).toBe('market cap');
    expect(first.marketCapUsd).toBeGreaterThan(1000);
    expect(first.liquidityUsd).toBeGreaterThan(1000);
    expect(first.volume24hUsd).toBeGreaterThan(1000);
    expect(first.change24hPct).toBeCloseTo(4.877);
    expect(first.poolAddress).toBe('JDr2NLW1FArFFxUGpz39xiz7mfWiVqZd8zgxWD4gHEry');
    expect(first.highRisk).toBe(true);
    expect(first.source).toBe('geckoterminal');
    expect(JSON.stringify(first)).not.toMatch(/website|twitter|discord/i);
  });

  it('normalizes DexScreener pairs and drops outbound links', () => {
    const tokens = normalizeDexPairs(dexFixture);
    expect(tokens).toHaveLength(1);
    const token = tokens[0]!;
    expect(token.source).toBe('dexscreener');
    expect(token.symbol).toBe('BB84');
    expect(token.priceUsd).toBeCloseTo(0.000191);
    expect(token.liquidityUsd).toBeCloseTo(35624.38);
    expect(token.volume24hUsd).toBeCloseTo(44470.63);
    expect(token.change24hPct).toBeCloseTo(14.15);
    expect(token.capBasis).toBe('market cap');
    expect(token.iconUrl).toMatch(/^https:\/\/cdn\.dexscreener\.com/);
    expect(JSON.stringify(token)).not.toMatch(/bb84\.sh|discord|twitter/);
  });

  it('normalizes a Pump.fun coin list and recognizes the CORS block', () => {
    const tokens = normalizePumpCoins([
      {
        mint: 'Mint111111111111111111111111111111111111111',
        name: 'Sample',
        symbol: 'SAMP',
        usd_market_cap: 42000,
        created_timestamp: 1_700_000_000_000,
        image_uri: 'https://example.com/s.png',
      },
      { mint: 'nope', symbol: 'SOL', name: 'Solana', usd_market_cap: 1 },
    ]);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.symbol).toBe('SAMP');
    expect(tokens[0]?.source).toBe('pumpfun');
    expect(pumpIsBlocked(403, { message: 'Not allowed by CORS' })).toBe(true);
    expect(pumpIsBlocked(200, { ok: true })).toBe(false);
  });

  it('falls back when Pump.fun is unavailable', async () => {
    const token: MemeToken = {
      id: 'solana:abc',
      chain: 'solana',
      address: 'abc',
      name: 'Fallback',
      symbol: 'FB',
      capBasis: 'fdv',
      source: 'geckoterminal',
      highRisk: true,
      fdvUsd: 10,
    };
    const empty = (): MemeSource => ({
      id: 'x',
      listNew: async () => [],
      listTrending: async () => [],
      search: async () => [],
      candles: async () => [],
    });
    const pump: MemeSource = {
      ...empty(),
      id: 'pump',
      listNew: async () => {
        throw new SourceUnavailable('Pump.fun blocks browser requests (CORS). Using GeckoTerminal Solana pools instead.');
      },
    };
    const gecko: MemeSource = { ...empty(), id: 'gecko', listNew: async () => [token] };
    const feed = new MemeFeed({ pump, gecko, dex: empty() });
    const rows = await feed.listNew();
    expect(rows).toEqual([token]);
    expect(feed.lastSource).toBe('geckoterminal');
    expect(feed.statusNote).toMatch(/CORS/);
  });
});
