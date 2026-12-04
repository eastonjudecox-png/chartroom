import { describe, expect, it } from 'vitest';
import type { Candle } from './patterns';
import {
  detectPatterns,
  isBearishEngulfing,
  isBullishEngulfing,
  isDoji,
  isEveningStar,
  isHammer,
  isMorningStar,
  isShootingStar,
} from './patterns';

function c(partial: Partial<Candle> & Pick<Candle, 'open' | 'close' | 'high' | 'low'>): Candle {
  return { time: partial.time ?? 0, volume: 0, ...partial };
}

describe('candlestick patterns', () => {
  it('detects a doji and ignores a wide body', () => {
    expect(isDoji(c({ open: 10, close: 10.05, high: 11, low: 9 }))).toBe(true);
    expect(isDoji(c({ open: 10, close: 12, high: 12.2, low: 9.8 }))).toBe(false);
  });

  it('detects hammers and shooting stars', () => {
    const hammer = c({ open: 10.4, close: 10.6, high: 10.7, low: 8 });
    expect(isHammer(hammer)).toBe(true);
    expect(isShootingStar(hammer)).toBe(false);
    const star = c({ open: 10.2, close: 10, high: 13, low: 9.9 });
    expect(isShootingStar(star)).toBe(true);
    expect(isHammer(star)).toBe(false);
  });

  it('detects engulfing pairs', () => {
    const down = c({ open: 12, close: 10, high: 12.2, low: 9.8 });
    const up = c({ open: 9.5, close: 12.5, high: 12.8, low: 9.4 });
    const fade = c({ open: 12.6, close: 9.4, high: 12.8, low: 9.2 });
    expect(isBullishEngulfing(down, up)).toBe(true);
    expect(isBearishEngulfing(up, fade)).toBe(true);
    expect(isBullishEngulfing(up, down)).toBe(false);
  });

  it('detects morning and evening stars', () => {
    const selloff = c({ open: 20, close: 12, high: 20.4, low: 11.6, time: 1 });
    const pause = c({ open: 11.6, close: 11.8, high: 12, low: 11.4, time: 2 });
    const recover = c({ open: 12, close: 18, high: 18.4, low: 11.8, time: 3 });
    expect(isMorningStar(selloff, pause, recover)).toBe(true);
    const rally = c({ open: 10, close: 18, high: 18.3, low: 9.8, time: 1 });
    const stall = c({ open: 18.2, close: 18.3, high: 18.6, low: 18, time: 2 });
    const fade = c({ open: 18, close: 12, high: 18.2, low: 11.6, time: 3 });
    expect(isEveningStar(rally, stall, fade)).toBe(true);
  });

  it('returns labeled hits and lets a star pattern take the candle over a doji', () => {
    const candles: Candle[] = [
      c({ open: 20, close: 12, high: 20.4, low: 11.6, time: 1 }),
      c({ open: 11.7, close: 11.7, high: 12.4, low: 11, time: 2 }),
      c({ open: 12, close: 18, high: 18.4, low: 11.8, time: 3 }),
    ];
    const hits = detectPatterns(candles);
    expect(hits.some((h) => h.id === 'morning-star' && h.index === 2)).toBe(true);
    expect(hits.some((h) => h.id === 'doji' && h.index === 1)).toBe(false);
    expect(hits.find((h) => h.id === 'morning-star')?.explanation.length).toBeGreaterThan(20);
  });
});
