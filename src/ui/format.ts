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

export function formatPx(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs > 0 && abs < 0.00001) return value.toExponential(2);
  if (abs > 0 && abs < 0.01) {
    return new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 }).format(value);
  }
  let digits = 2;
  if (abs >= 100) digits = 2;
  else if (abs >= 1) digits = 3;
  else digits = 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Math.min(2, digits),
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatMoney(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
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
  const digits = Math.min(8, Math.max(0, decimals));
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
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
