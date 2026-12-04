import { config, type AccountCurrency } from '../config';

export interface FxQuote {
  currency: AccountCurrency;
  /** Account currency units for one US dollar. */
  usdToAccount: number;
  asOf: string;
  source: string;
}

export function parseFrankfurter(payload: unknown, currency: AccountCurrency): number | null {
  if (!payload || typeof payload !== 'object') return null;
  const rates = (payload as { rates?: unknown }).rates;
  if (!rates || typeof rates !== 'object') return null;
  if (currency === 'USD') return 1;
  const value = (rates as Record<string, unknown>)[currency];
  return typeof value === 'number' && value > 0 ? value : null;
}

export function parseErApi(payload: unknown, currency: AccountCurrency): number | null {
  if (!payload || typeof payload !== 'object') return null;
  const rates = (payload as { rates?: unknown }).rates;
  if (!rates || typeof rates !== 'object') return null;
  if (currency === 'USD') return 1;
  const value = (rates as Record<string, unknown>)[currency];
  return typeof value === 'number' && value > 0 ? value : null;
}

export async function fetchFx(currency: AccountCurrency, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<FxQuote> {
  if (currency === 'USD') {
    return { currency, usdToAccount: 1, asOf: new Date().toISOString().slice(0, 10), source: 'Identity' };
  }
  try {
    const response = await fetchImpl(`${config.endpoints.frankfurter}?from=USD&to=${currency}`, { signal });
    if (!response.ok) throw new Error(String(response.status));
    const rate = parseFrankfurter(await response.json(), currency);
    if (rate) {
      return { currency, usdToAccount: rate, asOf: new Date().toISOString().slice(0, 10), source: 'Frankfurter' };
    }
  } catch {
    /* fall through */
  }
  const response = await fetchImpl(config.endpoints.erApi, { signal });
  if (!response.ok) throw new Error('FX unavailable');
  const rate = parseErApi(await response.json(), currency);
  if (!rate) throw new Error('FX unavailable');
  return { currency, usdToAccount: rate, asOf: new Date().toISOString().slice(0, 10), source: 'ExchangeRate-API' };
}
