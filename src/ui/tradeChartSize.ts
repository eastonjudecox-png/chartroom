export const TRADE_CHART_KEY = 'chartroom.tradeChart.v1';
export const TRADE_CHART_DEFAULT = 420;
export const TRADE_CHART_MIN = 240;
export const TRADE_CHART_MAX = 720;
export const TRADE_CHART_STEP = 40;

export function clampTradeChartHeight(value: number): number {
  if (!Number.isFinite(value)) return TRADE_CHART_DEFAULT;
  return Math.min(TRADE_CHART_MAX, Math.max(TRADE_CHART_MIN, Math.round(value)));
}

export function readTradeChartHeight(storage: { getItem(key: string): string | null } | null): number {
  if (!storage) return TRADE_CHART_DEFAULT;
  try {
    const raw = storage.getItem(TRADE_CHART_KEY);
    if (!raw) return TRADE_CHART_DEFAULT;
    return clampTradeChartHeight(Number(JSON.parse(raw)));
  } catch {
    return TRADE_CHART_DEFAULT;
  }
}

export function writeTradeChartHeight(storage: { setItem(key: string, value: string): void }, height: number): void {
  storage.setItem(TRADE_CHART_KEY, JSON.stringify(clampTradeChartHeight(height)));
}
