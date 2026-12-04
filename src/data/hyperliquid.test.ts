import { describe, expect, it } from 'vitest';
import { discoverIndexes } from './instruments';
import { parseCandles, parseMetaAndCtxs, parseMids, quoteFromParts } from './hyperliquid';
import { parseErApi, parseFrankfurter } from './fx';

describe('hyperliquid parsing', () => {
  it('reads mids, meta, candles, and 24h change', () => {
    expect(parseMids({ BTC: '100', ETH: 'bad', SOL: 20 })).toEqual({ BTC: 100, SOL: 20 });
    const meta = parseMetaAndCtxs([
      { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] },
      [{ prevDayPx: '80', markPx: '101', midPx: '100', funding: '0.0001', dayNtlVlm: '5000' }],
    ]);
    expect(meta.universe[0]?.name).toBe('BTC');
    const quote = quoteFromParts(
      { coin: 'BTC', symbol: 'BTC', name: 'Bitcoin', kind: 'crypto', szDecimals: 5, maxLeverage: 40 },
      { BTC: 100 },
      meta.ctxs[0],
      [90, 100],
    );
    expect(quote.changePct).toBeCloseTo(25);
    expect(quote.funding).toBeCloseTo(0.0001);
    const candles = parseCandles([{ t: 1_700_000_000_000, o: '1', h: '3', l: '0.5', c: '2', v: '9' }]);
    expect(candles[0]).toMatchObject({ time: 1_700_000_000, open: 1, high: 3, low: 0.5, close: 2, volume: 9 });
  });

  it('maps index-style HIP-3 names to neutral symbols and skips single names', () => {
    const found = discoverIndexes([
      { name: 'xyz:AAPL', szDecimals: 2, maxLeverage: 10 },
      { name: 'xyz:SP500', szDecimals: 3, maxLeverage: 20 },
      { name: 'xyz:XYZ100', szDecimals: 2, maxLeverage: 20 },
      { name: 'xyz:VIX', szDecimals: 2, maxLeverage: 3, isDelisted: true },
    ]);
    expect(found.map((item) => [item.coin, item.symbol, item.name])).toEqual([
      ['xyz:SP500', 'US500', 'US 500'],
      ['xyz:XYZ100', 'US100', 'US 100'],
    ]);
    expect(found.some((item) => /s&p|nasdaq/i.test(item.name))).toBe(false);
  });
});

describe('fx parsing', () => {
  it('reads frankfurter and the no-key fallback', () => {
    expect(parseFrankfurter({ rates: { CAD: 1.4 } }, 'CAD')).toBe(1.4);
    expect(parseErApi({ result: 'success', rates: { EUR: 0.92 } }, 'EUR')).toBe(0.92);
    expect(parseFrankfurter({ rates: {} }, 'USD')).toBe(1);
  });
});
