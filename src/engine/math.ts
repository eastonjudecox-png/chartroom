import type { Side } from './types';

export function roundDown(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** Math.max(0, decimals);
  return Math.floor(value * factor + 1e-9) / factor;
}

export function pnlUsd(side: Side, entry: number, exit: number, size: number): number {
  const diff = side === 'long' ? exit - entry : entry - exit;
  return diff * size;
}

/** Isolated liquidation estimate. Longs liquidate below entry, shorts above. */
export function liquidationPrice(entry: number, leverage: number, side: Side, maintenanceRate: number): number {
  const inv = 1 / leverage;
  if (side === 'long') return entry * (1 - inv + maintenanceRate);
  return entry * (1 + inv - maintenanceRate);
}

export function distanceToLiquidation(price: number, liquidation: number, side: Side): number {
  if (price <= 0) return 0;
  if (side === 'long') return ((price - liquidation) / price) * 100;
  return ((liquidation - price) / price) * 100;
}

export function feeOnNotional(notional: number, rate: number): number {
  return notional * rate;
}

export function crossedDown(prev: number | undefined, price: number, level: number): boolean {
  if (prev === undefined) return false;
  return prev > level && price <= level;
}

export function crossedUp(prev: number | undefined, price: number, level: number): boolean {
  if (prev === undefined) return false;
  return prev < level && price >= level;
}

export function stopTriggered(side: Side, prev: number | undefined, price: number, stop: number | undefined): boolean {
  if (stop === undefined) return false;
  return side === 'long' ? crossedDown(prev, price, stop) : crossedUp(prev, price, stop);
}

export function takeProfitTriggered(side: Side, prev: number | undefined, price: number, target: number | undefined): boolean {
  if (target === undefined) return false;
  return side === 'long' ? crossedUp(prev, price, target) : crossedDown(prev, price, target);
}

export function limitTriggered(side: Side, prev: number | undefined, price: number, limit: number): boolean {
  return side === 'long' ? crossedDown(prev, price, limit) : crossedUp(prev, price, limit);
}

/** A limit that can fill immediately because the market is already through it. */
export function limitIsMarketable(side: Side, price: number, limit: number): boolean {
  return side === 'long' ? price <= limit : price >= limit;
}

export function isLiquidated(side: Side, price: number, liquidation: number): boolean {
  return side === 'long' ? price <= liquidation : price >= liquidation;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
