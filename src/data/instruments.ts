import type { InstrumentDef } from '../config';

export interface UniverseEntry {
  name: string;
  szDecimals: number;
  maxLeverage: number;
  isDelisted?: boolean;
}

interface IndexRule {
  test: RegExp;
  symbol: string;
  name: string;
}

/** Neutral display names. Matching is on the venue id, never a trademark in the UI. */
const INDEX_RULES: IndexRule[] = [
  { test: /(^|:)(SP500|SPX|GSPC|US500)$/i, symbol: 'US500', name: 'US 500' },
  { test: /(^|:)(XYZ100|NDX|NAS100|NASDAQ100|US100)$/i, symbol: 'US100', name: 'US 100' },
];

export function toIndexInstrument(entry: UniverseEntry): InstrumentDef | null {
  if (entry.isDelisted) return null;
  const rule = INDEX_RULES.find((item) => item.test.test(entry.name));
  if (!rule) return null;
  return {
    coin: entry.name,
    symbol: rule.symbol,
    name: rule.name,
    kind: 'index',
    szDecimals: entry.szDecimals,
    maxLeverage: entry.maxLeverage,
  };
}

export function discoverIndexes(entries: UniverseEntry[]): InstrumentDef[] {
  const found = new Map<string, InstrumentDef>();
  for (const entry of entries) {
    const instrument = toIndexInstrument(entry);
    if (!instrument) continue;
    const current = found.get(instrument.symbol);
    if (!current || entry.name.endsWith(instrument.symbol === 'US500' ? 'SP500' : 'XYZ100')) {
      found.set(instrument.symbol, instrument);
    }
  }
  return [...found.values()];
}
