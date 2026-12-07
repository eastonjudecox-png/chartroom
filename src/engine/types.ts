export type Side = 'long' | 'short';
export type MarketKind = 'perp' | 'spot';
export type CloseReason = 'market' | 'partial' | 'stop' | 'take-profit' | 'liquidation';
export type FillType = 'market' | 'limit' | 'stop' | 'take-profit' | 'liquidation';

export interface ExitLevel {
  price: number;
  /** Share of the size when the level was armed. */
  fraction: number;
}

export interface Position {
  id: string;
  kind: MarketKind;
  /** Price-map key. Hyperliquid coin id, or a token mint for memes. */
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  size: number;
  entryPrice: number;
  leverage: number;
  /** Cash locked for a perp, in account currency. */
  marginAccount: number;
  /** Remaining cost basis for a spot position, in account currency (fees included). */
  costAccount: number;
  stopLoss?: number;
  takeProfit?: number;
  /** Partial safety exits. Fractions refer to exitBasis, or to size when the position opened. */
  stops?: ExitLevel[];
  takes?: ExitLevel[];
  exitBasis?: number;
  openedAt: number;
  feesAccount: number;
  iconUrl?: string;
  poolAddress?: string;
  tokenAddress?: string;
}

export interface WorkingOrder {
  id: string;
  kind: MarketKind;
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  type: 'limit';
  size: number;
  limitPrice: number;
  leverage: number;
  stopLoss?: number;
  takeProfit?: number;
  stops?: ExitLevel[];
  takes?: ExitLevel[];
  reservedAccount: number;
  createdAt: number;
  szDecimals: number;
}

export interface ClosedTrade {
  id: string;
  positionId: string;
  kind: MarketKind;
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  size: number;
  entryPrice: number;
  exitPrice: number;
  leverage: number;
  realizedPnlAccount: number;
  feesAccount: number;
  openedAt: number;
  closedAt: number;
  reason: CloseReason;
}

export interface FillRecord {
  id: string;
  positionId?: string;
  orderId?: string;
  closedTradeId?: string;
  kind: MarketKind;
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  action: 'open' | 'close';
  type: FillType;
  size: number;
  price: number;
  feeAccount: number;
  time: number;
}

export interface JournalEntry {
  id: string;
  positionId?: string;
  closedTradeId?: string;
  phase: 'open' | 'close';
  symbol: string;
  name: string;
  side: Side;
  reason: string;
  emotion: string;
  confidence: number;
  lesson: string;
  createdAt: number;
  updatedAt: number;
}

export interface Book {
  cash: number;
  positions: Position[];
  orders: WorkingOrder[];
  closed: ClosedTrade[];
  fills: FillRecord[];
}

export interface EngineEvent {
  type: 'opened' | 'closed';
  phase: 'open' | 'close';
  positionId: string;
  closedTradeId?: string;
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  reason: CloseReason | 'open';
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T>(error: string): Result<T> {
  return { ok: false, error };
}
