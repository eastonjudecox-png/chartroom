import { describe, expect, it } from 'vitest';
import { assessRisk } from './risk';
import {
  distanceToLiquidation,
  feeOnNotional,
  limitTriggered,
  liquidationPrice,
  pnlUsd,
  stopTriggered,
  takeProfitTriggered,
} from './math';
import { closePosition, createBook, equity, openPerp, openSpot, step, unrealizedAccount } from './matching';

const env = {
  price: 100,
  fx: 1,
  takerFee: 0.00045,
  makerFee: 0.00015,
  memeFee: 0.001,
  slippage: 0,
  maintenanceRate: 0.005,
  now: 1_700_000_000_000,
};

function perp(over: Partial<Parameters<typeof openPerp>[1]> = {}) {
  return {
    coin: 'BTC',
    symbol: 'BTC',
    name: 'Bitcoin',
    side: 'long' as const,
    leverage: 10,
    maxLeverage: 20,
    szDecimals: 4,
    sizing: { mode: 'margin' as const, value: 100 },
    orderType: 'market' as const,
    ...over,
  };
}

describe('pnl, fees, liquidation', () => {
  it('computes long and short price pnl', () => {
    expect(pnlUsd('long', 100, 110, 2)).toBe(20);
    expect(pnlUsd('long', 100, 90, 2)).toBe(-20);
    expect(pnlUsd('short', 100, 90, 2)).toBe(20);
    expect(pnlUsd('short', 100, 110, 2)).toBe(-20);
  });

  it('charges taker and maker on notional', () => {
    expect(feeOnNotional(10_000, 0.00045)).toBeCloseTo(4.5);
    expect(feeOnNotional(10_000, 0.00015)).toBeCloseTo(1.5);
  });

  it('estimates isolated liquidation', () => {
    expect(liquidationPrice(100, 10, 'long', 0.005)).toBeCloseTo(90.5);
    expect(liquidationPrice(100, 10, 'short', 0.005)).toBeCloseTo(109.5);
    expect(distanceToLiquidation(100, 90.5, 'long')).toBeCloseTo(9.5);
    expect(distanceToLiquidation(100, 109.5, 'short')).toBeCloseTo(9.5);
  });
});

