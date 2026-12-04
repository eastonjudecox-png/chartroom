import type { AccountCurrency } from '../config';

export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export interface DecimalFormatOptions {
  /** Significant digits kept when |value| < 1. Default 4. */
  significant?: number;
  /** Maximum fraction digits when |value| >= 1. Default 4. */
  maxFraction?: number;
  /** Insert thousands separators. Default true. */
  grouping?: boolean;
}

/**
 * Plain decimal text. Never uses exponential notation.
 * Values below 1 keep about four significant digits after the leading zeros.
 * Trailing zeros are removed. 9.04e-6 renders as 0.00000904.
 */
export function formatDecimal(value: number, options: DecimalFormatOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const significant = options.significant ?? 4;
  const maxFraction = options.maxFraction ?? 4;
  const grouping = options.grouping !== false;
  const negative = value < 0;
  const abs = Math.abs(value);
  const places = abs >= 1 ? maxFraction : fractionPlaces(abs, significant);
  const fixed = abs.toFixed(places);
  const body = grouping ? groupThousands(trimTrailingZeros(fixed)) : trimTrailingZeros(fixed);
  return negative ? `-${body}` : body;
}

/** Smallest price step that still shows the last significant digit. */
export function minMoveFor(value: number): number {
  const abs = Math.abs(value);
  if (!(abs > 0) || !Number.isFinite(abs)) return 0.01;
  const places = abs >= 1 ? 4 : fractionPlaces(abs, 4);
  return 10 ** -Math.min(places, 12);
}

function fractionPlaces(abs: number, significant: number): number {
  const exp = Math.floor(Math.log10(abs));
  const scaled = abs / 10 ** exp;
  const magnitude = scaled >= 10 ? exp + 1 : scaled < 1 ? exp - 1 : exp;
  return Math.min(40, Math.max(0, -magnitude + significant - 1));
}

function trimTrailingZeros(fixed: string): string {
  if (!fixed.includes('.')) return fixed;
  const trimmed = fixed.replace(/0+$/, '').replace(/\.$/, '');
  return trimmed === '-0' || trimmed === '' ? '0' : trimmed;
}

function groupThousands(value: string): string {
  const negative = value.startsWith('-');
  const body = negative ? value.slice(1) : value;
  const [whole, fraction] = body.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const joined = fraction !== undefined && fraction !== '' ? `${grouped}.${fraction}` : grouped;
  return negative ? `-${joined}` : joined;
}

export function formatPx(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return formatDecimal(value);
}

export function formatPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatMoney(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs !== 0 && abs < 0.01) {
    const { prefix, suffix } = currencyAffix(currency);
    return `${value < 0 ? '-' : ''}${prefix}${formatDecimal(abs)}${suffix}`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function currencyAffix(currency: string): { prefix: string; suffix: string } {
  const parts = new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(1);
  let prefix = '';
  let suffix = '';
  let seenNumber = false;
  for (const part of parts) {
    if (part.type === 'integer' || part.type === 'group' || part.type === 'decimal' || part.type === 'fraction') {
      seenNumber = true;
      continue;
    }
    if (seenNumber) suffix += part.value;
    else prefix += part.value;
  }
  return { prefix, suffix };
}

export function formatCompactUsd(value?: number): string {
  if (value === undefined || !Number.isFinite(value) || Math.abs(value) < 1) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const unit = (n: number, suffix: string) => {
    const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
    return `${sign}$${n.toFixed(digits)}${suffix}`;
  };
  if (abs >= 1e12) return unit(abs / 1e12, 'T');
  if (abs >= 1e9) return unit(abs / 1e9, 'B');
  if (abs >= 1e6) return unit(abs / 1e6, 'M');
  if (abs >= 1e3) return unit(abs / 1e3, 'K');
  return `${sign}$${abs.toFixed(abs >= 1 ? 2 : 4)}`;
}

export function formatSize(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return '—';
  const places = Math.min(8, Math.max(0, decimals));
  if (value !== 0 && Math.abs(value) < 1) {
    return formatDecimal(value, { significant: Math.max(4, places), grouping: true });
  }
  return formatDecimal(value, { maxFraction: places, grouping: true });
}

export function formatAge(ts?: number, now = Date.now()): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  const delta = Math.max(0, now - ts);
  const min = Math.floor(delta / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

export function formatWhen(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts);
}

export function signedClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return 'flat';
  return value > 0 ? 'up' : 'down';
}

export function sparkline(values: number[], up: boolean): string {
  if (values.length < 2) return '<span class="spark spark-empty" aria-hidden="true"></span>';
  const w = 96;
  const h = 32;
  const pad = 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((value, index) => {
      const x = pad + (index / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((value - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const color = up ? 'var(--up)' : 'var(--down)';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

export function initials(symbol: string): string {
  const clean = symbol.replace(/[^a-z0-9]/gi, '');
  return (clean.slice(0, 2) || '?').toUpperCase();
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function moneyTone(currency: AccountCurrency | string): string {
  return currency;
}
