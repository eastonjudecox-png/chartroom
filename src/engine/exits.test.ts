import { describe, expect, it } from 'vitest';
import { planExits } from './exits';
import { createBook, openPerp, step } from './matching';

const env = {
  price: 100,
  fx: 1,
  takerFee: 0,
  makerFee: 0,
  memeFee: 0,
  slippage: 0,
  maintenanceRate: 0.005,
  now: 1,
};

describe('multiple exits', () => {
  it('rejects a stop on the wrong side and percents over 100', () => {
    const wrong = planExits('long', 100, [{ price: '110', pct: '100' }], []);
    expect(wrong.ok).toBe(false);
    const over = planExits('long', 100, [], [
      { price: '110', pct: '60' },
      { price: '120', pct: '50' },
    ]);
    expect(over.ok).toBe(false);
  });

  it('closes part of the position at each take-profit and leaves the remainder', () => {
    const opened = openPerp(
      createBook(10_000),
      {
        coin: 'BTC',
        symbol: 'BTC',
        name: 'Bitcoin',
        side: 'long',
        leverage: 10,
        maxLeverage: 20,
        szDecimals: 4,
        sizing: { mode: 'margin', value: 100 },
        orderType: 'market',
        stops: [
          { price: 90, fraction: 0.4 },
          { price: 80, fraction: 0.6 },
        ],
        takes: [
          { price: 110, fraction: 0.5 },
          { price: 120, fraction: 0.3 },
        ],
      },
      env,
    );
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const size = opened.value.book.positions[0]!.size;
    expect(size).toBeCloseTo(10);
    const first = step(opened.value.book, {
      prices: { BTC: 111 },
      prev: { BTC: 100 },
      fx: 1,
      takerFee: 0,
      makerFee: 0,
      memeFee: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      now: 2,
    });
    expect(first.book.positions[0]!.size).toBeCloseTo(size * 0.5);
    expect(first.book.positions[0]!.takes).toHaveLength(1);
    expect(first.book.closed[0]!.size).toBeCloseTo(size * 0.5);
    const second = step(first.book, {
      prices: { BTC: 121 },
      prev: { BTC: 111 },
      fx: 1,
      takerFee: 0,
      makerFee: 0,
      memeFee: 0,
      slippage: 0,
      maintenanceRate: 0.005,
      now: 3,
    });
    expect(second.book.positions[0]!.size).toBeCloseTo(size * 0.2);
    expect(second.book.positions[0]!.takes ?? []).toHaveLength(0);
  });
});