describe('perps', () => {
  it('opens a long, reserves margin and fee, and marks unrealized pnl', () => {
    const opened = openPerp(createBook(10_000), perp(), env);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const pos = opened.value.book.positions[0]!;
    expect(pos.size).toBeCloseTo(10);
    expect(pos.marginAccount).toBeCloseTo(100);
    expect(pos.feesAccount).toBeCloseTo(0.45);
    expect(opened.value.book.cash).toBeCloseTo(10_000 - 100.45);
    expect(unrealizedAccount(pos, 110, 1)).toBeCloseTo(100);
    expect(equity(opened.value.book, { BTC: 110 }, 1)).toBeCloseTo(10_000 - 0.45 + 100);
    expect(opened.value.events[0]?.phase).toBe('open');
  });

  it('rejects a trade larger than cash and a second position on the same market', () => {
    const poor = openPerp(createBook(50), perp(), env);
    expect(poor.ok).toBe(false);
    const first = openPerp(createBook(10_000), perp(), env);
    if (!first.ok) throw new Error('setup');
    const second = openPerp(first.value.book, perp(), env);
    expect(second.ok).toBe(false);
  });

  it('realizes pnl on a partial and a full close', () => {
    const opened = openPerp(createBook(10_000), perp(), env);
    if (!opened.ok) throw new Error('setup');
    const id = opened.value.book.positions[0]!.id;
    const partial = closePosition(opened.value.book, id, 0.4, { ...env, price: 110 });
    expect(partial.ok).toBe(true);
    if (!partial.ok) return;
    const trade = partial.value.book.closed[0]!;
    expect(trade.size).toBeCloseTo(4);
    expect(trade.reason).toBe('partial');
    expect(trade.realizedPnlAccount).toBeCloseTo(40 - 4 * 110 * 0.00045);
    expect(partial.value.book.positions[0]!.size).toBeCloseTo(6);
    const full = closePosition(partial.value.book, id, 1, { ...env, price: 90 });
    if (!full.ok) throw new Error('close');
    expect(full.value.book.positions).toHaveLength(0);
    expect(full.value.book.closed[0]!.realizedPnlAccount).toBeCloseTo(-60 - 6 * 90 * 0.00045);
  });

  it('keeps a limit working until price crosses, then fills at the limit', () => {
    const placed = openPerp(createBook(10_000), perp({ orderType: 'limit', limitPrice: 90, side: 'long' }), env);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.value.book.positions).toHaveLength(0);
    expect(placed.value.book.orders).toHaveLength(1);
    expect(placed.value.book.cash).toBeLessThan(10_000);
    const idle = step(placed.value.book, {
      prices: { BTC: 95 },
      prev: { BTC: 100 },
      fx: 1,
      takerFee: env.takerFee,
      makerFee: env.makerFee,
      memeFee: env.memeFee,
      slippage: 0,
      maintenanceRate: env.maintenanceRate,
      now: env.now + 1,
    });
    expect(idle.book.orders).toHaveLength(1);
    const filled = step(idle.book, {
      prices: { BTC: 89 },
      prev: { BTC: 95 },
      fx: 1,
      takerFee: env.takerFee,
      makerFee: env.makerFee,
      memeFee: env.memeFee,
      slippage: 0,
      maintenanceRate: env.maintenanceRate,
      now: env.now + 2,
    });
    expect(filled.book.orders).toHaveLength(0);
    expect(filled.book.positions[0]!.entryPrice).toBe(90);
    expect(filled.events[0]?.phase).toBe('open');
  });

  it('fills a marketable limit immediately', () => {
    const placed = openPerp(createBook(10_000), perp({ orderType: 'limit', limitPrice: 101 }), env);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.value.book.positions[0]!.entryPrice).toBe(101);
    expect(placed.value.book.orders).toHaveLength(0);
  });

  it('triggers stop-loss and take-profit only on a cross', () => {
    expect(stopTriggered('long', 100, 94, 95)).toBe(true);
    expect(stopTriggered('long', 94, 93, 95)).toBe(false);
    expect(stopTriggered('short', 100, 106, 105)).toBe(true);
    expect(takeProfitTriggered('long', 100, 111, 110)).toBe(true);
    expect(takeProfitTriggered('short', 100, 89, 90)).toBe(true);
    expect(limitTriggered('long', undefined, 80, 90)).toBe(false);

    const opened = openPerp(createBook(10_000), perp({ stopLoss: 95, takeProfit: 120 }), env);
    if (!opened.ok) throw new Error('setup');
    const held = step(opened.value.book, {
      prices: { BTC: 96 },
      prev: { BTC: 101 },
      fx: 1,
      takerFee: env.takerFee,
      makerFee: env.makerFee,
      memeFee: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      now: env.now,
    });
    expect(held.book.positions).toHaveLength(1);
    const stopped = step(held.book, {
      prices: { BTC: 94 },
      prev: { BTC: 96 },
      fx: 1,
      takerFee: env.takerFee,
      makerFee: env.makerFee,
      memeFee: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      now: env.now + 1,
    });
    expect(stopped.book.positions).toHaveLength(0);
    expect(stopped.book.closed[0]!.reason).toBe('stop');
    expect(stopped.book.closed[0]!.exitPrice).toBe(95);
    expect(stopped.events[0]?.phase).toBe('close');
  });

  it('liquidates a long when price trades through the liquidation price', () => {
    const opened = openPerp(createBook(10_000), perp(), env);
    if (!opened.ok) throw new Error('setup');
    const done = step(opened.value.book, {
      prices: { BTC: 90 },
      prev: { BTC: 95 },
      fx: 1,
      takerFee: env.takerFee,
      makerFee: env.makerFee,
      memeFee: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      now: env.now,
    });
    expect(done.book.positions).toHaveLength(0);
    expect(done.book.closed[0]!.reason).toBe('liquidation');
    expect(done.book.closed[0]!.exitPrice).toBeCloseTo(90.5);
  });

  it('converts pnl into account currency', () => {
    const opened = openPerp(createBook(10_000), perp(), { ...env, fx: 1.4 });
    if (!opened.ok) throw new Error('setup');
    const pos = opened.value.book.positions[0]!;
    expect(pos.marginAccount).toBeCloseTo(100);
    expect(unrealizedAccount(pos, 110, 1.4)).toBeCloseTo(100);
  });
});

