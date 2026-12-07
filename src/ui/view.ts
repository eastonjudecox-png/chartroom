import { config, PREMIUM_CHECKOUT_URL, type ExperienceMode, type IntervalId } from '../config';
import { hasPremium } from '../premium/entitlement';
import type { FeedStatus, Quote } from '../data/types';
import type { MemeToken } from '../data/memes/types';
import { assessRisk, type RiskView } from '../engine/risk';
import type { Book, JournalEntry, Position, Side } from '../engine/types';
import { equity, unrealizedAccount } from '../engine/matching';
import type { PatternHit } from '../engine/patterns';
import { planExits } from '../engine/exits';
import { lessons } from '../content/learn';
import { terms } from '../glossary/terms';
import type { Settings } from '../storage/schema';
import {
  esc,
  formatAge,
  formatCompactUsd,
  formatMoney,
  formatPct,
  formatPx,
  formatSize,
  formatWhen,
  initials,
  shortAddress,
  signedClass,
  sparkline,
} from './format';
import { icons, markSvg } from './icons';

export type Route = 'markets' | 'chart' | 'trade' | 'memes' | 'meme' | 'history' | 'journal' | 'learn' | 'settings' | 'premium';

export interface TicketDraft {
  side: Side;
  orderType: 'market' | 'limit';
  leverage: number;
  sizing: 'margin' | 'notional' | 'quantity';
  amount: string;
  limit: string;
  stop: string;
  take: string;
  stops?: { price: string; pct: string }[];
  takes?: { price: string; pct: string }[];
}

export interface ViewModel {
  route: Route;
  mode: ExperienceMode;
  settings: Settings;
  book: Book;
  journal: JournalEntry[];
  quotes: Quote[];
  prices: Record<string, number>;
  fx: number;
  fxLabel: string;
  status: FeedStatus;
  symbol: string;
  interval: IntervalId;
  marketQuery: string;
  marketFilter: 'all' | 'favorites' | 'crypto' | 'index';
  memes: MemeToken[];
  memeState: 'loading' | 'ready' | 'error';
  memeNote: string;
  memeTab: 'new' | 'trending';
  memeQuery: string;
  meme: MemeToken | null;
  memeChartLabel: string;
  historyTab: 'fills' | 'closed';
  learnQuery: string;
  ticket: TicketDraft;
  memeAmount: string;
  memeStop: string;
  memeTake: string;
  orderError: string;
  patterns: PatternHit[];
  authOn?: boolean;
  signedInLabel?: string;
  signedInUid?: string;
  equityValue: number;
}

export function accountEquity(book: Book, prices: Record<string, number>, fx: number): number {
  return equity(book, prices, fx);
}

const titles: Record<Route, [string, string]> = {
  markets: ['Markets', 'Perps and index-style prices'],
  chart: ['Chart', 'Candles, volume, and pattern labels'],
  trade: ['Trade', 'Paper orders with a live risk check'],
  memes: ['Memes', 'New and trending Solana tokens'],
  meme: ['Token', 'Simulated spot only'],
  history: ['History', 'Fills and closed paper trades'],
  journal: ['Journal', 'Notes attached to your trades'],
  learn: ['Learn', 'Short explainers and a glossary'],
  settings: ['Settings', 'Account, fees, and the lock'],
  premium: ['Premium', 'Advanced charts and meme details'],
};

export function pageTitle(route: Route, meme?: MemeToken | null): [string, string] {
  if (route === 'meme' && meme) return [meme.symbol, meme.name];
  return titles[route];
}

function term(id: string, label: string): string {
  return `<button type="button" class="term" data-action="term" data-term="${id}">${esc(label)}<span class="term-i">i</span></button>`;
}

function chg(value: number | null | undefined): string {
  return `<span class="chg ${signedClass(value)}">${formatPct(value)}</span>`;
}

