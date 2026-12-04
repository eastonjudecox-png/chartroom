import { config, type InstrumentDef, type IntervalId } from '../config';
import { HttpError, RequestGate } from './scheduler';
import type { Candle, FeedStatus, Quote } from './types';
import {
  buildInstruments,
  candleLookbackMs,
  createInfoClient,
  indexCtx,
  parseCandles,
  parseMetaAndCtxs,
  parseMids,
  quoteFromParts,
  type AssetCtx,
} from './hyperliquid';
import { discoverIndexes, type UniverseEntry } from './instruments';

type Listener = () => void;

export class MarketHub {
  quotes: Quote[] = [];
  instruments: InstrumentDef[] = config.corePerps.map((item) => ({ ...item }));
  status: FeedStatus = { state: 'connecting', detail: 'Connecting to market data…' };
  private readonly gate = new RequestGate(config.hyperliquidGapMs);
  private readonly client = createInfoClient();
  private readonly listeners = new Set<Listener>();
  private mids: Record<string, number> = {};
  private xyzMids: Record<string, number> = {};
  private mainUniverse: UniverseEntry[] = [];
  private xyzUniverse: UniverseEntry[] = [];
  private mainCtx: AssetCtx[] = [];
  private xyzCtx: AssetCtx[] = [];
  private sparks = new Map<string, { points: number[]; at: number }>();
  private sparkCursor = 0;
  private candles = new Map<string, { candles: Candle[]; at: number }>();
  private chartCoin = 'BTC';
  private chartInterval: IntervalId = '1h';
  private chartDirty = true;
  private cursor = 0;
  private stopped = true;
  private running = false;
  private timer = 0;
  private failStreak = 0;
  private metaAt = 0;
  private xyzMetaAt = 0;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  quote(coin: string): Quote | undefined {
    return this.quotes.find((item) => item.coin === coin);
  }

  price(coin: string): number | null {
    return this.quote(coin)?.price ?? null;
  }

  candlesFor(coin: string, interval: string): Candle[] {
    return this.candles.get(`${coin}|${interval}`)?.candles ?? [];
  }

  setChart(coin: string, interval: IntervalId): void {
    if (this.chartCoin !== coin || this.chartInterval !== interval) this.chartDirty = true;
    this.chartCoin = coin;
    this.chartInterval = interval;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    void this.loop();
  }

  stop(): void {
    this.stopped = true;
    window.clearTimeout(this.timer);
  }

  private async loop(): Promise<void> {
    if (this.running) return;
    this.running = true;
    while (!this.stopped) {
      if (typeof document !== 'undefined' && document.hidden) {
        await new Promise((resolve) => window.setTimeout(resolve, 5000));
        if (this.stopped) break;
      }
      await this.gate.wait();
      if (this.stopped) break;
      try {
        await this.runSlot();
        this.failStreak = 0;
        this.gate.recover();
        if (this.status.state !== 'live') {
          this.status = { state: 'live', detail: 'Live' };
        }
        this.rebuild();
        this.emit();
      } catch (error) {
        const status = error instanceof HttpError ? error.status : (error as { status?: number }).status;
        if (status === 429) {
          this.gate.backoff();
          this.status = { state: 'delayed', detail: 'Market data is rate limited. Retrying.' };
        } else {
          this.failStreak += 1;
          this.status = {
            state: this.failStreak > 2 ? 'offline' : 'delayed',
            detail: this.quotes.length ? 'Market data delayed. Showing the last prices.' : 'Market data is unreachable.',
          };
        }
        this.emit();
      }
    }
    this.running = false;
  }