describe('spot memes', () => {
  it('buys and sells with slippage and fees against the shared cash balance', () => {
    const fx = 1.25;
    const buy = openSpot(
      createBook(10_000),
      { coin: 'mint', symbol: 'MEME', name: 'Meme', spendAccount: 1000 },
      { ...env, price: 0.1, fx, slippage: 0.01, memeFee: 0.001 },
    );
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    expect(buy.value.book.cash).toBeCloseTo(9000);
    const pos = buy.value.book.positions[0]!;
    const fill = 0.1 * 1.01;
    const size = (1000 / fx) * (1 - 0.001) / fill;
    expect(pos.size).toBeCloseTo(size);
    expect(pos.leverage).toBe(1);
    const sell = closePosition(buy.value.book, pos.id, 1, { ...env, price: 0.2, fx, slippage: 0.01, memeFee: 0.001 });
    expect(sell.ok).toBe(true);
    if (!sell.ok) return;
    const exit = 0.2 * 0.99;
    const gross = size * exit;
    const proceeds = (gross - gross * 0.001) * fx;
    expect(sell.value.book.closed[0]!.realizedPnlAccount).toBeCloseTo(proceeds - 1000);
    expect(sell.value.book.cash).toBeCloseTo(9000 + proceeds);
    expect(sell.value.book.positions).toHaveLength(0);
  });
});

describe('risk panel', () => {
  it('reports margin share, liquidation distance, and loss at the stop including fees', () => {
    const risk = assessRisk({
      kind: 'perp',
      side: 'long',
      price: 100,
      fx: 1,
      leverage: 10,
      marginAccount: 100,
      stop: 95,
      feeRate: 0.00045,
      slippage: 0,
      maintenanceRate: 0.005,
      balance: 10_000,
      warnPct: 0.02,
      dangerPct: 0.1,
    });
    expect(risk.size).toBeCloseTo(10);
    expect(risk.notionalAccount).toBeCloseTo(1000);
    expect(risk.marginPct).toBeCloseTo(0.01);
    expect(risk.liquidationPrice).toBeCloseTo(90.5);
    expect(risk.liquidationDistancePct).toBeCloseTo(9.5);
    const loss = 50 + 1000 * 0.00045 + 950 * 0.00045;
    expect(risk.riskAccount).toBeCloseTo(loss);
    expect(risk.riskPct).toBeCloseTo(loss / 10_000);
    expect(risk.overWarn).toBe(false);
    expect(risk.stopValid).toBe(true);
  });

  it('flags risk above the configured share of balance and an invalid stop', () => {
    const hot = assessRisk({
      kind: 'perp',
      side: 'long',
      price: 100,
      fx: 1,
      leverage: 10,
      marginAccount: 500,
      stop: 90,
      feeRate: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      balance: 10_000,
      warnPct: 0.02,
      dangerPct: 0.1,
    });
    expect(hot.riskAccount).toBeCloseTo(500);
    expect(hot.overWarn).toBe(true);
    expect(hot.overDanger).toBe(false);
    const bad = assessRisk({ ...hot, stop: 120, marginAccount: 100, feeRate: 0, slippage: 0, maintenanceRate: 0.005, balance: 10_000, warnPct: 0.02, dangerPct: 0.1, kind: 'perp', side: 'long', price: 100, fx: 1, leverage: 10 });
    expect(bad.stopValid).toBe(false);
    expect(bad.riskAccount).toBeNull();
  });
});
