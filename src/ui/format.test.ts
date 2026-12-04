import { describe, expect, it } from 'vitest';
import { formatDecimal, formatMoney, formatPx, formatSize, minMoveFor } from './format';

describe('formatDecimal', () => {
  it('renders tiny prices as plain decimals', () => {
    expect(formatDecimal(9.04e-6)).toBe('0.00000904');
    expect(formatPx(9.04e-6)).toBe('0.00000904');
    expect(formatDecimal(1.23e-10)).toBe('0.000000000123');
    expect(formatDecimal(0.0001234)).toBe('0.0001234');
  });

  it('keeps ordinary prices readable and drops trailing zeros', () => {
    expect(formatDecimal(0.5)).toBe('0.5');
    expect(formatDecimal(1.2345)).toBe('1.2345');
    expect(formatDecimal(12345.678)).toBe('12,345.678');
    expect(formatDecimal(48950)).toBe('48,950');
    expect(formatDecimal(48.5)).toBe('48.5');
  });

  it('handles zero and negatives', () => {
    expect(formatDecimal(0)).toBe('0');
    expect(formatDecimal(-0)).toBe('0');
    expect(formatDecimal(-9.04e-6)).toBe('-0.00000904');
    expect(formatDecimal(-12345.678)).toBe('-12,345.678');
  });

  it('never emits scientific notation', () => {
    const samples = [9.04e-6, 1.23e-10, 1.23e-7, 0.5, 1.2345, 12345.678, -9.04e-6, 8.1e20];
    for (const sample of samples) {
      expect(formatDecimal(sample)).not.toMatch(/e[+-]/i);
      expect(formatPx(sample)).not.toMatch(/e[+-]/i);
    }
  });

  it('formats tiny money and sizes with the same decimals', () => {
    expect(formatMoney(9.04e-6, 'USD')).toBe('$0.00000904');
    expect(formatMoney(-1.23e-10, 'CAD')).toContain('0.000000000123');
    expect(formatMoney(10000, 'CAD')).toBe('CA$10,000.00');
    expect(formatSize(9.04e-6)).toBe('0.00000904');
    expect(formatSize(12345.5, 4)).toBe('12,345.5');
  });

  it('picks a chart step small enough for the last shown digit', () => {
    expect(minMoveFor(9.04e-6)).toBeLessThanOrEqual(1e-8);
    expect(minMoveFor(45000)).toBeCloseTo(0.0001);
    expect(minMoveFor(1.23e-10)).toBeGreaterThan(0);
    expect(minMoveFor(1.23e-10)).toBeLessThan(1e-10);
  });
});