  private async runSlot(): Promise<void> {
    if (this.chartDirty || this.chartIsStale()) {
      await this.pullChart();
      this.chartDirty = false;
      return;
    }
    const slots = ['mids', 'xyz', 'meta', 'spark', 'mids', 'xyzMeta', 'spark'] as const;
    const slot = slots[this.cursor % slots.length]!;
    this.cursor += 1;
    if (slot === 'mids') await this.pullMids(false);
    else if (slot === 'xyz') await this.pullMids(true);
    else if (slot === 'meta') {
      if (Date.now() - this.metaAt < 20_000) await this.pullSpark();
      else await this.pullMeta(false);
    } else if (slot === 'xyzMeta') {
      if (Date.now() - this.xyzMetaAt < 20_000) await this.pullSpark();
      else await this.pullMeta(true);
    } else await this.pullSpark();
  }

  private chartIsStale(): boolean {
    const row = this.candles.get(`${this.chartCoin}|${this.chartInterval}`);
    return !row || Date.now() - row.at > 20_000;
  }

  private async pullMids(xyz: boolean): Promise<void> {
    const payload = await this.client.post(xyz ? { type: 'allMids', dex: config.hlDex } : { type: 'allMids' });
    const parsed = parseMids(payload);
    if (xyz) this.xyzMids = parsed;
    else this.mids = parsed;
  }

  private async pullMeta(xyz: boolean): Promise<void> {
    const payload = await this.client.post(xyz ? { type: 'metaAndAssetCtxs', dex: config.hlDex } : { type: 'metaAndAssetCtxs' });
    const parsed = parseMetaAndCtxs(payload);
    if (xyz) {
      this.xyzUniverse = parsed.universe;
      this.xyzCtx = parsed.ctxs;
      this.xyzMetaAt = Date.now();
    } else {
      this.mainUniverse = parsed.universe;
      this.mainCtx = parsed.ctxs;
      this.metaAt = Date.now();
    }
  }

  private async pullChart(): Promise<void> {
    const now = Date.now();
    const lookback = candleLookbackMs[this.chartInterval] ?? 24 * 60 * 60 * 1000;
    const payload = await this.client.post({
      type: 'candleSnapshot',
      req: { coin: this.chartCoin, interval: this.chartInterval, startTime: now - lookback, endTime: now },
    });
    const candles = parseCandles(payload);
    this.candles.set(`${this.chartCoin}|${this.chartInterval}`, { candles, at: now });
    if (candles.length) {
      this.sparks.set(this.chartCoin, { points: candles.slice(-32).map((c) => c.close), at: now });
    }
  }

  private async pullSpark(): Promise<void> {
    const targets = this.instruments.map((item) => item.coin);
    if (!targets.length) return;
    const coin = targets[this.sparkCursor % targets.length]!;
    this.sparkCursor += 1;
    const cached = this.sparks.get(coin);
    if (cached && Date.now() - cached.at < 5 * 60_000) return;
    const now = Date.now();
    const payload = await this.client.post({
      type: 'candleSnapshot',
      req: { coin, interval: '1h', startTime: now - 36 * 60 * 60 * 1000, endTime: now },
    });
    const candles = parseCandles(payload);
    if (candles.length) this.sparks.set(coin, { points: candles.slice(-32).map((c) => c.close), at: now });
  }

  private rebuild(): void {
    const indexes = discoverIndexes(this.xyzUniverse);
    const merged = buildInstruments(config.corePerps, this.xyzUniverse);
    for (const instrument of merged) {
      const meta =
        this.mainUniverse.find((entry) => entry.name === instrument.coin) ??
        this.xyzUniverse.find((entry) => entry.name === instrument.coin);
      if (meta) {
        instrument.szDecimals = meta.szDecimals;
        instrument.maxLeverage = meta.maxLeverage;
      }
    }
    if (indexes.length || this.mainUniverse.length) this.instruments = merged;
    this.quotes = this.instruments.map((instrument) => {
      const xyz = instrument.kind === 'index';
      const universe = xyz ? this.xyzUniverse : this.mainUniverse;
      const ctxs = xyz ? this.xyzCtx : this.mainCtx;
      const mids = xyz ? { ...this.mids, ...this.xyzMids } : this.mids;
      return quoteFromParts(instrument, mids, indexCtx(universe, ctxs, instrument.coin), this.sparks.get(instrument.coin)?.points ?? []);
    });
  }
}
