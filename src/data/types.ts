import type { InstrumentKind } from '../config';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Quote {
  coin: string;
  symbol: string;
  name: string;
  kind: InstrumentKind;
  price: number | null;
  mark: number | null;
  prevDay: number | null;
  changePct: number | null;
  funding: number | null;
  volumeUsd: number | null;
  szDecimals: number;
  maxLeverage: number;
  spark: number[];
}

export interface FeedStatus {
  state: 'connecting' | 'live' | 'delayed' | 'offline';
  detail: string;
}

export function changePct(price: number | null, prev: number | null): number | null {
  if (price === null || prev === null || !(prev > 0)) return null;
  return ((price - prev) / prev) * 100;
}
