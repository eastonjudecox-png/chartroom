import { describe, expect, it } from 'vitest';
import {
  TRADE_CHART_DEFAULT,
  TRADE_CHART_KEY,
  TRADE_CHART_MAX,
  TRADE_CHART_MIN,
  clampTradeChartHeight,
  readTradeChartHeight,
  writeTradeChartHeight,
} from './tradeChartSize';

describe('trade chart size', () => {
  it('clamps to the allowed range and falls back when storage is empty', () => {
    expect(clampTradeChartHeight(10)).toBe(TRADE_CHART_MIN);
    expect(clampTradeChartHeight(900)).toBe(TRADE_CHART_MAX);
    expect(clampTradeChartHeight(Number.NaN)).toBe(TRADE_CHART_DEFAULT);
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    };
    expect(readTradeChartHeight(storage)).toBe(TRADE_CHART_DEFAULT);
    writeTradeChartHeight(storage, 500.4);
    expect(memory.get(TRADE_CHART_KEY)).toBe('500');
    expect(readTradeChartHeight(storage)).toBe(500);
    memory.set(TRADE_CHART_KEY, 'not-json');
    expect(readTradeChartHeight(storage)).toBe(TRADE_CHART_DEFAULT);
  });
});