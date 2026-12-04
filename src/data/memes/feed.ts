import type { Candle } from '../types';
import type { MemeSource, MemeToken } from './types';
import { SourceUnavailable } from './types';

export interface MemeFeedOptions {
  pump: MemeSource;
  gecko: MemeSource;
  dex: MemeSource;
}

export interface MemeLoadMeta {
  source: string;
  note: string;
}

/**
 * Tries Pump.fun once. That API rejects browser origins, so the session
 * falls through to GeckoTerminal and then DexScreener.
 */
export class MemeFeed {
  private pumpDisabled = false;
  private pumpProbe: Promise<MemeToken[] | null> | null = null;
  private note = 'Checking meme sources…';
  lastSource = '';

  constructor(private readonly sources: MemeFeedOptions) {}

  get statusNote(): string {
    return this.note;
  }

  private async tryPump(kind: 'new' | 'trending', signal?: AbortSignal): Promise<MemeToken[] | null> {
    if (this.pumpDisabled) return null;
    if (!this.pumpProbe) {
      this.pumpProbe = this.sources.pump
        .listNew(signal)
        .then((rows) => {
          if (!rows.length) {
            this.pumpDisabled = true;
            this.note = 'Pump.fun returned no browser-readable coins. Using GeckoTerminal Solana pools instead.';
            return null;
          }
          this.lastSource = 'pumpfun';
          this.note = 'New coins from Pump.fun. Prices may be completed from other public feeds.';
          return rows;
        })
        .catch((error: unknown) => {
          this.pumpDisabled = true;
          this.note =
            error instanceof SourceUnavailable
              ? error.message
              : 'Pump.fun blocks browser requests (CORS). Using GeckoTerminal Solana pools instead.';
          return null;
        });
    }
    const probed = await this.pumpProbe;
    if (!probed?.length) return null;
    if (kind === 'new') return probed;
    try {
      return await this.sources.pump.listTrending(signal);
    } catch {
      return null;
    }
  }

  private async fromGeckoOrDex(
    kind: 'new' | 'trending' | 'search',
    query: string | undefined,
    signal?: AbortSignal,
  ): Promise<MemeToken[]> {
    try {
      const rows =
        kind === 'search'
          ? await this.sources.gecko.search(query ?? '', signal)
          : kind === 'new'
            ? await this.sources.gecko.listNew(signal)
            : await this.sources.gecko.listTrending(signal);
      if (rows.length || kind === 'search') {
        this.lastSource = 'geckoterminal';
        if (!this.pumpDisabled) this.note = 'Data: GeckoTerminal.';
        else if (!this.note.includes('GeckoTerminal') && !this.note.includes('Pump')) {
          this.note = 'Pump.fun blocks browser requests (CORS). Using GeckoTerminal Solana pools instead.';
        }
        return rows;
      }
    } catch {
      /* try dex */
    }
    const rows =
      kind === 'search'
        ? await this.sources.dex.search(query ?? '', signal)
        : kind === 'new'
          ? await this.sources.dex.listNew(signal)
          : await this.sources.dex.listTrending(signal);
    this.lastSource = 'dexscreener';
    this.note = 'GeckoTerminal was unavailable. Showing DexScreener Solana markets.';
    return rows;
  }

  async listNew(signal?: AbortSignal): Promise<MemeToken[]> {
    const pumped = await this.tryPump('new', signal);
    if (pumped?.length) return pumped;
    return this.fromGeckoOrDex('new', undefined, signal);
  }

  async listTrending(signal?: AbortSignal): Promise<MemeToken[]> {
    const pumped = await this.tryPump('trending', signal);
    if (pumped?.length) return pumped;
    return this.fromGeckoOrDex('trending', undefined, signal);
  }

  async search(query: string, signal?: AbortSignal): Promise<MemeToken[]> {
    return this.fromGeckoOrDex('search', query, signal);
  }

  async candles(token: MemeToken, signal?: AbortSignal): Promise<{ candles: Candle[]; mode: 'ohlcv' | 'none' }> {
    try {
      const candles = await this.sources.gecko.candles(token, signal);
      if (candles.length) return { candles, mode: 'ohlcv' };
    } catch {
      /* none */
    }
    try {
      const candles = await this.sources.dex.candles(token, signal);
      if (candles.length) return { candles, mode: 'ohlcv' };
    } catch {
      /* none */
    }
    return { candles: [], mode: 'none' };
  }
}
