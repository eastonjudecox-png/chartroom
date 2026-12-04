/**
 * Chartroom tunables. Rebrand and retune the simulator from this file.
 * No personal data, wallet addresses, or API keys belong here.
 */
export const config = {
  appName: 'Chartroom',
  shortName: 'Chartroom',
  description: 'Simulated trading and trading education. No real money.',
  disclaimer: 'Simulated trading for education. Not financial advice. No real money.',
  memeDisclaimer:
    'Meme coins are extremely volatile and often go to zero. Simulated trading only. Not financial advice.',
  passcodeNote:
    'This passcode is a convenience lock on this device. It is not strong security, and anyone with access to the browser storage can remove it.',

  colors: {
    ink: '#141B2D',
    accent: '#16A34A',
    accentStrong: '#127A38',
    navy: '#12192A',
    paper: '#F4F2EC',
    down: '#C2413A',
  },

  storageKey: 'chartroom.state',
  schemaVersion: 1,

  defaultCurrency: 'CAD' as const,
  defaultBalance: 10_000,
  currencies: ['CAD', 'USD', 'EUR', 'GBP', 'AUD'] as const,

  fees: {
    taker: 0.00045,
    maker: 0.00015,
    /** Spot meme trades use this taker-style rate. */
    meme: 0.001,
  },
  memeSlippage: 0.01,
  /** Isolated-margin maintenance rate used in the educational liquidation estimate. */
  maintenanceMarginRate: 0.005,
  /** Education cap. A market may publish a lower max, which wins. */
  maxLeverage: 20,
  leverageSteps: [1, 2, 3, 5, 10, 20],

  risk: {
    warnBalancePct: 0.02,
    dangerBalancePct: 0.1,
    warnNoStop: true,
  },

  inactivityMs: 5 * 60 * 1000,
  lockOnResume: true,
  inactivityChoices: [
    { id: '1m', label: '1 minute', ms: 60_000 },
    { id: '5m', label: '5 minutes', ms: 5 * 60_000 },
    { id: '15m', label: '15 minutes', ms: 15 * 60_000 },
    { id: '60m', label: '1 hour', ms: 60 * 60_000 },
    { id: 'never', label: 'Never', ms: 0 },
  ],

  emotions: ['Calm', 'Curious', 'Confident', 'Unsure', 'FOMO', 'Fearful', 'Frustrated', 'Patient'],

  endpoints: {
    hyperliquid: 'https://api.hyperliquid.xyz/info',
    frankfurter: 'https://api.frankfurter.dev/v1/latest',
    erApi: 'https://open.er-api.com/v6/latest/USD',
    gecko: 'https://api.geckoterminal.com/api/v2',
    dexscreener: 'https://api.dexscreener.com',
    /** Tried first. As of ship, this host rejects browser origins. */
    pump: 'https://frontend-api-v3.pump.fun',
  },

  /** Minimum spacing between Hyperliquid requests. */
  hyperliquidGapMs: 1100,
  /** GeckoTerminal public guidance is about 30 calls per minute. */
  geckoGapMs: 2200,
  dexGapMs: 400,

  hlDex: 'xyz',

  corePerps: [
    { coin: 'BTC', symbol: 'BTC', name: 'Bitcoin', kind: 'crypto' as const },
    { coin: 'ETH', symbol: 'ETH', name: 'Ethereum', kind: 'crypto' as const },
    { coin: 'SOL', symbol: 'SOL', name: 'Solana', kind: 'crypto' as const },
  ],

  intervals: [
    { id: '1m', label: '1m' },
    { id: '5m', label: '5m' },
    { id: '15m', label: '15m' },
    { id: '1h', label: '1h' },
    { id: '4h', label: '4h' },
    { id: '1d', label: '1D' },
  ] as const,

  chartAttribution: 'Charts by TradingView Lightweight Charts (Apache-2.0).',

  premium: {
    monthlyCad: 7.99,
    yearlyCad: 59,
  },
} as const;

/**
 * Checkout link for Premium. Set VITE_PREMIUM_CHECKOUT_URL at build time.
 * Empty means the pay button does not navigate.
 */
export const PREMIUM_CHECKOUT_URL: string = readCheckoutUrl();

function readCheckoutUrl(): string {
  const raw = import.meta.env.VITE_PREMIUM_CHECKOUT_URL;
  if (typeof raw !== 'string') return '';
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return '';
  return url;
}

export type IntervalId = (typeof config.intervals)[number]['id'];
export type AccountCurrency = (typeof config.currencies)[number];
export type ExperienceMode = 'beginner' | 'pro';

export type InstrumentKind = 'crypto' | 'index';

export interface InstrumentDef {
  coin: string;
  symbol: string;
  name: string;
  kind: InstrumentKind;
  szDecimals?: number;
  maxLeverage?: number;
}