export function lockHtml(opts: {
  setup: boolean;
  stage: 'enter' | 'confirm';
  length: number;
  error: string;
  shake: boolean;
}): string {
  const title = opts.setup ? (opts.stage === 'confirm' ? 'Confirm passcode' : 'Set a passcode') : 'Chartroom is locked';
  const copy = opts.setup
    ? 'Choose 4 to 6 digits. This is a convenience lock on this device, not strong security.'
    : 'Enter your passcode to open the paper desk.';
  const dots = Array.from({ length: Math.max(4, opts.length) }, (_, i) => `<i class="${i < opts.length ? 'on' : ''}"></i>`).join('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];
  return `<section class="lock ${opts.shake ? 'shake' : ''}" data-screen="${opts.setup ? 'setup' : 'lock'}">
    <div class="lock-card">
      ${markSvg('#141B2D', '#141B2D', '#16A34A', 72)}
      <h1>${title}</h1>
      <p class="help">${copy}</p>
      <div class="dots" aria-hidden="true">${dots}</div>
      <p class="order-error" ${opts.error ? '' : 'hidden'}>${esc(opts.error)}</p>
      ${opts.length >= 4 ? `<button class="btn btn-primary" type="button" data-action="pass-go" style="min-width:180px">${opts.setup && opts.stage === 'enter' ? 'Continue' : opts.setup ? 'Save passcode' : 'Unlock'}</button>` : ''}
    </div>
    <div class="keypad" role="group" aria-label="Passcode keypad">
      ${keys
        .map((key) => {
          if (key === 'clear') return `<button type="button" class="key ghost" data-action="pass-clear">Clear</button>`;
          if (key === 'del') return `<button type="button" class="key ghost" data-action="pass-del" aria-label="Delete">Delete</button>`;
          return `<button type="button" class="key" data-action="pass-digit" data-digit="${key}">${key}</button>`;
        })
        .join('')}
    </div>
    <p class="lock-note">${esc(config.disclaimer)} ${esc(config.passcodeNote)}</p>
  </section>`;
}

export function authLoadingHtml(): string {
  return `<section class="lock" data-screen="auth-loading">
    <div class="lock-card">
      ${markSvg('#141B2D', '#141B2D', '#16A34A', 72)}
      <h1>Chartroom</h1>
      <p class="help">Checking your session…</p>
    </div>
  </section>`;
}

export function loginHtml(error = ''): string {
  return `<section class="lock" data-screen="login">
    <div class="lock-card">
      ${markSvg('#141B2D', '#141B2D', '#16A34A', 72)}
      <h1>Sign in</h1>
      <p class="help">Sign in to open the paper desk. Google is the primary sign-in. Your session stays in this browser until you sign out or clear site data.</p>
      <div class="login-actions">
        <button type="button" class="btn btn-primary" data-action="sign-in-google">Continue with Google</button>
        <button type="button" class="btn" data-action="sign-in-github">Continue with GitHub</button>
      </div>
      <p class="order-error" ${error ? '' : 'hidden'}>${esc(error)}</p>
    </div>
    <p class="lock-note">${esc(config.disclaimer)} Paper only. Signing in does not connect a wallet or place a real order.</p>
  </section>`;
}

export function shellHtml(): string {
  const nav: [Route, string, string][] = [
    ['markets', 'Markets', icons.markets],
    ['chart', 'Chart', icons.chart],
    ['trade', 'Trade', icons.trade],
    ['memes', 'Memes', icons.memes],
    ['history', 'History', icons.history],
    ['journal', 'Journal', icons.journal],
    ['learn', 'Learn', icons.learn],
    ['settings', 'Settings', icons.settings],
  ];
  return `<div class="shell">
    <aside class="sidebar">
      <div class="brand">${markSvg('#F4F2EC', '#F4F2EC', '#16A34A', 36)}<div><div class="brand-name">Chartroom</div><div class="brand-sub">Paper desk</div></div></div>
      <nav class="sidenav">${nav.map(([id, label, icon]) => `<button type="button" class="navbtn" data-action="nav" data-route="${id}">${icon}<span>${label}</span></button>`).join('')}</nav>
      <div class="side-account">
        <div class="kicker">Paper account</div>
        <div class="side-equity num" data-live="equity">—</div>
        <div class="side-cash num" data-live="cash">Cash —</div>
        <button type="button" class="text-btn" data-action="lock">${icons.lock} Lock</button>
      </div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div><h1 id="page-title">Markets</h1><p class="top-sub" id="page-sub"></p></div>
        <div class="top-actions">
          <button type="button" class="premium-btn" data-action="nav" data-route="premium">Pay for Premium</button>
          <div class="fx-pill num" data-live="fx">FX…</div>
          <div class="status-pill connecting" data-live="status"><i class="status-dot"></i><span>Connecting</span></div>
          <button type="button" class="icon-btn" data-action="lock" aria-label="Lock">${icons.lock}</button>
        </div>
      </header>
      <div class="banner">${esc(config.disclaimer)}</div>
      <main class="screen" id="screen"></main>
    </div>
    <nav class="tabbar" aria-label="Primary">
      ${[
        ['markets', 'Markets', icons.markets],
        ['chart', 'Chart', icons.chart],
        ['trade', 'Trade', icons.trade],
        ['memes', 'Memes', icons.memes],
      ]
        .map(([id, label, icon]) => `<button type="button" class="tab" data-action="nav" data-route="${id}">${icon}<span>${label}</span></button>`)
        .join('')}
      <button type="button" class="tab" data-action="more">${icons.more}<span>More</span></button>
    </nav>
    <div id="more-menu" class="more-menu hidden">
      ${[
        ['history', 'History', icons.history],
        ['journal', 'Journal', icons.journal],
        ['learn', 'Learn', icons.learn],
        ['settings', 'Settings', icons.settings],
      ]
        .map(([id, label, icon]) => `<button type="button" data-action="nav" data-route="${id}">${icon}${label}</button>`)
        .join('')}
    </div>
    <div id="sheet-root"></div>
    <div id="popover" class="popover hidden"></div>
    <div id="toasts" class="toasts"></div>
    <div id="modal-root"></div>
  </div>`;
}

function quoteRow(q: Quote, favorite: boolean): string {
  const up = (q.changePct ?? 0) >= 0;
  return `<div class="quote" data-action="select-symbol" data-coin="${esc(q.coin)}" role="button" tabindex="0">
    <button type="button" class="icon-btn ${favorite ? 'on' : ''}" data-action="favorite" data-coin="${esc(q.coin)}" aria-label="Favorite ${esc(q.symbol)}">${icons.star(favorite)}</button>
    <div>
      <div class="quote-name">${esc(q.symbol)}</div>
      <div class="quote-meta">${esc(q.name)} <span class="badge">${q.kind === 'index' ? 'Index-style' : 'Perp'}</span>${q.volumeUsd ? ` <span class="only-wide">· Vol ${formatCompactUsd(q.volumeUsd)}</span>` : ''}</div>
    </div>
    <div class="quote-px num" data-live="px" data-coin="${esc(q.coin)}">${formatPx(q.price)}</div>
    <div data-live="chg" data-coin="${esc(q.coin)}">${chg(q.changePct)}</div>
    <div data-live="spark" data-coin="${esc(q.coin)}">${sparkline(q.spark, up)}</div>
  </div>`;
}

function filteredQuotes(view: ViewModel): Quote[] {
  const query = view.marketQuery.trim().toLowerCase();
  return view.quotes.filter((quote) => {
    if (view.marketFilter === 'favorites' && !view.settings.favorites.includes(quote.coin)) return false;
    if (view.marketFilter === 'crypto' && quote.kind !== 'crypto') return false;
    if (view.marketFilter === 'index' && quote.kind !== 'index') return false;
    if (!query) return true;
    return `${quote.symbol} ${quote.name} ${quote.coin}`.toLowerCase().includes(query);
  });
}

export function marketsHtml(view: ViewModel): string {
  const rows = filteredQuotes(view);
  const filters = [
    ['all', 'All'],
    ['favorites', 'Favorites'],
    ['crypto', 'Crypto'],
    ['index', 'Index-style'],
  ] as const;
  const body = !view.quotes.length
    ? Array.from({ length: 5 }, () => `<div class="skel-row"><div class="skel" style="height:36px"></div><div><div class="skel"></div><div class="skel" style="margin-top:8px;width:40%"></div></div><div class="skel"></div></div>`).join('')
    : rows.length
      ? rows.map((quote) => quoteRow(quote, view.settings.favorites.includes(quote.coin))).join('')
      : `<div class="empty"><h3>No markets match</h3><p>Try another name, or clear the filter.</p></div>`;
  const offline = view.status.state === 'offline' && !view.quotes.some((quote) => quote.price);
  return `<section class="card" data-screen="markets">
    <div class="toolbar">
      <label class="search">${icons.search}<input id="market-search" value="${esc(view.marketQuery)}" placeholder="Search BTC, ETH, US 500" aria-label="Search markets" /></label>
      <div class="chips">${filters.map(([id, label]) => `<button type="button" class="chip ${view.marketFilter === id ? 'active' : ''}" data-action="market-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    </div>
    ${offline ? `<div class="error-state"><h3>Market data is unreachable</h3><p>${esc(view.status.detail)}</p></div>` : ''}
    <div class="quote quote-head" aria-hidden="true"><span></span><span>Instrument</span><span>Price</span><span>24h</span><span>Session</span></div>
    <div class="quotes" id="quote-body">${body}</div>
  </section>`;
}

function selectedQuote(view: ViewModel): Quote | undefined {
  return view.quotes.find((quote) => quote.coin === view.symbol) ?? view.quotes[0];
}

function riskForTicket(view: ViewModel): RiskView | null {
  const quote = selectedQuote(view);
  if (!quote?.price) return null;
  const amount = Number(view.ticket.amount);
  const leverage = view.ticket.leverage;
  const ref = view.ticket.orderType === 'limit' && Number(view.ticket.limit) > 0 ? Number(view.ticket.limit) : quote.price;
  const sizing = hasPremium() ? view.ticket.sizing : 'margin';
  let margin = amount;
  if (sizing === 'notional') margin = leverage > 0 ? amount / leverage : 0;
  if (sizing === 'quantity') margin = (amount * ref * view.fx) / leverage;
  const stop = Number(view.ticket.stop);
  return assessRisk({
    kind: 'perp',
    side: view.ticket.side,
    price: ref,
    fx: view.fx,
    leverage,
    marginAccount: Number.isFinite(margin) ? margin : 0,
    stop: Number.isFinite(stop) && stop > 0 ? stop : undefined,
    feeRate: view.ticket.orderType === 'limit' ? view.settings.makerFee : view.settings.takerFee,
    slippage: 0,
    maintenanceRate: view.settings.maintenanceMarginRate,
    balance: view.equityValue,
    warnPct: view.settings.riskWarnPct,
    dangerPct: view.settings.riskDangerPct,
  });
}

export function riskHtml(risk: RiskView | null, view: ViewModel, kind: 'perp' | 'spot'): string {
  if (!risk || !(risk.marginAccount > 0)) {
    return `<div class="risk"><p class="risk-note">Enter a size to see margin, liquidation distance, and how much paper money is at risk.</p></div>`;
  }
  const tone = risk.overDanger ? 'danger' : risk.overWarn || (view.settings.warnNoStop && !risk.stopSet) ? 'warn' : '';
  const money = formatMoney(risk.marginAccount, view.settings.currency);
  const notional = formatMoney(risk.notionalAccount, view.settings.currency);
  const riskMoney = risk.riskAccount === null ? '—' : formatMoney(risk.riskAccount, view.settings.currency);
  const riskPct = risk.riskPct === null ? '—' : formatPct(risk.riskPct * 100);
  if (!hasPremium()) {
    return `<div class="risk ${tone}">
      <div class="kicker">Risk check</div>
      <p class="risk-note">You set aside <strong class="num">${money}</strong>, about <strong class="num">${formatPct(risk.marginPct * 100)}</strong> of the paper account. The position is worth about <strong class="num">${notional}</strong>.</p>
      ${kind === 'perp' ? `<p class="risk-note">${term('liquidation', 'Estimated liquidation')} at <strong class="num">${formatPx(risk.liquidationPrice)}</strong>${risk.liquidationDistancePct !== null ? `, ${formatPct(risk.liquidationDistancePct, 1)} away` : ''}.</p>` : `<p class="risk-note">Spot has no liquidation price. The token can still go to zero.</p>`}
      ${risk.stopSet && risk.stopValid ? `<p class="risk-note">If the ${term('stop-loss', 'safety exit')} hits, the paper loss is about <strong class="num">${riskMoney}</strong> including ${term('fees', 'fees')} (${riskPct} of the account).</p>` : `<p class="risk-note">No safety exit is set. ${kind === 'perp' ? 'A large move can liquidate the position.' : 'Meme coins often go to zero.'}</p>`}
    </div>`;
  }
  return `<div class="risk ${tone}">
    <div class="kicker">Risk</div>
    <div class="risk-row"><span>${term('margin', 'Margin')}</span><strong class="num">${money} · ${formatPct(risk.marginPct * 100)}</strong></div>
    <div class="risk-row"><span>${term('notional', 'Notional')}</span><strong class="num">${notional}</strong></div>
    <div class="risk-row"><span>Size</span><strong class="num">${formatSize(risk.size, 6)}</strong></div>
    ${kind === 'perp' ? `<div class="risk-row"><span>${term('liquidation', 'Est. liquidation')}</span><strong class="num">${formatPx(risk.liquidationPrice)} · ${risk.liquidationDistancePct === null ? '—' : formatPct(risk.liquidationDistancePct, 1)}</strong></div>` : `<div class="risk-row"><span>${term('liquidation', 'Liquidation')}</span><strong>None · spot</strong></div>`}
    <div class="risk-row"><span>If stop hits</span><strong class="num ${risk.riskAccount !== null && risk.riskAccount > 0 ? 'down' : ''}">${riskMoney} · ${riskPct}</strong></div>
    <div class="risk-row"><span>${term('fees', 'Fees, est.')}</span><strong class="num">${formatMoney(risk.openFeeAccount + risk.closeFeeAccount, view.settings.currency)}</strong></div>
    ${!risk.stopSet && view.settings.warnNoStop ? `<p class="risk-note">No stop is set. Loss is not capped by an exit you chose.</p>` : ''}
    ${risk.stopSet && !risk.stopValid ? `<p class="risk-note">The stop is on the wrong side of price, so it is not counted.</p>` : ''}
    ${risk.overWarn ? `<p class="risk-note">Paper risk is above ${formatPct(view.settings.riskWarnPct * 100, 1)} of the account.</p>` : ''}
  </div>`;
}

function exitRows(view: ViewModel, kind: 'stop' | 'take'): { price: string; pct: string }[] {
  const rows = kind === 'stop' ? view.ticket.stops : view.ticket.takes;
  if (rows?.length) return rows;
  const single = kind === 'stop' ? view.ticket.stop : view.ticket.take;
  return [{ price: single, pct: kind === 'stop' ? '100' : '' }];
}

function exitEditor(view: ViewModel, kind: 'stop' | 'take', label: string): string {
  const rows = exitRows(view, kind);
  const quote = selectedQuote(view);
  const ref = view.ticket.orderType === 'limit' && Number(view.ticket.limit) > 0 ? Number(view.ticket.limit) : quote?.price ?? 0;
  const planned = ref > 0 ? planExits(view.ticket.side, ref, kind === 'stop' ? rows : [], kind === 'take' ? rows : []) : null;
  const remainder = planned?.ok ? (kind === 'stop' ? planned.plan.stopRemainder : planned.plan.takeRemainder) : null;
  const name = kind === 'stop' ? 'stop-loss' : 'take-profit';
  return `<div class="exit-block">
    <div class="exit-head"><span class="label-row">${term(name, label)}</span><button type="button" class="text-btn" data-action="add-exit" data-kind="${kind}">Add</button></div>
    ${rows
      .map(
        (row, index) => `<div class="exit-row" data-exit="${kind}">
      <input data-exit-price inputmode="decimal" value="${esc(row.price)}" aria-label="${label} ${index + 1} price" placeholder="Price" />
      <input data-exit-pct inputmode="decimal" value="${esc(row.pct)}" aria-label="${label} ${index + 1} percent" placeholder="%" />
      ${rows.length > 1 ? `<button type="button" class="text-btn" data-action="remove-exit" data-kind="${kind}" data-index="${index}" aria-label="Remove ${label} ${index + 1}">×</button>` : '<span></span>'}
    </div>`,
      )
      .join('')}
    <p class="help" data-exit-hint="${kind}">${remainder === null ? '' : `Remainder ${Math.round(remainder * 100)}% stays open.`}</p>
  </div>`;
}

function exitLabels(position: Position): string {
  const stops = position.stops?.length ? position.stops : position.stopLoss ? [{ price: position.stopLoss, fraction: 1 }] : [];
  const takes = position.takes?.length ? position.takes : position.takeProfit ? [{ price: position.takeProfit, fraction: 1 }] : [];
  return [
    ...stops.map((level, index) => `<span>SL${index + 1} <strong class="num">${formatPx(level.price)}</strong> ${Math.round(level.fraction * 100)}%</span>`),
    ...takes.map((level, index) => `<span>TP${index + 1} <strong class="num">${formatPx(level.price)}</strong> ${Math.round(level.fraction * 100)}%</span>`),
  ].join('');
}

function ticketHtml(view: ViewModel): string {
  const quote = selectedQuote(view);
  const beginner = !hasPremium();
  const maxLev = Math.min(view.settings.maxLeverage, quote?.maxLeverage ?? view.settings.maxLeverage);
  const steps = config.leverageSteps.filter((step) => step <= maxLev);
  const risk = riskForTicket(view);
  const unit = beginner || view.ticket.sizing === 'margin' ? view.settings.currency : view.ticket.sizing === 'notional' ? view.settings.currency : quote?.symbol ?? '';
  return `<aside class="card ticket">
    <div class="symbol-row">${view.quotes
      .map(
        (item) =>
          `<button type="button" class="chip ${item.coin === view.symbol ? 'active' : ''}" data-action="select-symbol" data-coin="${esc(item.coin)}">${esc(item.symbol)}</button>`,
      )
      .join('')}</div>
    <div class="row-between">
      <div>
        <div class="kicker">${esc(quote?.name ?? 'Market')}</div>
        <div class="head-px num" data-live="head-px">${formatPx(quote?.price)}</div>
      </div>
      <div data-live="head-chg">${chg(quote?.changePct ?? null)}</div>
    </div>
    ${
      hasPremium()
        ? `<div class="mini-stats"><span>${term('mark-price', 'Mark')} <strong class="num" data-live="mark">${formatPx(quote?.mark)}</strong></span><span>${term('funding', 'Funding')} <strong class="num" data-live="funding">${quote?.funding === null || quote?.funding === undefined ? '—' : formatPct(quote.funding * 100, 4)}</strong></span><span class="help">Not charged</span></div>`
        : `<p class="help">Fills use the current price. ${term('spread', 'Spread')} is not published on this feed.</p>`
    }
    <div class="seg" role="group" aria-label="Side">
      <button type="button" class="side-long ${view.ticket.side === 'long' ? 'active' : ''}" data-action="side" data-side="long">${beginner ? 'Long · price rises' : 'Long'}</button>
      <button type="button" class="side-short ${view.ticket.side === 'short' ? 'active' : ''}" data-action="side" data-side="short">${beginner ? 'Short · price falls' : 'Short'}</button>
    </div>
    <div class="seg">
      <button type="button" class="${view.ticket.orderType === 'market' ? 'active' : ''}" data-action="ordertype" data-type="market">Market</button>
      <button type="button" class="${view.ticket.orderType === 'limit' ? 'active' : ''}" data-action="ordertype" data-type="limit">Limit</button>
    </div>
    ${
      beginner
        ? ''
        : `<div class="seg">${['margin', 'notional', 'quantity'].map((mode) => `<button type="button" class="${view.ticket.sizing === mode ? 'active' : ''}" data-action="sizing" data-sizing="${mode}">${mode}</button>`).join('')}</div>`
    }
    <label class="field"><span class="label-row">${beginner ? term('margin', 'Cash to use') : term('margin', view.ticket.sizing === 'quantity' ? 'Quantity' : view.ticket.sizing === 'notional' ? 'Notional' : 'Margin')}</span>
      <span class="field-box"><input id="ticket-amount" inputmode="decimal" value="${esc(view.ticket.amount)}" aria-label="Order size" /><span class="unit">${esc(unit)}</span></span>
      ${beginner ? `<span class="help">This paper cash is set aside. The ${term('leverage', 'multiplier')} makes the position larger than that cash.</span>` : ''}
    </label>
    <div class="field"><span class="label-row">${beginner ? term('leverage', 'Multiplier') : term('leverage', 'Leverage')}</span>
      <div class="lev-grid">${steps
        .map((step) => `<button type="button" class="chip ${view.ticket.leverage === step ? 'active' : ''}" data-action="leverage" data-lev="${step}">${step}×</button>`)
        .join('')}</div>
    </div>
    ${view.ticket.orderType === 'limit' ? `<label class="field"><span class="label-row">Limit price</span><span class="field-box"><input id="ticket-limit" inputmode="decimal" value="${esc(view.ticket.limit)}" aria-label="Limit price" /><span class="unit">USD</span></span></label>` : ''}
    ${exitEditor(view, 'take', beginner ? 'Target' : 'Take-profit')}
    ${exitEditor(view, 'stop', beginner ? 'Safety exit' : 'Stop-loss')}
    <div id="risk-panel">${riskHtml(risk, view, 'perp')}</div>
    <button type="button" class="btn btn-primary btn-block" data-action="submit-order">${view.ticket.side === 'long' ? 'Open long' : 'Open short'}</button>
    <p class="help num">Buying power ${formatMoney(view.book.cash, view.settings.currency)} · ${view.ticket.orderType === 'limit' ? 'Maker' : 'Taker'} ${formatPct((view.ticket.orderType === 'limit' ? view.settings.makerFee : view.settings.takerFee) * 100, 3)}</p>
    <p class="order-error" id="order-error">${esc(view.orderError)}</p>
  </aside>`;
}

export function blotterHtml(view: ViewModel): string {
  const positions = view.book.positions.filter((position) => position.kind === 'perp' || view.route === 'history');
  const orders = view.book.orders;
  const posBody = positions.length
    ? positions.map((position) => positionRow(position, view)).join('')
    : `<div class="empty"><h3>No open positions</h3><p>A simulated fill will show up here with live P&amp;L.</p></div>`;
  const orderBody = orders.length
    ? orders
        .map(
          (order) => `<div class="pos"><div class="pos-top"><div><strong>${esc(order.symbol)}</strong> ${order.side} limit <span class="num">${formatPx(order.limitPrice)}</span></div><button type="button" class="btn" data-action="cancel-order" data-id="${esc(order.id)}">Cancel</button></div><div class="mini-stats"><span>Size <strong class="num">${formatSize(order.size)}</strong></span><span>Reserved <strong class="num">${formatMoney(order.reservedAccount, view.settings.currency)}</strong></span></div></div>`,
        )
        .join('')
    : `<div class="empty"><h3>No working orders</h3><p>Limit orders wait here until price crosses them.</p></div>`;
  return `<div class="card-head"><h2 style="font-size:16px">Positions &amp; orders</h2></div>
    <div id="positions">${posBody}</div>
    <div id="orders">${orderBody}</div>`;
}

function positionRow(position: Position, view: ViewModel): string {
  const price = view.prices[position.coin];
  const upl = price ? unrealizedAccount(position, price, view.fx) : 0;
  return `<div class="pos">
    <div class="pos-top">
      <div><strong>${esc(position.symbol)}</strong> <span class="badge">${position.kind === 'spot' ? 'Spot' : `${position.leverage}×`}</span> <span class="badge">${position.side}</span> ${position.kind === 'spot' ? '<span class="badge-risk">High risk</span>' : ''}</div>
      <strong class="num ${signedClass(upl)}" data-live="upl" data-id="${esc(position.id)}">${formatMoney(upl, view.settings.currency)}</strong>
    </div>
    <div class="mini-stats">
      <span>Size <strong class="num">${formatSize(position.size, position.kind === 'spot' ? 4 : 5)}</strong></span>
      <span>Entry <strong class="num">${formatPx(position.entryPrice)}</strong></span>
      <span>Last <strong class="num" data-live="px" data-coin="${esc(position.coin)}">${formatPx(price)}</strong></span>
      ${exitLabels(position)}
    </div>
    <div class="pos-actions">
      <button type="button" class="btn" data-action="close-pos" data-id="${esc(position.id)}">Close</button>
      <input inputmode="decimal" value="50" data-partial="${esc(position.id)}" aria-label="Percent to close" />
      <button type="button" class="btn" data-action="close-part" data-id="${esc(position.id)}">Close %</button>
      <button type="button" class="text-btn" data-action="journal-open" data-id="${esc(position.id)}" data-phase="open">Note</button>
    </div>
  </div>`;
}

export function workspaceHtml(view: ViewModel): string {
  const quote = selectedQuote(view);
  const focus = view.route === 'trade' ? 'trade-focus' : '';
  const routeClass = view.route === 'trade' ? 'route-trade' : 'route-chart';
  return `<section class="desk ${focus} ${routeClass}" data-screen="${view.route}">
    <div class="card watch"><div class="card-head"><h2 style="font-size:15px">Watch</h2></div><div class="quotes" id="watch-list">${view.quotes.map((item) => quoteRow(item, view.settings.favorites.includes(item.coin))).join('') || '<div class="empty"><p>Waiting for prices.</p></div>'}</div></div>
    <div class="card chart-card">
      <div class="chart-head">
        <div><div class="kicker">${esc(quote?.symbol ?? '')} · ${esc(quote?.name ?? '')}</div><div class="head-px num" data-live="head-px">${formatPx(quote?.price)}</div></div>
        <div data-live="head-chg">${chg(quote?.changePct ?? null)}</div>
      </div>
      <div class="chart-tools">
        <div class="intervals">${config.intervals.map((item) => `<button type="button" class="${view.interval === item.id ? 'active' : ''}" data-action="interval" data-interval="${item.id}">${item.label}</button>`).join('')}</div>
        ${
          hasPremium()
            ? `<button type="button" class="chip ${view.settings.patternOverlay ? 'active' : ''}" data-action="pattern-toggle">Patterns</button>`
            : `<button type="button" class="chip" data-action="nav" data-route="premium">Patterns</button>`
        }
        ${term('candlestick', 'Candles')}
        <button type="button" class="btn btn-primary only-mobile-trade" data-action="nav" data-route="trade">Trade ${esc(quote?.symbol ?? '')}</button>
      </div>
      <div id="chart-host" class="chart-host"></div>
      ${
        view.route === 'trade'
          ? `<div class="chart-resize">
        <button type="button" data-action="chart-smaller" aria-label="Shorter chart">−</button>
        <button type="button" class="chart-grip" data-action="chart-drag" aria-label="Drag to resize the chart">Drag</button>
        <button type="button" data-action="chart-larger" aria-label="Taller chart">+</button>
        <button type="button" data-action="chart-reset">Reset</button>
      </div>`
          : ''
      }
      <div class="readout" id="readout"></div>
      ${
        hasPremium() && view.settings.patternOverlay
          ? `<div class="pattern-list">${
              view.patterns.length
                ? view.patterns
                    .slice(-6)
                    .reverse()
                    .map(
                      (hit) =>
                        `<button type="button" class="pattern-chip" data-action="pattern-info" data-name="${esc(hit.name)}" data-text="${esc(hit.explanation)}"><strong>${esc(hit.name)}</strong><span>${hit.bias === 'bullish' ? 'Often read as bullish' : hit.bias === 'bearish' ? 'Often read as bearish' : 'Indecision'}</span></button>`,
                    )
                    .join('')
                : '<p class="help" style="padding-bottom:12px">No doji, hammer, star, or engulfing pattern in the loaded candles.</p>'
            }</div>`
          : ''
      }
    </div>
    ${ticketHtml(view)}
    <section class="card blotter">${blotterHtml({ ...view, book: { ...view.book, positions: view.book.positions.filter((position) => position.kind === 'perp') } })}</section>
  </section>`;
}

function tokenRow(token: MemeToken): string {
  const cap = token.capBasis === 'market cap' ? token.marketCapUsd : token.fdvUsd;
  return `<div class="token" data-action="open-meme" data-address="${esc(token.address)}" role="button" tabindex="0">
    ${token.iconUrl ? `<img class="avatar" alt="" src="${esc(token.iconUrl)}" referrerpolicy="no-referrer" data-fallback="${esc(initials(token.symbol))}" />` : `<span class="avatar-fallback">${esc(initials(token.symbol))}</span>`}
    <div>
      <div class="quote-name">${esc(token.name)} <span class="badge-risk">High risk</span></div>
      <div class="token-sub">${esc(token.symbol)} · ${formatAge(token.createdAt)}</div>
      <div class="token-stats token-sub"><span>${token.capBasis === 'market cap' ? 'Mcap' : 'FDV'} ${formatCompactUsd(cap)}</span><span>Liq ${formatCompactUsd(token.liquidityUsd)}</span><span>Vol ${formatCompactUsd(token.volume24hUsd)}</span></div>
    </div>
    <div>${chg(token.change24hPct ?? null)}<div class="num token-sub" style="text-align:right;margin-top:4px">${formatPx(token.priceUsd)}</div></div>
  </div>`;
}

export function memesHtml(view: ViewModel): string {
  const list =
    view.memeState === 'loading'
      ? Array.from({ length: 6 }, () => `<div class="skel-row"><div class="skel" style="height:42px;border-radius:14px"></div><div><div class="skel"></div><div class="skel" style="margin-top:8px;width:55%"></div></div><div class="skel"></div></div>`).join('')
      : view.memeState === 'error'
        ? `<div class="error-state"><h3>Couldn’t load meme coins</h3><p>Check the connection and try again. No wallet or purchase link is involved.</p><button type="button" class="btn btn-primary" data-action="retry-memes">Try again</button></div>`
        : view.memes.length
          ? view.memes.map(tokenRow).join('')
          : `<div class="empty"><h3>Nothing in this list yet</h3><p>New and trending Solana pools will show here when the feed responds.</p></div>`;
  return `<section class="stack" data-screen="memes">
    <div class="meme-banner"><span class="badge-risk">High risk</span><span>${esc(config.memeDisclaimer)}</span></div>
    <div class="card">
      <div class="toolbar">
        <div class="seg">
          <button type="button" class="${view.memeTab === 'new' ? 'active' : ''}" data-action="meme-tab" data-tab="new">New</button>
          <button type="button" class="${view.memeTab === 'trending' ? 'active' : ''}" data-action="meme-tab" data-tab="trending">Trending</button>
        </div>
        <label class="search">${icons.search}<input id="meme-search" value="${esc(view.memeQuery)}" aria-label="Search meme coins" placeholder="Search ticker or name" /></label>
      </div>
      <div id="meme-list">${list}</div>
    </div>
    <p class="source-note">${esc(view.memeNote)}</p>
  </section>`;
}

export function premiumHtml(): string {
  const monthly = config.premium.monthlyCad.toFixed(2);
  const yearly = String(config.premium.yearlyCad);
  const checkout = PREMIUM_CHECKOUT_URL
    ? `<a class="btn btn-primary btn-block" href="${esc(PREMIUM_CHECKOUT_URL)}" rel="noopener noreferrer">Continue to checkout</a>`
    : `<button type="button" class="btn btn-primary btn-block" disabled>Payments coming soon</button>`;
  return `<section class="stack" data-screen="premium">
    <article class="card card-pad locked-panel">
      <div class="kicker">Chartroom Premium</div>
      <h2 style="font-size:28px;letter-spacing:-0.04em">Pay for Premium</h2>
      <p>Paper trading stays free. No account is required for the beginner desk. Premium adds the tools below. Paying does not unlock them in this browser until a server confirms the subscription.</p>
      <div class="price-row">
        <div class="price-card"><span class="kicker">Monthly</span><strong class="num">C$${monthly}</strong><span class="help">per month</span></div>
        <div class="price-card"><span class="kicker">Yearly</span><strong class="num">C$${yearly}</strong><span class="help">per year</span></div>
      </div>
      <ul class="unlock-list">
        <li><strong>Advanced charts.</strong> Pattern labels on candles, including doji, hammer, engulfing, and morning and evening stars.</li>
        <li><strong>Meme details.</strong> The token chart and the paper spot ticket behind each meme in the feed.</li>
        <li><strong>Pro ticket.</strong> Mark price, funding, notional and quantity sizing, and the full risk breakdown.</li>
      </ul>
      ${checkout}
      <p class="help">Beginner paper trading on the perp markets stays open. This screen is not a purchase and does not turn Pro on.</p>
    </article>
  </section>`;
}

export function memeDetailHtml(view: ViewModel): string {
  const token = view.meme;
  if (!token) return `<section class="empty"><h3>Token unavailable</h3><button class="btn" type="button" data-action="nav" data-route="memes">Back to memes</button></section>`;
  if (!hasPremium()) {
    return `<section class="stack" data-screen="meme">
      <button type="button" class="text-btn" data-action="nav" data-route="memes">${icons.back} Memes</button>
      <article class="card card-pad meme-chart-lock" data-premium-lock="meme-detail">
        <div class="kicker">Premium</div>
        <h2 style="font-size:24px;letter-spacing:-0.03em">${esc(token.symbol)} details are locked</h2>
        <p>${esc(token.name)} stays on the feed. The chart, liquidity detail, and paper spot ticket are part of Premium.</p>
        <button type="button" class="btn btn-primary" data-action="nav" data-route="premium">Pay for Premium</button>
      </article>
    </section>`;
  }
  const position = view.book.positions.find((item) => item.coin === token.address);
  const cap = token.capBasis === 'market cap' ? token.marketCapUsd : token.fdvUsd;
  const spend = Number(view.memeAmount);
  const stop = Number(view.memeStop);
  const risk = assessRisk({
    kind: 'spot',
    side: 'long',
    price: token.priceUsd ?? 0,
    fx: view.fx,
    leverage: 1,
    marginAccount: Number.isFinite(spend) ? spend : 0,
    stop: Number.isFinite(stop) && stop > 0 ? stop : undefined,
    feeRate: view.settings.memeFee,
    slippage: view.settings.memeSlippage,
    maintenanceRate: view.settings.maintenanceMarginRate,
    balance: view.equityValue,
    warnPct: view.settings.riskWarnPct,
    dangerPct: view.settings.riskDangerPct,
  });
  return `<section class="stack" data-screen="meme">
    <div class="meme-banner"><span class="badge-risk">High risk</span><span>${esc(config.memeDisclaimer)}</span></div>
    <div class="row-between">
      <button type="button" class="text-btn" data-action="nav" data-route="memes">${icons.back} Memes</button>
      <button type="button" class="addr" data-action="copy" data-copy="${esc(token.address)}">${esc(shortAddress(token.address))}</button>
    </div>
    <div class="meme-split">
      <div class="card chart-card">
        <div class="chart-head">
          <div style="display:flex;gap:10px;align-items:center">${token.iconUrl ? `<img class="avatar" alt="" src="${esc(token.iconUrl)}" referrerpolicy="no-referrer" data-fallback="${esc(initials(token.symbol))}" />` : `<span class="avatar-fallback">${esc(initials(token.symbol))}</span>`}<div><div class="kicker">${esc(token.symbol)} · ${esc(token.name)}</div><div class="head-px num">${formatPx(token.priceUsd)}</div></div></div>
          ${chg(token.change24hPct ?? null)}
        </div>
        <div class="chart-tools"><span class="help">${esc(view.memeChartLabel)}</span>${term('candlestick', 'Candles')}</div>
        <div id="chart-host" class="chart-host"></div>
        <div class="readout" id="readout"></div>
        <div class="mini-stats" style="padding:0 14px 14px"><span>${token.capBasis === 'market cap' ? 'Market cap' : 'FDV'} <strong class="num">${formatCompactUsd(cap)}</strong></span><span>Liquidity <strong class="num">${formatCompactUsd(token.liquidityUsd)}</strong></span><span>24h volume <strong class="num">${formatCompactUsd(token.volume24hUsd)}</strong></span><span>Age <strong>${formatAge(token.createdAt)}</strong></span></div>
      </div>
      <aside class="card ticket">
        <div class="kicker">Paper spot</div>
        <h2 style="font-size:18px;letter-spacing:-0.03em">Buy or sell ${esc(token.symbol)}</h2>
        <p class="help">No leverage. Fills include ${formatPct(view.settings.memeSlippage * 100, 2)} slippage and a ${formatPct(view.settings.memeFee * 100, 2)} fee. ${term('slippage', 'Slippage')}</p>
        <label class="field"><span class="label-row">Spend</span><span class="field-box"><input id="meme-amount" inputmode="decimal" value="${esc(view.memeAmount)}" aria-label="Spend" /><span class="unit">${esc(view.settings.currency)}</span></span></label>
        <div class="two">
          <label class="field"><span class="label-row">${term('stop-loss', 'Safety exit')}</span><span class="field-box"><input id="meme-stop" inputmode="decimal" value="${esc(view.memeStop)}" /></span></label>
          <label class="field"><span class="label-row">${term('take-profit', 'Target')}</span><span class="field-box"><input id="meme-take" inputmode="decimal" value="${esc(view.memeTake)}" /></span></label>
        </div>
        <div id="risk-panel">${riskHtml(risk, view, 'spot')}</div>
        <button type="button" class="btn btn-primary btn-block" data-action="meme-buy">Buy ${esc(token.symbol)}</button>
        <div class="pos-actions">
          ${[25, 50, 100].map((pct) => `<button type="button" class="btn" data-action="meme-sell" data-pct="${pct}" ${position ? '' : 'disabled'}>Sell ${pct}%</button>`).join('')}
        </div>
        <p class="order-error" id="order-error">${esc(view.orderError)}</p>
        ${
          position
            ? `<div class="pos"><div class="pos-top"><strong>Your paper ${esc(position.symbol)}</strong><strong class="num ${signedClass(unrealizedAccount(position, token.priceUsd ?? position.entryPrice, view.fx))}">${formatMoney(unrealizedAccount(position, token.priceUsd ?? position.entryPrice, view.fx), view.settings.currency)}</strong></div><div class="mini-stats"><span>Size <strong class="num">${formatSize(position.size, 4)}</strong></span><span>Entry <strong class="num">${formatPx(position.entryPrice)}</strong></span></div></div>`
            : `<p class="help">You don’t hold this token in the paper account.</p>`
        }
      </aside>
    </div>
  </section>`;
}

export function historyHtml(view: ViewModel): string {
  const fills = view.book.fills;
  const closed = view.book.closed;
  const body =
    view.historyTab === 'fills'
      ? fills.length
        ? fills
            .map(
              (fill) => `<tr><td>${formatWhen(fill.time)}</td><td>${esc(fill.symbol)}</td><td>${esc(fill.side)} ${esc(fill.type)}</td><td class="num">${formatSize(fill.size, 4)}</td><td class="num">${formatPx(fill.price)}</td><td class="num">${formatMoney(fill.feeAccount, view.settings.currency)}</td></tr>`,
            )
            .join('')
        : ''
      : closed.length
        ? closed
            .map((trade) => {
              const note = view.journal.find((entry) => entry.closedTradeId === trade.id);
              return `<tr><td>${formatWhen(trade.closedAt)}</td><td>${esc(trade.symbol)} ${trade.kind === 'spot' ? '<span class="badge-risk">High risk</span>' : ''}</td><td>${esc(trade.side)} · ${esc(trade.reason)}</td><td class="num">${formatPx(trade.entryPrice)} → ${formatPx(trade.exitPrice)}</td><td class="num ${signedClass(trade.realizedPnlAccount)}">${formatMoney(trade.realizedPnlAccount, view.settings.currency)}</td><td class="num">${formatMoney(trade.feesAccount, view.settings.currency)}</td><td>${note ? esc(note.emotion || note.lesson || 'Noted') : '—'} <button type="button" class="text-btn" data-action="journal-trade" data-id="${esc(trade.id)}">${note ? 'Edit' : 'Add note'}</button></td></tr>`;
            })
            .join('')
        : '';
  const empty = view.historyTab === 'fills' ? !fills.length : !closed.length;
  return `<section class="card data-cards" data-screen="history">
    <div class="toolbar">
      <div class="seg">
        <button type="button" class="${view.historyTab === 'closed' ? 'active' : ''}" data-action="history-tab" data-tab="closed">Closed trades</button>
        <button type="button" class="${view.historyTab === 'fills' ? 'active' : ''}" data-action="history-tab" data-tab="fills">Fills</button>
      </div>
      <button type="button" class="btn" data-action="export-csv">Export CSV</button>
    </div>
    ${empty ? `<div class="empty"><h3>${view.historyTab === 'fills' ? 'No fills yet' : 'No closed trades yet'}</h3><p>Open a paper position from Trade or Memes. Closing it records P&amp;L, fees, and an optional journal note.</p></div>` : `<div class="table-scroll"><table class="data"><thead><tr>${view.historyTab === 'fills' ? '<th>Time</th><th>Market</th><th>Fill</th><th class="num">Size</th><th class="num">Price</th><th class="num">Fee</th>' : '<th>Closed</th><th>Market</th><th>Trade</th><th class="num">Prices</th><th class="num">P&L</th><th class="num">Fees</th><th>Journal</th>'}</tr></thead><tbody>${body}</tbody></table></div>`}
  </section>`;
}

export function journalHtml(view: ViewModel): string {
  if (!view.journal.length) {
    return `<section class="card empty" data-screen="journal"><h3>No journal entries</h3><p>After you open or close a paper trade, Chartroom asks why you took it. You can skip. Notes stay on this device and export with the CSV.</p></section>`;
  }
  return `<section class="stack" data-screen="journal">${view.journal
    .map(
      (entry) => `<article class="card card-pad"><div class="row-between"><div><div class="kicker">${entry.phase === 'open' ? 'Opened' : 'Closed'} · ${formatWhen(entry.updatedAt)}</div><h3>${esc(entry.symbol)} ${esc(entry.side)}</h3></div><button type="button" class="btn" data-action="journal-edit" data-id="${esc(entry.id)}">Edit</button></div><p style="margin-top:8px">${esc(entry.reason || 'No reason written.')}</p><div class="token-stats" style="margin-top:8px"><span class="badge">${esc(entry.emotion || 'Unspecified')}</span><span class="badge">Confidence ${entry.confidence}/5</span></div>${entry.lesson ? `<p class="help" style="margin-top:8px">${esc(entry.lesson)}</p>` : ''}</article>`,
    )
    .join('')}</section>`;
}

export function learnHtml(view: ViewModel): string {
  return `<section class="stack" data-screen="learn">
    <div class="lesson-grid">${lessons
      .map(
        (lesson) =>
          `<article class="card card-pad lesson"><div class="kicker">${lesson.minutes}</div><h3>${esc(lesson.title)}</h3>${lesson.body.map((para) => `<p>${esc(para)}</p>`).join('')}</article>`,
      )
      .join('')}</div>
    <section class="card card-pad">
      <div class="row-between"><h2 style="font-size:18px">Glossary</h2></div>
      <label class="search" style="margin-top:12px">${icons.search}<input id="learn-search" value="${esc(view.learnQuery)}" aria-label="Search glossary" placeholder="Search leverage, funding, candle" /></label>
      <div id="glossary-list">${glossaryListHtml(view)}</div>
    </section>
    <p class="source-note">${esc(config.chartAttribution)}</p>
  </section>`;
}

export function settingsHtml(view: ViewModel): string {
  const s = view.settings;
  const pct = (rate: number) => String(Math.round(rate * 100000) / 1000);
  return `<section class="setting-grid" data-screen="settings">
    <div class="card card-pad stack">
      <div class="kicker">Paper account</div>
      <h2 style="font-size:18px">Balance and currency</h2>
      <label class="field">Starting balance<input id="set-balance" class="bare" style="padding:0 12px" inputmode="decimal" value="${s.startingBalance}" /></label>
      <label class="field">Account currency<select id="set-currency" class="bare">${config.currencies.map((currency) => `<option ${currency === s.currency ? 'selected' : ''} value="${currency}">${currency}</option>`).join('')}</select></label>
      <p class="help">Cash is ${formatMoney(view.book.cash, s.currency)}. Equity updates with open positions. Changing the starting balance applies the next time you reset.</p>
      <p class="help num">${esc(view.fxLabel)}</p>
    </div>
    <div class="card card-pad stack">
      <div class="kicker">Costs</div>
      <h2 style="font-size:18px">Fees and meme slippage</h2>
      <div class="two">
        <label class="field">Taker %<input id="set-taker" class="bare" style="padding:0 12px" value="${pct(s.takerFee)}" /></label>
        <label class="field">Maker %<input id="set-maker" class="bare" style="padding:0 12px" value="${pct(s.makerFee)}" /></label>
        <label class="field">Meme fee %<input id="set-meme-fee" class="bare" style="padding:0 12px" value="${pct(s.memeFee)}" /></label>
        <label class="field">Meme slippage %<input id="set-slip" class="bare" style="padding:0 12px" value="${pct(s.memeSlippage)}" /></label>
      </div>
      <label class="field">Warn when risk exceeds % of balance<input id="set-warn" class="bare" style="padding:0 12px" value="${pct(s.riskWarnPct)}" /></label>
      <label class="field">Lock after<select id="set-idle" class="bare">${config.inactivityChoices.map((choice) => `<option value="${choice.ms}" ${choice.ms === s.inactivityMs ? 'selected' : ''}>${choice.label}</option>`).join('')}</select></label>
      <label class="help"><input id="set-resume" type="checkbox" ${s.lockOnResume ? 'checked' : ''} /> Lock when I return to the app</label>
      <div class="setting-actions"><button type="button" class="btn btn-primary" data-action="save-settings">Save preferences</button></div>
    </div>
    <div class="card card-pad stack">
      <div class="kicker">Convenience lock</div>
      <h2 style="font-size:18px">${s.passcode ? 'Passcode is on' : 'Passcode is off'}</h2>
      <p class="help">${esc(config.passcodeNote)}</p>
      ${s.passcode ? `<label class="field">Current passcode<input id="set-current" class="bare" style="padding:0 12px" inputmode="numeric" /></label>
        <label class="field">New passcode<input id="set-next" class="bare" style="padding:0 12px" inputmode="numeric" /></label>
        <div class="setting-actions"><button type="button" class="btn" data-action="change-passcode">Change passcode</button><button type="button" class="btn" data-action="disable-passcode">Disable lock</button></div>` : `<button type="button" class="btn btn-primary" data-action="enable-passcode">Set a passcode</button>`}
    </div>
    ${
      view.authOn
        ? `<div class="card card-pad stack">
      <div class="kicker">Sign-in</div>
      <h2 style="font-size:18px">${view.signedInLabel ? 'Signed in' : 'Not signed in'}</h2>
      ${view.signedInLabel ? `<p class="help">${esc(view.signedInLabel)}</p>` : ''}
      ${view.signedInUid ? `<p class="help">Firebase uid</p><p class="num" style="word-break:break-all">${esc(view.signedInUid)}</p>` : ''}
      <p class="help">The session is stored in this browser until you sign out or clear site data.</p>
      <button type="button" class="btn" data-action="sign-out">Sign out</button>
    </div>`
        : ''
    }
    <div class="card card-pad stack">
      <div class="kicker">Reset</div>
      <h2 style="font-size:18px">Start the paper account over</h2>
      <p class="help">Clears positions, orders, history, and journal on this device. Preferences and the passcode stay.</p>
      <button type="button" class="btn btn-danger" data-action="ask-reset">Reset paper account</button>
    </div>
  </section>`;
}

export function glossaryListHtml(view: ViewModel): string {
  const query = view.learnQuery.trim().toLowerCase();
  const shown = terms.filter((termItem) => !query || `${termItem.term} ${termItem.body}`.toLowerCase().includes(query));
  if (!shown.length) return '<div class="empty"><h3>No glossary match</h3></div>';
  return shown
    .map(
      (termItem) =>
        `<article class="term-card" id="term-${termItem.id}"><h3>${esc(termItem.term)}</h3><p>${esc(!hasPremium() && termItem.beginner ? termItem.beginner : termItem.body)}</p></article>`,
    )
    .join('');
}

export function screenHtml(view: ViewModel): string {
  switch (view.route) {
    case 'markets':
      return marketsHtml(view);
    case 'chart':
    case 'trade':
      return workspaceHtml(view);
    case 'memes':
      return memesHtml(view);
    case 'meme':
      return memeDetailHtml(view);
    case 'history':
      return historyHtml(view);
    case 'journal':
      return journalHtml(view);
    case 'learn':
      return learnHtml(view);
    case 'settings':
      return settingsHtml(view);
    case 'premium':
      return premiumHtml();
  }
}

export function sheetHtml(opts: {
  title: string;
  detail: string;
  reason: string;
  emotion: string;
  confidence: number;
  lesson: string;
} | null): string {
  if (!opts) return '';
  return `<form class="sheet-dock" id="journal-sheet" data-screen="journal-sheet">
    <div class="row-between"><div><div class="kicker">Trade journal</div><strong>${esc(opts.title)}</strong></div><button type="button" class="icon-btn" data-action="journal-skip" aria-label="Skip">${icons.close}</button></div>
    <p class="help">${esc(opts.detail)} You can skip this. It is not advice.</p>
    <label class="field">Why this trade?<textarea id="j-reason" rows="2" style="width:100%;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);padding:8px 10px">${esc(opts.reason)}</textarea></label>
    <div class="emotion-row">${config.emotions.map((emotion) => `<button type="button" class="chip ${opts.emotion === emotion ? 'active' : ''}" data-action="emotion" data-emotion="${esc(emotion)}">${esc(emotion)}</button>`).join('')}</div>
    <div class="field"><span class="label-row">Confidence</span><div class="conf">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="chip ${opts.confidence === n ? 'active' : ''}" data-action="confidence" data-n="${n}">${n}</button>`).join('')}</div></div>
    <label class="field">Lesson learned<textarea id="j-lesson" rows="2" style="width:100%;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);padding:8px 10px">${esc(opts.lesson)}</textarea></label>
    <div class="setting-actions"><button type="button" class="btn btn-primary" data-action="journal-save">Save note</button><button type="button" class="btn" data-action="journal-skip">Skip</button></div>
  </form>`;
}

export function modalHtml(open: boolean): string {
  if (!open) return '';
  return `<div class="modal-back" data-screen="reset"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title"><h2 id="reset-title">Reset the paper account?</h2><p>This clears positions, working orders, fills, closed trades, and journal notes stored on this device.</p><div class="setting-actions"><button type="button" class="btn btn-danger" data-action="confirm-reset">Reset account</button><button type="button" class="btn" data-action="close-modal">Cancel</button></div></div></div>`;
}

export function quoteListHtml(view: ViewModel): string {
  const rows = filteredQuotes(view);
  if (!rows.length) return `<div class="empty"><h3>No markets match</h3></div>`;
  return rows.map((quote) => quoteRow(quote, view.settings.favorites.includes(quote.coin))).join('');
}

export function memeListHtml(view: ViewModel): string {
  if (view.memeState === 'error') return `<div class="error-state"><h3>Couldn’t load meme coins</h3><button type="button" class="btn btn-primary" data-action="retry-memes">Try again</button></div>`;
  if (!view.memes.length) return `<div class="empty"><h3>Nothing in this list yet</h3></div>`;
  return view.memes.map(tokenRow).join('');
}
