import { config, type AccountCurrency, type ExperienceMode } from '../config';
import type { Book, JournalEntry } from '../engine/types';
import { createBook } from '../engine/matching';

export type { JournalEntry };

export interface PasscodeRecord {
  salt: string;
  hash: string;
  iterations: number;
}

export interface Settings {
  currency: AccountCurrency;
  startingBalance: number;
  takerFee: number;
  makerFee: number;
  memeFee: number;
  memeSlippage: number;
  maintenanceMarginRate: number;
  maxLeverage: number;
  inactivityMs: number;
  lockOnResume: boolean;
  mode: ExperienceMode;
  riskWarnPct: number;
  riskDangerPct: number;
  warnNoStop: boolean;
  favorites: string[];
  patternOverlay: boolean;
  passcode: PasscodeRecord | null;
  /** When false, the convenience lock stays off after the user disables it. */
  lockEnabled: boolean;
  lastSymbol: string;
  interval: string;
}

export interface PersistedState {
  version: number;
  settings: Settings;
  book: Book;
  journal: JournalEntry[];
}

export function defaultSettings(): Settings {
  return {
    currency: config.defaultCurrency,
    startingBalance: config.defaultBalance,
    takerFee: config.fees.taker,
    makerFee: config.fees.maker,
    memeFee: config.fees.meme,
    memeSlippage: config.memeSlippage,
    maintenanceMarginRate: config.maintenanceMarginRate,
    maxLeverage: config.maxLeverage,
    inactivityMs: config.inactivityMs,
    lockOnResume: config.lockOnResume,
    mode: 'beginner',
    riskWarnPct: config.risk.warnBalancePct,
    riskDangerPct: config.risk.dangerBalancePct,
    warnNoStop: config.risk.warnNoStop,
    favorites: ['BTC', 'ETH'],
    patternOverlay: false,
    passcode: null,
    lockEnabled: true,
    lastSymbol: 'BTC',
    interval: '1h',
  };
}

export function freshState(): PersistedState {
  return {
    version: config.schemaVersion,
    settings: defaultSettings(),
    book: createBook(config.defaultBalance),
    journal: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Migration hook. Unknown future versions pass through field-by-field normalization. */
export function migrate(raw: unknown): PersistedState {
  const base = freshState();
  if (!isRecord(raw)) return base;
  const version = typeof raw.version === 'number' ? raw.version : 0;
  let current: Record<string, unknown> = raw;
  if (version < 1) current = migrateToV1(current);
  return normalizeState(current);
}

function migrateToV1(raw: Record<string, unknown>): Record<string, unknown> {
  return { ...raw, version: 1 };
}

function normalizeState(raw: Record<string, unknown>): PersistedState {
  const defaults = freshState();
  const settingsIn = isRecord(raw.settings) ? raw.settings : {};
  const settings: Settings = { ...defaults.settings, ...pickSettings(settingsIn) };
  if (!config.currencies.includes(settings.currency)) settings.currency = config.defaultCurrency;
  if (settings.mode !== 'beginner' && settings.mode !== 'pro') settings.mode = 'beginner';
  if (!Array.isArray(settings.favorites)) settings.favorites = [...defaults.settings.favorites];
  if (!settings.passcode || typeof settings.passcode.hash !== 'string' || typeof settings.passcode.salt !== 'string') {
    settings.passcode = null;
  }
  const bookIn = isRecord(raw.book) ? raw.book : {};
  const book: Book = {
    cash: typeof bookIn.cash === 'number' && Number.isFinite(bookIn.cash) ? bookIn.cash : settings.startingBalance,
    positions: Array.isArray(bookIn.positions) ? (bookIn.positions as Book['positions']) : [],
    orders: Array.isArray(bookIn.orders) ? (bookIn.orders as Book['orders']) : [],
    closed: Array.isArray(bookIn.closed) ? (bookIn.closed as Book['closed']) : [],
    fills: Array.isArray(bookIn.fills) ? (bookIn.fills as Book['fills']) : [],
  };
  return {
    version: config.schemaVersion,
    settings,
    book,
    journal: Array.isArray(raw.journal) ? (raw.journal as JournalEntry[]) : [],
  };
}

function pickSettings(input: Record<string, unknown>): Partial<Settings> {
  const out: Partial<Settings> = {};
  const keys: (keyof Settings)[] = [
    'currency',
    'startingBalance',
    'takerFee',
    'makerFee',
    'memeFee',
    'memeSlippage',
    'maintenanceMarginRate',
    'maxLeverage',
    'inactivityMs',
    'lockOnResume',
    'mode',
    'riskWarnPct',
    'riskDangerPct',
    'warnNoStop',
    'favorites',
    'patternOverlay',
    'passcode',
    'lockEnabled',
    'lastSymbol',
    'interval',
  ];
  for (const key of keys) {
    if (key in input) (out as Record<string, unknown>)[key] = input[key];
  }
  return out;
}
