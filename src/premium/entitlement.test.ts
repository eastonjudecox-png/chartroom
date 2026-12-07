import { describe, expect, it } from 'vitest';
import { PREMIUM_CHECKOUT_URL } from '../config';
import { hasPremium } from './entitlement';
import { defaultSettings } from '../storage/schema';
import { createBook } from '../engine/matching';
import { memeDetailHtml, premiumHtml, shellHtml, workspaceHtml, type ViewModel } from '../ui/view';

function view(overrides: Partial<ViewModel> = {}): ViewModel {
  return {
    route: 'chart',
    mode: 'pro',
    settings: { ...defaultSettings(), mode: 'pro', patternOverlay: true },
    book: createBook(10_000),
    journal: [],
    quotes: [],
    prices: {},
    fx: 1.4,
    fxLabel: '1 USD = 1.4000 CAD',
    status: { state: 'live', detail: 'Live' },
    symbol: 'BTC',
    interval: '1h',
    marketQuery: '',
    marketFilter: 'all',
    memes: [],
    memeState: 'ready',
    memeNote: '',
    memeTab: 'trending',
    memeQuery: '',
    meme: {
      id: 'solana:onoda',
      chain: 'solana',
      address: 'onoda',
      name: 'The Last Trencher',
      symbol: 'ONODA',
      capBasis: 'fdv',
      source: 'geckoterminal',
      highRisk: true,
      priceUsd: 0.00000216,
    },
    memeChartLabel: '5-minute candles',
    historyTab: 'closed',
    learnQuery: '',
    ticket: {
      side: 'long',
      orderType: 'market',
      leverage: 2,
      sizing: 'notional',
      amount: '250',
      limit: '',
      stop: '',
      take: '',
    },
    memeAmount: '100',
    memeStop: '',
    memeTake: '',
    orderError: '',
    patterns: [
      {
        id: 'doji',
        index: 1,
        time: 1,
        name: 'Doji',
        bias: 'neutral',
        explanation: 'Indecision inside one candle.',
      },
    ],
    equityValue: 10_000,
    ...overrides,
  };
}

describe('premium gating', () => {
  it('does not unlock from client-controlled state', () => {
    const store = new Map<string, string>();
    Object.assign(globalThis, {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? 'pro',
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
      location: { search: '?pro=1&premium=true', hash: '#/pro' },
    });
    expect(hasPremium()).toBe(false);
    expect(hasPremium.toString()).not.toMatch(/localStorage|location|searchParams/);
  });

  it('replaces the mode toggle with Pay for Premium', () => {
    const html = shellHtml();
    expect(html).toContain('Pay for Premium');
    expect(html).toContain('data-route="premium"');
    expect(html).not.toContain('data-action="mode"');
    expect(html).not.toContain('data-mode="pro"');
    expect(html).not.toContain('>Pro<');
  });

  it('hides pattern overlays and pro ticket fields', () => {
    const html = workspaceHtml(view());
    expect(html).not.toContain('data-action="pattern-toggle"');
    expect(html).not.toContain('pattern-chip');
    expect(html).not.toContain('data-action="sizing"');
    expect(html).not.toContain('data-live="funding"');
    expect(html).not.toContain('data-live="mark"');
    expect(html).toContain('Cash to use');
    expect(html).toContain('Open long');
  });

  it('hides meme detail and shows a locked premium state', () => {
    const html = memeDetailHtml(view({ route: 'meme' }));
    expect(html).toContain('meme-chart-lock');
    expect(html).toContain('data-premium-lock="meme-detail"');
    expect(html).toContain('Pay for Premium');
    expect(html).not.toContain('data-action="meme-buy"');
    expect(html).not.toContain('id="chart-host"');
    expect(html).not.toContain('Buy ONODA');
  });

  it('shows the price and a checkout button that does nothing until a link is configured', () => {
    const html = premiumHtml();
    expect(html).toContain('C$7.99');
    expect(html).toContain('C$59');
    expect(html).toContain('Advanced charts');
    expect(html).toContain('Meme details');
    expect(html).toContain('Payments coming soon');
    expect(html).not.toContain('href=');
    expect(PREMIUM_CHECKOUT_URL).toBe('');
  });
});
