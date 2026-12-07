import { ownerUidFrom, readFirebaseConfig, shouldSkipPasscode } from '../auth/access';
import { startAuthSession, type AuthSession } from '../auth/session';
import { config, type IntervalId } from '../config';
import { fetchFx, type FxQuote } from '../data/fx';
import { MarketHub } from '../data/marketHub';
import { createLiveMemeFeed } from '../data/memes/sources';
import type { MemeToken } from '../data/memes/types';
import { planExits } from '../engine/exits';
import { detectPatterns } from '../engine/patterns';
import type { Candle } from '../data/types';
import { cancelOrder, closePosition, openPerp, openSpot, step, unrealizedAccount } from '../engine/matching';
import type { EngineEvent, JournalEntry, Side } from '../engine/types';
import { findTerm } from '../glossary/terms';
import { hashPasscode, isValidPasscode, verifyPasscode } from '../storage/passcode';
import { AccountStore } from '../storage/store';
import { ChartPane } from './chartPane';
import { closeDialogHtml, reduceCloseConfirm, type CloseTarget } from './confirmClose';
import { clampTradeChartHeight, readTradeChartHeight, TRADE_CHART_DEFAULT, TRADE_CHART_STEP, writeTradeChartHeight } from './tradeChartSize';
import { historyCsv } from './csv';
import { formatMoney, formatPct, formatPx, formatSize, initials, signedClass } from './format';
import {
  accountEquity,
  blotterHtml,
  authLoadingHtml,
  lockHtml,
  loginHtml,
  memeListHtml,
  modalHtml,
  pageTitle,
  glossaryListHtml,
  quoteListHtml,
  riskHtml,
  screenHtml,
  sheetHtml,
  shellHtml,
  type Route,
  type TicketDraft,
  type ViewModel,
} from './view';
import { assessRisk } from '../engine/risk';
import { grantSessionPremium, hasPremium } from '../premium/entitlement';

interface JournalDraft {
  title: string;
  detail: string;
  phase: 'open' | 'close';
  positionId?: string;
  closedTradeId?: string;
  entryId?: string;
  symbol: string;
  name: string;
  side: Side;
  reason: string;
  emotion: string;
  confidence: number;
  lesson: string;
}

const routes: Route[] = ['markets', 'chart', 'trade', 'memes', 'meme', 'history', 'journal', 'learn', 'settings', 'premium'];

export class App {
  private readonly hub = new MarketHub();
  private readonly memes = createLiveMemeFeed();
  private readonly chart = new ChartPane();
  private shell = false;
  private locked = false;
  private setup = false;
  private pass = '';
  private passConfirm = '';
  private passStage: 'enter' | 'confirm' = 'enter';
  private passError = '';
  private shake = false;
  private route: Route = 'markets';
  private memeAddress = '';
  private marketQuery = '';
  private marketFilter: ViewModel['marketFilter'] = 'all';
  private memeTab: 'new' | 'trending' = 'new';
  private memeQuery = '';
  private memeNew: MemeToken[] = [];
  private memeTrend: MemeToken[] = [];
  private memeSearch: MemeToken[] | null = null;
  private memeState: ViewModel['memeState'] = 'loading';
  private activeMeme: MemeToken | null = null;
  private memeChartLabel = 'Loading candles…';
  private memeCandles: Candle[] = [];
  private memeTicks: { time: number; value: number }[] = [];
  private historyTab: 'fills' | 'closed' = 'closed';
  private learnQuery = '';
  private orderError = '';
  private fx: FxQuote | null = null;
  private prices: Record<string, number> = {};
  private prev: Record<string, number | undefined> = {};
  private ticket: TicketDraft = {
    side: 'long',
    orderType: 'market',
    leverage: 2,
    sizing: 'margin',
    amount: '250',
    limit: '',
    stop: '',
    take: '',
    stops: [{ price: '', pct: '100' }],
    takes: [{ price: '', pct: '' }],
  };
  private memeAmount = '100';
  private memeStop = '';
  private memeTake = '';
  private sheet: JournalDraft | null = null;
  private modal = false;
  private pendingClose: CloseTarget | null = null;
  private tradeChartHeight = readTradeChartHeight(typeof localStorage === 'undefined' ? null : localStorage);
  private chartDrag: { y: number; height: number; pointer: number } | null = null;
  private lastFit = '';
  private authGate: 'off' | 'loading' | 'login' | 'in' = 'off';
  private authError = '';
  private authSession: AuthSession | null = null;
  private signedInLabel = '';
  private signedInUid = '';
  private ownerSession = false;
  private seenUid = '';
  private lastActivity = Date.now();
  private hiddenAt = 0;
  private searchTimer = 0;
  private memeTimer = 0;
  private fxTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly store: AccountStore) {}

  start(): void {
    this.store.subscribe(() => this.onStore());
    this.hub.subscribe(() => this.onQuotes());
    this.hub.start();
    this.readHash();
    if (!this.beginAuth()) this.bootLock();
    window.addEventListener('hashchange', () => {
      this.readHash();
      this.renderScreen();
    });
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('pointerdown', (event) => this.onPointerDown(event), { capture: true });
    window.addEventListener('pointermove', (event) => this.moveChartDrag(event));
    window.addEventListener('pointerup', () => this.endChartDrag());
    window.addEventListener('pointercancel', () => this.endChartDrag());
    this.applyTradeChartHeight(this.tradeChartHeight, false);
    window.addEventListener('keydown', (event) => this.onKey(event));
    window.setInterval(() => this.checkIdle(), 5000);
    void this.refreshFx();
    this.fxTimer = window.setInterval(() => void this.refreshFx(), 60_000);
    void this.refreshMemes();
    this.memeTimer = window.setInterval(() => void this.refreshMemes(), 35_000);
    this.render();
  }

  private gated(): boolean {
    return this.authGate === 'loading' || this.authGate === 'login';
  }

  private beginAuth(): boolean {
    const env = import.meta.env;
    const firebaseConfig = readFirebaseConfig(env);
    if (!firebaseConfig) {
      console.warn(
        'Chartroom: Firebase config is missing (VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID). Sign-in gate is off.',
      );
      this.authGate = 'off';
      return false;
    }
    const ownerUid = ownerUidFrom(env);
    this.authGate = 'loading';
    void startAuthSession(firebaseConfig, ownerUid, (user, premium) => {
      grantSessionPremium(premium);
      if (!user) {
        this.ownerSession = false;
        this.seenUid = '';
        this.signedInLabel = '';
        this.signedInUid = '';
        this.authGate = 'login';
        this.shell = false;
        this.render();
        return;
      }
      const firstSight = user.uid !== this.seenUid;
      this.seenUid = user.uid;
      this.signedInUid = user.uid;
      this.signedInLabel = user.email || user.displayName || 'Signed in';
      this.ownerSession = shouldSkipPasscode(user.uid, ownerUid);
      this.authGate = 'in';
      if (firstSight) {
        if (this.ownerSession) {
          this.locked = false;
          this.setup = false;
        } else this.bootLock();
        this.shell = false;
      }
      this.render();
    }).then(
      (session) => {
        this.authSession = session;
      },
      (error) => {
        console.warn('Chartroom: Firebase failed to start. Sign-in gate is off.', error);
        grantSessionPremium(false);
        this.authGate = 'off';
        this.authSession = null;
        this.bootLock();
        this.render();
      },
    );
    return true;
  }

  private async signIn(provider: 'google' | 'github'): Promise<void> {
    if (!this.authSession) return;
    this.authError = '';
    try {
      if (provider === 'google') await this.authSession.signInGoogle();
      else await this.authSession.signInGitHub();
    } catch {
      this.authError = provider === 'google' ? 'Google sign-in did not finish. Try again.' : 'GitHub sign-in did not finish. Try again.';
      if (this.authGate === 'login') this.render();
    }
  }

  private onPointerDown(event: PointerEvent): void {
    this.bump();
    const grip = (event.target as HTMLElement | null)?.closest?.('[data-action="chart-drag"]');
    if (!grip) return;
    this.chartDrag = { y: event.clientY, height: this.tradeChartHeight, pointer: event.pointerId };
    (grip as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  private moveChartDrag(event: PointerEvent): void {
    if (!this.chartDrag || event.pointerId !== this.chartDrag.pointer) return;
    this.applyTradeChartHeight(this.chartDrag.height + (event.clientY - this.chartDrag.y), false);
  }

  private endChartDrag(): void {
    if (!this.chartDrag) return;
    this.chartDrag = null;
    writeTradeChartHeight(localStorage, this.tradeChartHeight);
  }

  private nudgeTradeChart(delta: number): void {
    this.applyTradeChartHeight(this.tradeChartHeight + delta, true);
  }

  private applyTradeChartHeight(height: number, persist: boolean): void {
    this.tradeChartHeight = clampTradeChartHeight(height);
    document.documentElement.style.setProperty('--trade-chart-h', `${this.tradeChartHeight}px`);
    if (persist) writeTradeChartHeight(localStorage, this.tradeChartHeight);
    requestAnimationFrame(() => this.chart.refit());
  }

  private bootLock(): void {
    if (this.ownerSession) {
      this.locked = false;
      this.setup = false;
      return;
    }
    const settings = this.store.snapshot.settings;
    if (settings.lockEnabled && !settings.passcode) {
      this.setup = true;
      this.locked = true;
    } else if (settings.lockEnabled && settings.passcode) {
      this.locked = true;
    }
  }

  private readHash(): void {
    const raw = location.hash.replace(/^#\/?/, '');
    if (raw.startsWith('meme/')) {
      this.route = 'meme';
      this.memeAddress = decodeURIComponent(raw.slice(5));
      return;
    }
    this.route = routes.includes(raw as Route) ? (raw as Route) : 'markets';
  }

  private writeHash(): void {
    const next = this.route === 'meme' && this.memeAddress ? `#/meme/${encodeURIComponent(this.memeAddress)}` : `#/${this.route}`;
    if (location.hash !== next) history.replaceState(null, '', next);
  }

  private settings() {
    return this.store.snapshot.settings;
  }

  private fxRate(): number {
    return this.fx?.usdToAccount && this.fx.usdToAccount > 0 ? this.fx.usdToAccount : 1;
  }

  private bump(): void {
    this.lastActivity = Date.now();
  }

  private checkIdle(): void {
    const settings = this.settings();
    if (!settings.lockEnabled || !settings.passcode || this.locked) return;
    if (settings.inactivityMs > 0 && Date.now() - this.lastActivity > settings.inactivityMs) this.lock();
  }

  private onVisibility(): void {
    if (document.hidden) {
      this.hiddenAt = Date.now();
      return;
    }
    const settings = this.settings();
    if (settings.lockEnabled && settings.passcode && settings.lockOnResume && this.hiddenAt && Date.now() - this.hiddenAt > 1500) {
      this.lock();
    }
    this.hiddenAt = 0;
  }

  private lock(): void {
    if (this.ownerSession || this.gated()) return;
    if (!this.settings().passcode) return;
    this.capture();
    this.locked = true;
    this.setup = false;
    this.pass = '';
    this.passError = '';
    this.shell = false;
    this.chart.destroy();
    this.render();
  }

  private model(): ViewModel {
    const settings = this.settings();
    const book = this.store.snapshot.book;
    const quote = this.hub.quote(settings.lastSymbol);
    const symbol = quote ? settings.lastSymbol : this.hub.quotes[0]?.coin ?? settings.lastSymbol;
    const interval = (config.intervals.some((item) => item.id === settings.interval) ? settings.interval : '1h') as IntervalId;
    const candles = this.hub.candlesFor(symbol, interval);
    const patterns = hasPremium() && settings.patternOverlay ? detectPatterns(candles) : [];
    const memes = this.memeQuery.trim() && this.memeSearch ? this.memeSearch : this.memeTab === 'new' ? this.memeNew : this.memeTrend;
    return {
      route: this.route,
      mode: hasPremium() ? 'pro' : 'beginner',
      settings,
      book,
      journal: this.store.snapshot.journal,
      quotes: this.hub.quotes,
      prices: this.prices,
      fx: this.fxRate(),
      fxLabel: this.fx ? `1 USD = ${this.fx.usdToAccount.toFixed(4)} ${settings.currency} · ${this.fx.source}` : 'Loading USD conversion…',
      status: this.hub.status,
      symbol,
      interval,
      marketQuery: this.marketQuery,
      marketFilter: this.marketFilter,
      memes,
      memeState: this.memeState,
      memeNote: this.memes.statusNote,
      memeTab: this.memeTab,
      memeQuery: this.memeQuery,
      meme: this.activeMeme,
      memeChartLabel: this.memeChartLabel,
      historyTab: this.historyTab,
      learnQuery: this.learnQuery,
      ticket: this.ticket,
      memeAmount: this.memeAmount,
      memeStop: this.memeStop,
      memeTake: this.memeTake,
      orderError: this.orderError,
      patterns,
      equityValue: accountEquity(book, this.prices, this.fxRate()),
      authOn: this.authGate === 'in',
      signedInLabel: this.signedInLabel,
      signedInUid: this.signedInUid,
    };
  }

  private render(): void {
    if (this.authGate === 'loading') {
      this.root.innerHTML = authLoadingHtml();
      this.shell = false;
      return;
    }
    if (this.authGate === 'login') {
      this.root.innerHTML = loginHtml(this.authError);
      this.shell = false;
      this.bindOnce();
      return;
    }
    if (this.locked) {
      this.root.innerHTML = lockHtml({
        setup: this.setup,
        stage: this.passStage,
        length: this.pass.length,
        error: this.passError,
        shake: this.shake,
      });
      this.bindOnce();
      return;
    }
    if (!this.shell) {
      this.root.innerHTML = shellHtml();
      this.shell = true;
      this.bindOnce();
    }
    this.paintChrome();
    this.renderScreen();
  }

  private paintChrome(): void {
    if (this.gated()) return;
    const view = this.model();
    const [title, sub] = pageTitle(this.route, view.meme);
    const titleEl = document.getElementById('page-title');
    const subEl = document.getElementById('page-sub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;
    document.querySelectorAll<HTMLElement>('[data-action="nav"]').forEach((button) => {
      button.classList.toggle('active', button.dataset.route === this.route || (this.route === 'meme' && button.dataset.route === 'memes'));
    });
    const fx = document.querySelector('[data-live="fx"]');
    if (fx) fx.textContent = view.fxLabel;
    const status = document.querySelector<HTMLElement>('[data-live="status"]');
    if (status) {
      status.className = `status-pill ${view.status.state}`;
      const label = status.querySelector('span');
      if (label) label.textContent = view.status.state === 'live' ? 'Live' : view.status.detail;
    }
    this.patchAccount();
  }

  private renderScreen(capture = true): void {
    if (this.locked || this.gated()) return;
    if (capture) this.capture();
    const screen = document.getElementById('screen');
    if (!screen) return;
    const view = this.model();
    screen.innerHTML = screenHtml(view);
    screen.dataset.screen = this.route;
    document.getElementById('sheet-root')!.innerHTML = sheetHtml(this.sheet ? { ...this.sheet } : null);
    this.paintModals();
    this.afterPaint(view);
    this.writeHash();
    this.hub.setChart(view.symbol, view.interval);
  }

  private afterPaint(view: ViewModel): void {
    const host = document.getElementById('chart-host');
    if (!host || host.offsetParent === null) {
      this.chart.destroy();
      return;
    }
    this.chart.mount(host);
    const fitKey = `${view.route}|${view.symbol}|${view.interval}|${view.meme?.address ?? ''}|${view.memeChartLabel}`;
    const fit = fitKey !== this.lastFit;
    if (view.route === 'meme') {
      if (this.memeCandles.length) this.chart.setCandles(this.memeCandles, null, (text) => this.readout(text), fit);
      else this.chart.setLine(this.memeTicks, (text) => this.readout(text), fit);
    } else {
      const candles = this.hub.candlesFor(view.symbol, view.interval);
      this.chart.setCandles(candles, hasPremium() && view.settings.patternOverlay ? view.patterns : null, (text) => this.readout(text), fit);
    }
    if (fit) this.lastFit = fitKey;
    if (view.route === 'trade') requestAnimationFrame(() => this.chart.refit());
    this.chart.setProtectionLines(this.protectionLines());
    document.querySelectorAll<HTMLImageElement>('img[data-fallback]').forEach((img) => {
      img.addEventListener('error', () => {
        const span = document.createElement('span');
        span.className = 'avatar-fallback';
        span.textContent = img.dataset.fallback || initials('??');
        img.replaceWith(span);
      }, { once: true });
    });
  }

  private readout(text: string): void {
    const el = document.getElementById('readout');
    if (el) el.textContent = text;
  }

  private bindOnce(): void {
    this.root.onclick = (event) => {
      const target = event.target as HTMLElement;
      const button = target.closest<HTMLElement>('[data-action]');
      if (!button || !this.root.contains(button)) return;
      void this.onAction(button, event);
    };
    this.root.oninput = (event) => {
      const target = event.target as HTMLElement;
      if (target.id === 'market-search') {
        this.marketQuery = (target as HTMLInputElement).value;
        const body = document.getElementById('quote-body');
        if (body) body.innerHTML = quoteListHtml(this.model());
      } else if (target.id === 'meme-search') {
        this.memeQuery = (target as HTMLInputElement).value;
        window.clearTimeout(this.searchTimer);
        this.searchTimer = window.setTimeout(() => void this.searchMemes(), 280);
      } else if (target.id === 'learn-search') {
        this.learnQuery = (target as HTMLInputElement).value;
        const list = document.getElementById('glossary-list');
        if (list) list.innerHTML = glossaryListHtml(this.model());
      } else if (
        target.id === 'ticket-amount' ||
        target.id === 'ticket-limit' ||
        target.id === 'meme-amount' ||
        target.id === 'meme-stop' ||
        target.id === 'meme-take' ||
        target.matches('[data-exit-price], [data-exit-pct]')
      ) {
        this.capture();
        this.patchRisk();
        this.paintExitHints();
        this.chart.setProtectionLines(this.protectionLines());
      }
    };
  }

  private async onAction(button: HTMLElement, event: Event): Promise<void> {
    const action = button.dataset.action;
    if (action === 'sign-in-google' || action === 'sign-in-github') {
      await this.signIn(action === 'sign-in-google' ? 'google' : 'github');
      return;
    }
    if (action === 'sign-out') {
      this.authError = '';
      try {
        await this.authSession?.signOut();
      } catch {
        this.toast('Could not sign out');
      }
      return;
    }
    if (action === 'pass-digit') this.pushDigit(button.dataset.digit ?? '');
    else if (action === 'pass-del') this.pass = this.pass.slice(0, -1);
    else if (action === 'pass-clear') this.pass = '';
    else if (action === 'pass-go') await this.submitPass();
    else if (action === 'nav') this.go(button.dataset.route as Route);
    else if (action === 'more') document.getElementById('more-menu')?.classList.toggle('hidden');
    else if (action === 'lock') this.lock();
    else if (action === 'favorite') {
      event.stopPropagation();
      const coin = button.dataset.coin ?? '';
      const favorites = new Set(this.settings().favorites);
      if (favorites.has(coin)) favorites.delete(coin);
      else favorites.add(coin);
      this.store.patchSettings({ favorites: [...favorites] });
    } else if (action === 'select-symbol') {
      const coin = button.dataset.coin;
      if (!coin) return;
      this.orderError = '';
      this.store.patchSettings({ lastSymbol: coin });
      if (this.route === 'markets') this.go('chart');
      else this.renderScreen();
    } else if (action === 'market-filter') {
      this.marketFilter = (button.dataset.filter as ViewModel['marketFilter']) ?? 'all';
      const body = document.getElementById('quote-body');
      if (body) body.innerHTML = quoteListHtml(this.model());
      document.querySelectorAll('[data-action="market-filter"]').forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.filter === this.marketFilter));
    } else if (action === 'interval') {
      this.store.patchSettings({ interval: button.dataset.interval });
      this.lastFit = '';
      this.renderScreen();
    } else if (action === 'pattern-toggle') {
      if (!hasPremium()) {
        this.go('premium');
        return;
      }
      this.store.patchSettings({ patternOverlay: !this.settings().patternOverlay });
      this.lastFit = '';
      this.renderScreen();
    } else if (action === 'side' || action === 'ordertype' || action === 'sizing' || action === 'leverage') {
      if (action === 'side') this.ticket.side = button.dataset.side === 'short' ? 'short' : 'long';
      if (action === 'ordertype') this.ticket.orderType = button.dataset.type === 'limit' ? 'limit' : 'market';
      if (action === 'sizing') this.ticket.sizing = (button.dataset.sizing as TicketDraft['sizing']) ?? 'margin';
      if (action === 'leverage') this.ticket.leverage = Number(button.dataset.lev) || 1;
      if (action === 'ordertype') this.renderScreen();
      else {
        this.syncTicketButtons();
        this.patchRisk();
      }
    }
    else if (action === 'chart-smaller') this.nudgeTradeChart(-TRADE_CHART_STEP);
    else if (action === 'chart-larger') this.nudgeTradeChart(TRADE_CHART_STEP);
    else if (action === 'chart-reset') this.applyTradeChartHeight(TRADE_CHART_DEFAULT, true);
    else if (action === 'add-exit') {
      this.capture();
      const kind = button.dataset.kind === 'take' ? 'takes' : 'stops';
      const rows = this.ticket[kind] ?? [];
      this.ticket[kind] = [...rows, { price: '', pct: '' }];
      this.renderScreen(false);
    } else if (action === 'remove-exit') {
      this.capture();
      const kind = button.dataset.kind === 'take' ? 'takes' : 'stops';
      const index = Number(button.dataset.index);
      const rows = (this.ticket[kind] ?? []).filter((_, row) => row !== index);
      this.ticket[kind] = rows.length ? rows : [{ price: '', pct: kind === 'stops' ? '100' : '' }];
      this.renderScreen(false);
    } else if (action === 'submit-order') this.submitPerp();
    else if (action === 'close-pos') this.askClose(button.dataset.id ?? '', 1);
    else if (action === 'close-part') {
      const id = button.dataset.id ?? '';
      const input = this.root.querySelector<HTMLInputElement>(`[data-partial="${CSS.escape(id)}"]`);
      const pct = Number(input?.value) / 100;
      this.askClose(id, pct);
    } else if (action === 'cancel-order') this.askCancel(button.dataset.id ?? '');
    else if (action === 'dismiss-close') {
      if (button.classList.contains('modal-back') && event.target !== button) return;
      this.dismissClose();
    } else if (action === 'confirm-close') this.confirmClose();
    else if (action === 'pattern-info') this.openNote(button.dataset.name ?? 'Pattern', button.dataset.text ?? '', button);
    else if (action === 'term') this.openTerm(button.dataset.term ?? '', button);
    else if (action === 'meme-tab') {
      this.memeTab = button.dataset.tab === 'trending' ? 'trending' : 'new';
      this.memeSearch = null;
      this.renderScreen();
    } else if (action === 'open-meme') void this.openMeme(button.dataset.address ?? '');
    else if (action === 'retry-memes') void this.refreshMemes();
    else if (action === 'meme-buy') this.buyMeme();
    else if (action === 'meme-sell') {
      const token = this.activeMeme;
      const position = token ? this.store.snapshot.book.positions.find((item) => item.coin === token.address) : undefined;
      if (!token?.priceUsd || !position) return;
      this.prices[token.address] = token.priceUsd;
      this.askClose(position.id, Number(button.dataset.pct) / 100);
    }
    else if (action === 'copy') {
      const value = button.dataset.copy ?? '';
      void navigator.clipboard?.writeText(value);
      this.toast('Address copied');
    } else if (action === 'history-tab') {
      this.historyTab = button.dataset.tab === 'fills' ? 'fills' : 'closed';
      this.renderScreen();
    } else if (action === 'export-csv') this.exportCsv();
    else if (action === 'journal-open') this.promptForPosition(button.dataset.id ?? '', 'open');
    else if (action === 'journal-trade') this.promptForTrade(button.dataset.id ?? '');
    else if (action === 'journal-edit') this.editJournal(button.dataset.id ?? '');
    else if (action === 'emotion') {
      if (this.sheet) this.sheet.emotion = button.dataset.emotion ?? '';
      this.paintSheet();
    } else if (action === 'confidence') {
      if (this.sheet) this.sheet.confidence = Number(button.dataset.n) || 3;
      this.paintSheet();
    } else if (action === 'journal-skip') this.sheet = null;
    else if (action === 'journal-save') this.saveJournal();
    else if (action === 'save-settings') this.saveSettings();
    else if (action === 'ask-reset') this.modal = true;
    else if (action === 'close-modal') this.modal = false;
    else if (action === 'confirm-reset') {
      this.store.resetTrading();
      this.modal = false;
      this.toast('Paper account reset');
    } else if (action === 'change-passcode') await this.changePasscode();
    else if (action === 'disable-passcode') await this.disablePasscode();
    else if (action === 'enable-passcode') {
      this.setup = true;
      this.locked = true;
      this.pass = '';
      this.passStage = 'enter';
      this.shell = false;
      this.chart.destroy();
    }
    if (action === 'journal-skip') this.paintSheet();
    if (action === 'ask-reset' || action === 'close-modal') {
      this.paintModals();
    }
    if (this.locked && ['pass-digit', 'pass-del', 'pass-clear', 'pass-go', 'enable-passcode'].includes(action ?? '')) this.render();
  }

  private syncTicketButtons(): void {
    this.root.querySelectorAll<HTMLElement>('[data-action="side"]').forEach((el) => {
      const on = el.dataset.side === this.ticket.side;
      el.classList.toggle('active', on);
    });
    this.root.querySelectorAll<HTMLElement>('[data-action="ordertype"]').forEach((el) => el.classList.toggle('active', el.dataset.type === this.ticket.orderType));
    this.root.querySelectorAll<HTMLElement>('[data-action="sizing"]').forEach((el) => el.classList.toggle('active', el.dataset.sizing === this.ticket.sizing));
    this.root.querySelectorAll<HTMLElement>('[data-action="leverage"]').forEach((el) => el.classList.toggle('active', Number(el.dataset.lev) === this.ticket.leverage));
    const submit = this.root.querySelector('[data-action="submit-order"]');
    if (submit) submit.textContent = this.ticket.side === 'long' ? 'Open long' : 'Open short';
  }

  private pushDigit(digit: string): void {
    if (this.pass.length >= 6) return;
    this.pass += digit;
    this.passError = '';
    if (!this.setup && this.pass.length === 6) void this.submitPass();
  }

  private async submitPass(): Promise<void> {
    if (!isValidPasscode(this.pass)) {
      this.failPass('Use 4 to 6 digits.');
      return;
    }
    if (this.setup) {
      if (this.passStage === 'enter') {
        this.passConfirm = this.pass;
        this.pass = '';
        this.passStage = 'confirm';
        this.render();
        return;
      }
      if (this.pass !== this.passConfirm) {
        this.passStage = 'enter';
        this.passConfirm = '';
        this.failPass('Those codes did not match. Try again.');
        return;
      }
      const record = await hashPasscode(this.pass);
      this.store.patchSettings({ passcode: record, lockEnabled: true });
      this.finishUnlock();
      return;
    }
    const record = this.settings().passcode;
    if (!record || !(await verifyPasscode(this.pass, record))) {
      this.failPass('Wrong passcode.');
      return;
    }
    this.finishUnlock();
  }

  private failPass(message: string): void {
    this.passError = message;
    this.pass = '';
    this.shake = true;
    this.render();
    window.setTimeout(() => {
      this.shake = false;
    }, 400);
  }

  private finishUnlock(): void {
    this.locked = false;
    this.setup = false;
    this.pass = '';
    this.passStage = 'enter';
    this.shell = false;
    this.lastActivity = Date.now();
    this.render();
  }

  private go(route: Route): void {
    document.getElementById('more-menu')?.classList.add('hidden');
    this.orderError = '';
    this.route = route;
    this.renderScreen();
    this.paintChrome();
  }

  private paintExitHints(): void {
    const quote = this.hub.quote(this.model().symbol);
    const ref = this.ticket.orderType === 'limit' && Number(this.ticket.limit) > 0 ? Number(this.ticket.limit) : quote?.price ?? 0;
    if (!(ref > 0)) return;
    for (const kind of ['stop', 'take'] as const) {
      const hint = this.root.querySelector(`[data-exit-hint="${kind}"]`);
      if (!hint) continue;
      const rows = (kind === 'stop' ? this.ticket.stops : this.ticket.takes) ?? [];
      const planned = planExits(this.ticket.side, ref, kind === 'stop' ? rows : [], kind === 'take' ? rows : []);
      if (!planned.ok) hint.textContent = planned.error;
      else {
        const remainder = kind === 'stop' ? planned.plan.stopRemainder : planned.plan.takeRemainder;
        hint.textContent = `Remainder ${Math.round(remainder * 100)}% stays open.`;
      }
    }
  }

  private readExitRows(kind: 'stop' | 'take'): { price: string; pct: string }[] | null {
    const rows = [...this.root.querySelectorAll<HTMLElement>(`[data-exit="${kind}"]`)];
    if (!rows.length) return null;
    return rows.map((row) => ({
      price: (row.querySelector('[data-exit-price]') as HTMLInputElement | null)?.value ?? '',
      pct: (row.querySelector('[data-exit-pct]') as HTMLInputElement | null)?.value ?? '',
    }));
  }

  private protectionLines(): { price: number; title: string; color: string }[] {
    const fromRows = (rows: { price: string }[] | undefined, prefix: string, color: string) =>
      (rows ?? [])
        .map((row, index) => ({ price: Number(row.price), title: `${prefix}${index + 1}`, color }))
        .filter((line) => line.price > 0);
    const draft = [
      ...fromRows(this.ticket.takes, 'TP', '#16A34A'),
      ...fromRows(this.ticket.stops, 'SL', '#D45D56'),
    ];
    if (draft.length) return draft;
    const position = this.store.snapshot.book.positions.find((item) => item.coin === this.model().symbol);
    if (!position) return [];
    const stops = position.stops?.length ? position.stops : position.stopLoss ? [{ price: position.stopLoss }] : [];
    const takes = position.takes?.length ? position.takes : position.takeProfit ? [{ price: position.takeProfit }] : [];
    return [
      ...takes.map((level, index) => ({ price: level.price, title: `TP${index + 1}`, color: '#16A34A' })),
      ...stops.map((level, index) => ({ price: level.price, title: `SL${index + 1}`, color: '#D45D56' })),
    ];
  }

  private capture(): void {
    const read = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
    const amount = read('ticket-amount');
    if (amount !== undefined) this.ticket.amount = amount;
    const limit = read('ticket-limit');
    if (limit !== undefined) this.ticket.limit = limit;
    const stops = this.readExitRows('stop');
    if (stops) {
      this.ticket.stops = stops;
      this.ticket.stop = stops.find((row) => row.price.trim())?.price ?? '';
    }
    const takes = this.readExitRows('take');
    if (takes) {
      this.ticket.takes = takes;
      this.ticket.take = takes.find((row) => row.price.trim())?.price ?? '';
    }
    const memeAmount = read('meme-amount');
    if (memeAmount !== undefined) this.memeAmount = memeAmount;
    const memeStop = read('meme-stop');
    if (memeStop !== undefined) this.memeStop = memeStop;
    const memeTake = read('meme-take');
    if (memeTake !== undefined) this.memeTake = memeTake;
    if (this.sheet) {
      const reason = (document.getElementById('j-reason') as HTMLTextAreaElement | null)?.value;
      const lesson = (document.getElementById('j-lesson') as HTMLTextAreaElement | null)?.value;
      if (reason !== undefined) this.sheet.reason = reason;
      if (lesson !== undefined) this.sheet.lesson = lesson;
    }
  }

  private env(price: number) {
    const settings = this.settings();
    return {
      price,
      fx: this.fxRate(),
      takerFee: settings.takerFee,
      makerFee: settings.makerFee,
      memeFee: settings.memeFee,
      slippage: settings.memeSlippage,
      maintenanceRate: settings.maintenanceMarginRate,
      now: Date.now(),
    };
  }

  private submitPerp(): void {
    this.capture();
    const view = this.model();
    const quote = this.hub.quote(view.symbol);
    if (!quote?.price) {
      this.orderError = 'Price is not available yet.';
      this.setOrderError();
      return;
    }
    const ref = this.ticket.orderType === 'limit' && Number(this.ticket.limit) > 0 ? Number(this.ticket.limit) : quote.price;
    const planned = planExits(this.ticket.side, ref, this.ticket.stops ?? [], this.ticket.takes ?? []);
    if (!planned.ok) {
      this.orderError = planned.error;
      this.setOrderError();
      return;
    }
    const optional = (value: string) => {
      if (!value.trim()) return undefined;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : undefined;
    };
    const result = openPerp(
      this.store.snapshot.book,
      {
        coin: quote.coin,
        symbol: quote.symbol,
        name: quote.name,
        side: this.ticket.side,
        leverage: this.ticket.leverage,
        maxLeverage: Math.min(this.settings().maxLeverage, quote.maxLeverage || this.settings().maxLeverage),
        szDecimals: quote.szDecimals,
        sizing: {
          mode: hasPremium() ? this.ticket.sizing : 'margin',
          value: Number(this.ticket.amount),
        },
        orderType: this.ticket.orderType,
        limitPrice: optional(this.ticket.limit),
        stops: planned.plan.stops,
        takes: planned.plan.takes,
      },
      this.env(quote.price),
    );
    if (!result.ok) {
      this.orderError = result.error;
      this.setOrderError();
      return;
    }
    this.orderError = '';
    this.store.replaceBook(result.value.book);
    this.queueEvents(result.value.events);
    this.toast(result.value.events.length ? `${quote.symbol} paper ${this.ticket.side} opened` : `${quote.symbol} limit is working`);
    this.patchBlotter();
    this.patchAccount();
    this.setOrderError();
  }

  private paintModals(): void {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = modalHtml(this.modal) + (this.pendingClose ? closeDialogHtml(this.pendingClose) : '');
    if (this.pendingClose) root.querySelector<HTMLButtonElement>('button[data-action="dismiss-close"]')?.focus();
  }

  private askClose(id: string, fraction: number): void {
    const position = this.store.snapshot.book.positions.find((item) => item.id === id);
    if (!position || !(fraction > 0)) return;
    const price = this.prices[position.coin] ?? position.entryPrice;
    const next = reduceCloseConfirm(null, {
      type: 'ask',
      target: {
        kind: 'position',
        id,
        symbol: position.symbol,
        side: position.side,
        sizeLabel: formatSize(position.size, position.kind === 'spot' ? 4 : 5),
        priceLabel: formatPx(price),
        fraction,
      },
    });
    this.pendingClose = next.pending;
    this.paintModals();
  }

  private askCancel(id: string): void {
    const order = this.store.snapshot.book.orders.find((item) => item.id === id);
    if (!order) return;
    const next = reduceCloseConfirm(null, {
      type: 'ask',
      target: {
        kind: 'order',
        id,
        symbol: order.symbol,
        side: order.side,
        sizeLabel: formatSize(order.size, 5),
        priceLabel: formatPx(order.limitPrice),
        fraction: 1,
      },
    });
    this.pendingClose = next.pending;
    this.paintModals();
  }

  private dismissClose(): void {
    this.pendingClose = reduceCloseConfirm(this.pendingClose, { type: 'dismiss' }).pending;
    this.paintModals();
  }

  private confirmClose(): void {
    const next = reduceCloseConfirm(this.pendingClose, { type: 'confirm' });
    this.pendingClose = next.pending;
    this.paintModals();
    if (!next.commit) return;
    if (next.commit.kind === 'order') {
      this.cancel(next.commit.id);
      return;
    }
    const spot = this.store.snapshot.book.positions.find((item) => item.id === next.commit!.id)?.kind === 'spot';
    this.close(next.commit.id, next.commit.fraction);
    if (spot) this.renderScreen();
  }

  private close(id: string, fraction: number): void {
    const position = this.store.snapshot.book.positions.find((item) => item.id === id);
    if (!position) return;
    const price = this.prices[position.coin];
    if (!price) {
      this.toast('Price is not available yet.');
      return;
    }
    const result = closePosition(this.store.snapshot.book, id, fraction, this.env(price));
    if (!result.ok) {
      this.toast(result.error);
      return;
    }
    this.store.replaceBook(result.value.book);
    this.queueEvents(result.value.events);
    this.toast(`${position.symbol} closed`);
  }

  private cancel(id: string): void {
    const result = cancelOrder(this.store.snapshot.book, id);
    if (!result.ok) return;
    this.store.replaceBook(result.value.book);
    this.toast('Order cancelled');
  }

  private buyMeme(): void {
    this.capture();
    const token = this.activeMeme;
    if (!token?.priceUsd) {
      this.orderError = 'Price is not available yet.';
      this.setOrderError();
      return;
    }
    const optional = (value: string) => {
      const parsed = Number(value);
      return value.trim() && Number.isFinite(parsed) ? parsed : undefined;
    };
    const result = openSpot(
      this.store.snapshot.book,
      {
        coin: token.address,
        symbol: token.symbol,
        name: token.name,
        tokenAddress: token.address,
        poolAddress: token.poolAddress,
        iconUrl: token.iconUrl,
        spendAccount: Number(this.memeAmount),
        stopLoss: optional(this.memeStop),
        takeProfit: optional(this.memeTake),
      },
      this.env(token.priceUsd),
    );
    if (!result.ok) {
      this.orderError = result.error;
      this.setOrderError();
      return;
    }
    this.orderError = '';
    this.prices[token.address] = token.priceUsd;
    this.store.replaceBook(result.value.book);
    this.queueEvents(result.value.events);
    this.toast(`Bought paper ${token.symbol}`);
    this.renderScreen();
  }

  private queueEvents(events: EngineEvent[]): void {
    for (const event of events) {
      this.sheet = {
        title: `${event.symbol} ${event.phase === 'open' ? 'opened' : 'closed'}`,
        detail: event.phase === 'open' ? 'What made you open this paper trade?' : `Closed by ${event.reason}. What would you repeat or change?`,
        phase: event.phase,
        positionId: event.positionId,
        closedTradeId: event.closedTradeId,
        symbol: event.symbol,
        name: event.name,
        side: event.side,
        reason: '',
        emotion: '',
        confidence: 3,
        lesson: '',
      };
    }
    this.paintSheet();
  }

  private promptForPosition(id: string, phase: 'open' | 'close'): void {
    const position = this.store.snapshot.book.positions.find((item) => item.id === id);
    if (!position) return;
    const existing = this.store.snapshot.journal.find((entry) => entry.positionId === id && entry.phase === phase);
    this.sheet = {
      title: `${position.symbol} note`,
      detail: 'Edit the note attached to this open trade.',
      phase,
      positionId: id,
      entryId: existing?.id,
      symbol: position.symbol,
      name: position.name,
      side: position.side,
      reason: existing?.reason ?? '',
      emotion: existing?.emotion ?? '',
      confidence: existing?.confidence ?? 3,
      lesson: existing?.lesson ?? '',
    };
    this.paintSheet();
  }

  private promptForTrade(id: string): void {
    const trade = this.store.snapshot.book.closed.find((item) => item.id === id);
    if (!trade) return;
    const existing = this.store.snapshot.journal.find((entry) => entry.closedTradeId === id);
    this.sheet = {
      title: `${trade.symbol} closed`,
      detail: 'A note for this closed trade.',
      phase: 'close',
      positionId: trade.positionId,
      closedTradeId: id,
      entryId: existing?.id,
      symbol: trade.symbol,
      name: trade.name,
      side: trade.side,
      reason: existing?.reason ?? '',
      emotion: existing?.emotion ?? '',
      confidence: existing?.confidence ?? 3,
      lesson: existing?.lesson ?? '',
    };
    this.paintSheet();
  }

  private editJournal(id: string): void {
    const entry = this.store.snapshot.journal.find((item) => item.id === id);
    if (!entry) return;
    this.sheet = {
      title: `${entry.symbol} journal`,
      detail: 'Update this note. It stays on this device.',
      phase: entry.phase,
      positionId: entry.positionId,
      closedTradeId: entry.closedTradeId,
      entryId: entry.id,
      symbol: entry.symbol,
      name: entry.name,
      side: entry.side,
      reason: entry.reason,
      emotion: entry.emotion,
      confidence: entry.confidence,
      lesson: entry.lesson,
    };
    this.paintSheet();
  }

  private saveJournal(): void {
    if (!this.sheet) return;
    this.capture();
    const now = Date.now();
    const entry: JournalEntry = {
      id: this.sheet.entryId || `j_${now}`,
      positionId: this.sheet.positionId,
      closedTradeId: this.sheet.closedTradeId,
      phase: this.sheet.phase,
      symbol: this.sheet.symbol,
      name: this.sheet.name,
      side: this.sheet.side,
      reason: this.sheet.reason.trim(),
      emotion: this.sheet.emotion,
      confidence: this.sheet.confidence,
      lesson: this.sheet.lesson.trim(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.saveJournal(entry);
    this.sheet = null;
    this.toast('Journal saved');
    this.paintSheet();
    if (this.route === 'journal' || this.route === 'history') this.renderScreen();
  }

  private paintSheet(): void {
    const host = document.getElementById('sheet-root');
    if (host) host.innerHTML = sheetHtml(this.sheet);
  }

  private setOrderError(): void {
    const el = document.getElementById('order-error');
    if (el) el.textContent = this.orderError;
  }

  private patchRisk(): void {
    const panel = document.getElementById('risk-panel');
    if (!panel) return;
    const view = this.model();
    if (view.route === 'meme' && view.meme?.priceUsd) {
      const risk = assessRisk({
        kind: 'spot',
        side: 'long',
        price: view.meme.priceUsd,
        fx: view.fx,
        leverage: 1,
        marginAccount: Number(this.memeAmount) || 0,
        stop: Number(this.memeStop) > 0 ? Number(this.memeStop) : undefined,
        feeRate: view.settings.memeFee,
        slippage: view.settings.memeSlippage,
        maintenanceRate: view.settings.maintenanceMarginRate,
        balance: view.equityValue,
        warnPct: view.settings.riskWarnPct,
        dangerPct: view.settings.riskDangerPct,
      });
      panel.innerHTML = riskHtml(risk, view, 'spot');
      return;
    }
    const quote = this.hub.quote(view.symbol);
    if (!quote?.price) return;
    const ref = this.ticket.orderType === 'limit' && Number(this.ticket.limit) > 0 ? Number(this.ticket.limit) : quote.price;
    const sizing = hasPremium() ? this.ticket.sizing : 'margin';
    const amount = Number(this.ticket.amount) || 0;
    const margin = sizing === 'notional' ? amount / this.ticket.leverage : sizing === 'quantity' ? (amount * ref * view.fx) / this.ticket.leverage : amount;
    const risk = assessRisk({
      kind: 'perp',
      side: this.ticket.side,
      price: ref,
      fx: view.fx,
      leverage: this.ticket.leverage,
      marginAccount: margin,
      stop: Number(this.ticket.stop) > 0 ? Number(this.ticket.stop) : undefined,
      feeRate: this.ticket.orderType === 'limit' ? view.settings.makerFee : view.settings.takerFee,
      slippage: 0,
      maintenanceRate: view.settings.maintenanceMarginRate,
      balance: view.equityValue,
      warnPct: view.settings.riskWarnPct,
      dangerPct: view.settings.riskDangerPct,
    });
    panel.innerHTML = riskHtml(risk, view, 'perp');
  }

  private onQuotes(): void {
    const next: Record<string, number> = { ...this.prices };
    for (const quote of this.hub.quotes) {
      if (quote.price) next[quote.coin] = quote.price;
    }
    this.match(next);
    this.prices = next;
    if (this.locked) return;
    const screen = document.getElementById('screen');
    if (!screen || !this.shell) return;
    const known = screen.querySelectorAll('[data-live="px"]').length;
    if ((this.route === 'markets' || this.route === 'chart' || this.route === 'trade') && known === 0 && this.hub.quotes.length) {
      this.renderScreen();
      return;
    }
    const quoteRows = document.querySelectorAll('#quote-body > .quote[data-coin], #watch-list > .quote[data-coin]').length;
    if ((this.route === 'markets' || this.route === 'chart') && quoteRows !== this.hub.quotes.length) {
      this.renderScreen();
      return;
    }
    this.patchPrices();
    this.patchAccount();
    this.patchRisk();
    this.paintChrome();
    if (this.route === 'chart' || this.route === 'trade') {
      const view = this.model();
      const host = document.getElementById('chart-host');
      if (host) {
        this.chart.mount(host);
        const candles = this.hub.candlesFor(view.symbol, view.interval);
        const fitKey = `${view.symbol}|${view.interval}|${candles.length}`;
        this.chart.setCandles(candles, hasPremium() && view.settings.patternOverlay ? detectPatterns(candles) : null, (text) => this.readout(text), this.lastFit !== fitKey);
        this.lastFit = fitKey;
      }
    }
  }

  private match(next: Record<string, number>): void {
    const settings = this.settings();
    const result = step(this.store.snapshot.book, {
      prices: next,
      prev: this.prev,
      fx: this.fxRate(),
      takerFee: settings.takerFee,
      makerFee: settings.makerFee,
      memeFee: settings.memeFee,
      slippage: settings.memeSlippage,
      maintenanceRate: settings.maintenanceMarginRate,
      now: Date.now(),
    });
    this.prev = { ...next };
    if (!result.events.length) return;
    this.store.replaceBook(result.book);
    this.queueEvents(result.events);
    this.toast(result.events.map((event) => `${event.symbol} ${event.reason === 'open' ? 'opened' : event.reason}`).join(' · '));
  }

  private patchPrices(): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-live="px"]')) {
      const price = this.prices[el.dataset.coin ?? ''];
      if (price) el.textContent = formatPx(price);
    }
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-live="chg"]')) {
      const quote = this.hub.quote(el.dataset.coin ?? '');
      if (!quote) continue;
      el.innerHTML = `<span class="chg ${signedClass(quote.changePct)}">${formatPct(quote.changePct)}</span>`;
    }
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-live="head-px"]')) {
      const quote = this.hub.quote(this.settings().lastSymbol);
      if (quote?.price) el.textContent = formatPx(quote.price);
    }
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-live="head-chg"]')) {
      const quote = this.hub.quote(this.settings().lastSymbol);
      if (quote) el.innerHTML = `<span class="chg ${signedClass(quote.changePct)}">${formatPct(quote.changePct)}</span>`;
    }
    const mark = this.root.querySelector('[data-live="mark"]');
    const funding = this.root.querySelector('[data-live="funding"]');
    const quote = this.hub.quote(this.settings().lastSymbol);
    if (mark && quote) mark.textContent = formatPx(quote.mark);
    if (funding && quote) funding.textContent = quote.funding === null ? '—' : formatPct((quote.funding ?? 0) * 100, 4);
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-live="upl"]')) {
      const position = this.store.snapshot.book.positions.find((item) => item.id === el.dataset.id);
      const price = position ? this.prices[position.coin] : undefined;
      if (!position || !price) continue;
      const value = unrealizedAccount(position, price, this.fxRate());
      el.textContent = formatMoney(value, this.settings().currency);
      el.className = `num ${signedClass(value)}`;
    }
  }

  private patchAccount(): void {
    const value = accountEquity(this.store.snapshot.book, this.prices, this.fxRate());
    const currency = this.settings().currency;
    for (const el of this.root.querySelectorAll('[data-live="equity"]')) el.textContent = formatMoney(value, currency);
    for (const el of this.root.querySelectorAll('[data-live="cash"]')) el.textContent = `Cash ${formatMoney(this.store.snapshot.book.cash, currency)}`;
  }

  private patchBlotter(): void {
    const host = this.root.querySelector('.blotter');
    if (!host) return;
    const view = this.model();
    host.innerHTML = blotterHtml({ ...view, book: { ...view.book, positions: view.book.positions.filter((position) => position.kind === 'perp') } });
  }

  private onStore(): void {
    if (this.locked || this.gated()) return;
    this.patchAccount();
    if (this.route === 'history' || this.route === 'journal' || this.route === 'settings' || this.route === 'markets') this.renderScreen();
    else {
      this.patchBlotter();
      this.paintChrome();
    }
  }

  private async refreshFx(): Promise<void> {
    try {
      this.fx = await fetchFx(this.settings().currency);
      this.paintChrome();
    } catch {
      if (!this.fx) this.fx = { currency: this.settings().currency, usdToAccount: this.settings().currency === 'USD' ? 1 : 1, asOf: '', source: 'Unavailable' };
    }
  }

  private async refreshMemes(): Promise<void> {
    try {
      const [fresh, trending] = await Promise.all([this.memes.listNew(), this.memes.listTrending()]);
      this.memeNew = fresh;
      this.memeTrend = trending;
      this.memeState = 'ready';
      for (const token of [...fresh, ...trending]) {
        if (token.priceUsd) this.prices[token.address] = token.priceUsd;
      }
      if (this.activeMeme) {
        const updated = [...fresh, ...trending].find((token) => token.address === this.activeMeme?.address);
        if (updated?.priceUsd) {
          this.activeMeme = { ...this.activeMeme, ...updated };
          this.memeTicks.push({ time: Math.floor(Date.now() / 1000), value: updated.priceUsd });
        }
      }
      if (!this.locked && this.route === 'memes' && !this.memeQuery && document.activeElement?.id !== 'meme-search') {
        const list = document.getElementById('meme-list');
        if (list) list.innerHTML = memeListHtml(this.model());
      }
      if (!this.locked && this.route === 'meme' && this.activeMeme?.priceUsd) {
        const px = document.querySelector('.head-px');
        if (px) px.textContent = formatPx(this.activeMeme.priceUsd);
        this.patchRisk();
        if (!this.memeCandles.length) this.chart.setLine(this.memeTicks, (text) => this.readout(text), false);
      }
      this.match(this.prices);
    } catch {
      if (!this.memeNew.length && !this.memeTrend.length) this.memeState = 'error';
      if (this.route === 'memes') {
        const list = document.getElementById('meme-list');
        if (list) list.innerHTML = memeListHtml(this.model());
      }
    }
  }

  private async searchMemes(): Promise<void> {
    const query = this.memeQuery.trim();
    if (!query) {
      this.memeSearch = null;
      const list = document.getElementById('meme-list');
      if (list) list.innerHTML = memeListHtml(this.model());
      return;
    }
    try {
      this.memeSearch = await this.memes.search(query);
      this.memeState = 'ready';
      const list = document.getElementById('meme-list');
      if (list) list.innerHTML = memeListHtml(this.model());
    } catch {
      this.memeState = 'error';
    }
  }

  private async openMeme(address: string): Promise<void> {
    const known = [...this.memeNew, ...this.memeTrend, ...(this.memeSearch ?? [])].find((token) => token.address === address);
    this.activeMeme = known ?? {
      id: `solana:${address}`,
      chain: 'solana',
      address,
      name: address.slice(0, 4),
      symbol: 'TOKEN',
      capBasis: 'fdv',
      source: 'geckoterminal',
      highRisk: true,
    };
    this.memeAddress = address;
    this.route = 'meme';
    this.memeCandles = [];
    this.memeTicks = [];
    this.memeChartLabel = 'Loading candles…';
    this.orderError = '';
    this.renderScreen();
    if (!hasPremium()) return;
    const loaded = await this.memes.candles(this.activeMeme);
    if (loaded.candles.length) {
      this.memeCandles = loaded.candles;
      this.memeChartLabel = '5-minute candles · GeckoTerminal';
      const last = loaded.candles[loaded.candles.length - 1];
      if (last) this.activeMeme = { ...this.activeMeme, priceUsd: last.close };
    } else {
      this.memeChartLabel = 'Candle history is not available yet. This line uses prices polled while the token is open.';
      if (this.activeMeme.priceUsd) this.memeTicks = [{ time: Math.floor(Date.now() / 1000), value: this.activeMeme.priceUsd }];
    }
    if (this.route === 'meme') {
      this.lastFit = '';
      this.renderScreen();
    }
  }

  private openNote(title: string, text: string, anchor: HTMLElement, glossary = false): void {
    const pop = document.getElementById('popover');
    if (!pop) return;
    pop.replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    pop.append(heading, body);
    if (glossary) {
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'text-btn';
      link.dataset.action = 'nav';
      link.dataset.route = 'learn';
      link.style.color = '#d7ffe4';
      link.textContent = 'Open glossary';
      pop.append(link);
    }
    pop.classList.remove('hidden');
    const rect = anchor.getBoundingClientRect();
    const width = 320;
    const left = Math.min(window.innerWidth - width - 12, Math.max(12, rect.left));
    const top = rect.bottom + 8 + 160 > window.innerHeight ? Math.max(12, rect.top - 150) : rect.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    const close = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('#popover') && !(event.target as HTMLElement).closest('[data-action="term"]')) {
        pop.classList.add('hidden');
        document.removeEventListener('click', close, true);
      }
    };
    window.setTimeout(() => document.addEventListener('click', close, true), 0);
  }

  private openTerm(id: string, anchor: HTMLElement): void {
    const term = findTerm(id);
    if (!term) return;
    const text = !hasPremium() && term.beginner ? term.beginner : term.short;
    this.openNote(term.term, text, anchor, true);
  }

  private onKey(event: KeyboardEvent): void {
    this.bump();
    if (event.key === 'Escape') {
      document.getElementById('popover')?.classList.add('hidden');
      document.getElementById('more-menu')?.classList.add('hidden');
      if (this.pendingClose) this.dismissClose();
      if (this.sheet) {
        this.sheet = null;
        this.paintSheet();
      }
    }
    if (!this.locked) return;
    if (/^\d$/.test(event.key)) this.pushDigit(event.key);
    else if (event.key === 'Backspace') this.pass = this.pass.slice(0, -1);
    else if (event.key === 'Enter') void this.submitPass();
    else return;
    this.render();
  }

  private saveSettings(): void {
    const num = (id: string, fallback: number) => {
      const value = Number((document.getElementById(id) as HTMLInputElement | null)?.value);
      return Number.isFinite(value) ? value : fallback;
    };
    const settings = this.settings();
    const currency = ((document.getElementById('set-currency') as HTMLSelectElement | null)?.value ?? settings.currency) as typeof settings.currency;
    this.store.patchSettings({
      startingBalance: Math.max(0, num('set-balance', settings.startingBalance)),
      currency,
      takerFee: num('set-taker', settings.takerFee * 100) / 100,
      makerFee: num('set-maker', settings.makerFee * 100) / 100,
      memeFee: num('set-meme-fee', settings.memeFee * 100) / 100,
      memeSlippage: num('set-slip', settings.memeSlippage * 100) / 100,
      riskWarnPct: num('set-warn', settings.riskWarnPct * 100) / 100,
      inactivityMs: Number((document.getElementById('set-idle') as HTMLSelectElement | null)?.value ?? settings.inactivityMs),
      lockOnResume: (document.getElementById('set-resume') as HTMLInputElement | null)?.checked ?? settings.lockOnResume,
    });
    void this.refreshFx();
    this.toast('Preferences saved');
  }

  private async changePasscode(): Promise<void> {
    const current = (document.getElementById('set-current') as HTMLInputElement | null)?.value ?? '';
    const next = (document.getElementById('set-next') as HTMLInputElement | null)?.value ?? '';
    const record = this.settings().passcode;
    if (!record || !(await verifyPasscode(current, record))) {
      this.toast('Current passcode does not match');
      return;
    }
    if (!isValidPasscode(next)) {
      this.toast('New passcode must be 4 to 6 digits');
      return;
    }
    this.store.patchSettings({ passcode: await hashPasscode(next), lockEnabled: true });
    this.toast('Passcode changed');
    this.renderScreen();
  }

  private async disablePasscode(): Promise<void> {
    const current = (document.getElementById('set-current') as HTMLInputElement | null)?.value ?? '';
    const record = this.settings().passcode;
    if (!record || !(await verifyPasscode(current, record))) {
      this.toast('Current passcode does not match');
      return;
    }
    this.store.patchSettings({ passcode: null, lockEnabled: false });
    this.toast('Lock disabled');
    this.renderScreen();
  }

  private exportCsv(): void {
    const csv = historyCsv(this.store.snapshot.book, this.store.snapshot.journal, this.settings().currency);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'chartroom-history.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  private toast(message: string): void {
    const host = document.getElementById('toasts');
    if (!host) return;
    const item = document.createElement('div');
    item.className = 'toast';
    item.textContent = message;
    host.appendChild(item);
    window.setTimeout(() => item.remove(), 3200);
  }
}
