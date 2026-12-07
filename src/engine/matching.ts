import { nearestStop, nearestTake, validateExitLevels, type ExitLevel } from './exits';
import { isLiquidated, limitIsMarketable, limitTriggered, liquidationPrice, pnlUsd, roundDown, stopTriggered, takeProfitTriggered } from './math';
import type { Book, ClosedTrade, EngineEvent, FillRecord, Position, Result, Side, WorkingOrder } from './types';
import { err, ok } from './types';

export interface PerpOrderInput {
  coin: string;
  symbol: string;
  name: string;
  side: Side;
  leverage: number;
  maxLeverage: number;
  szDecimals: number;
  sizing: { mode: 'margin' | 'notional' | 'quantity'; value: number };
  orderType: 'market' | 'limit';
  limitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  stops?: ExitLevel[];
  takes?: ExitLevel[];
}

export interface SpotOrderInput {
  coin: string;
  symbol: string;
  name: string;
  tokenAddress?: string;
  poolAddress?: string;
  iconUrl?: string;
  spendAccount: number;
  stopLoss?: number;
  takeProfit?: number;
}

export interface TradeEnv {
  price: number;
  fx: number;
  takerFee: number;
  makerFee: number;
  memeFee: number;
  slippage: number;
  maintenanceRate: number;
  now: number;
}

export interface StepEnv {
  prices: Record<string, number>;
  prev: Record<string, number | undefined>;
  fx: number;
  takerFee: number;
  makerFee: number;
  memeFee: number;
  slippage: number;
  maintenanceRate: number;
  now: number;
}

export interface TradeSuccess {
  book: Book;
  events: EngineEvent[];
}

export function createBook(cash: number): Book {
  return { cash, positions: [], orders: [], closed: [], fills: [] };
}

export function cloneBook(book: Book): Book {
  return {
    cash: book.cash,
    positions: book.positions.map((p) => ({
      ...p,
      stops: p.stops?.map((level) => ({ ...level })),
      takes: p.takes?.map((level) => ({ ...level })),
    })),
    orders: book.orders.map((o) => ({
      ...o,
      stops: o.stops?.map((level) => ({ ...level })),
      takes: o.takes?.map((level) => ({ ...level })),
    })),
    closed: book.closed.map((t) => ({ ...t })),
    fills: book.fills.map((f) => ({ ...f })),
  };
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function fxOf(env: { fx: number }): number {
  return env.fx > 0 ? env.fx : 1;
}

export function unrealizedAccount(position: Position, price: number, fx: number): number {
  const rate = fx > 0 ? fx : 1;
  if (!(price > 0)) return 0;
  if (position.kind === 'spot') {
    const value = position.size * price * rate;
    return value - position.costAccount;
  }
  return pnlUsd(position.side, position.entryPrice, price, position.size) * rate;
}

export function equity(book: Book, prices: Record<string, number>, fx: number): number {
  const rate = fx > 0 ? fx : 1;
  let total = book.cash;
  for (const position of book.positions) {
    const price = prices[position.coin];
    if (position.kind === 'perp') {
      total += position.marginAccount;
      if (price !== undefined) total += unrealizedAccount(position, price, rate);
    } else if (price !== undefined) {
      total += position.size * price * rate;
    } else {
      total += position.costAccount;
    }
  }
  for (const order of book.orders) total += order.reservedAccount;
  return total;
}

function validateProtection(side: Side, ref: number, stop?: number, take?: number): string | null {
  if (stop !== undefined) {
    if (!(stop > 0)) return 'Enter a stop price above zero.';
    if (side === 'long' && !(stop < ref)) return 'For a long, the stop-loss sits below the entry price.';
    if (side === 'short' && !(stop > ref)) return 'For a short, the stop-loss sits above the entry price.';
  }
  if (take !== undefined) {
    if (!(take > 0)) return 'Enter a target price above zero.';
    if (side === 'long' && !(take > ref)) return 'For a long, the take-profit sits above the entry price.';
    if (side === 'short' && !(take < ref)) return 'For a short, the take-profit sits below the entry price.';
  }
  return null;
}

function sizeFromSizing(
  sizing: PerpOrderInput['sizing'],
  leverage: number,
  price: number,
  fx: number,
  szDecimals: number,
): number {
  if (sizing.mode === 'quantity') return roundDown(sizing.value, szDecimals);
  if (sizing.mode === 'notional') {
    const usd = sizing.value / fx;
    return roundDown(usd / price, szDecimals);
  }
  const marginUsd = sizing.value / fx;
  return roundDown((marginUsd * leverage) / price, szDecimals);
}

function pushFill(book: Book, fill: FillRecord): void {
  book.fills.unshift(fill);
}

export function openPerp(book: Book, input: PerpOrderInput, env: TradeEnv): Result<TradeSuccess> {
  const fx = fxOf(env);
  if (!(env.price > 0)) return err('Price is not available yet.');
  if (!(input.leverage >= 1) || input.leverage > input.maxLeverage) {
    return err(`Leverage must be between 1 and ${input.maxLeverage}.`);
  }
  if (book.positions.some((p) => p.coin === input.coin) || book.orders.some((o) => o.coin === input.coin)) {
    return err(`You already have a working ${input.symbol} trade. Close or cancel it first.`);
  }
  const ref = input.orderType === 'limit' ? input.limitPrice : env.price;
  if (input.orderType === 'limit') {
    if (!(input.limitPrice && input.limitPrice > 0)) return err('Enter a limit price.');
  }
  const levelError = validateExitLevels(input.side, ref ?? env.price, input.stops ?? [], input.takes ?? []);
  if (levelError) return err(levelError);
  const stopLoss = input.stops?.length ? nearestStop(input.side, input.stops) : input.stopLoss;
  const takeProfit = input.takes?.length ? nearestTake(input.side, input.takes) : input.takeProfit;
  const guard = validateProtection(input.side, ref ?? env.price, stopLoss, takeProfit);
  if (guard) return err(guard);
  if (!(input.sizing.value > 0)) return err('Enter an amount to begin.');

  const price = input.orderType === 'limit' ? (input.limitPrice as number) : env.price;
  const size = sizeFromSizing(input.sizing, input.leverage, price, fx, input.szDecimals);
  if (!(size > 0)) return err('That amount is too small at this price. Increase it.');

  const marketable = input.orderType === 'limit' && limitIsMarketable(input.side, env.price, price);
  const notionalUsd = size * price;
  const feeRate = input.orderType === 'market' || marketable ? env.takerFee : env.makerFee;
  const feeAccount = notionalUsd * feeRate * fx;
  const marginAccount = (notionalUsd / input.leverage) * fx;
  const debit = marginAccount + feeAccount;
  if (book.cash + 1e-8 < debit) return err('That amount is larger than your paper cash.');

  const next = cloneBook(book);

  if (input.orderType === 'limit' && !limitIsMarketable(input.side, env.price, price)) {
    const order: WorkingOrder = {
      id: uid('ord'),
      kind: 'perp',
      coin: input.coin,
      symbol: input.symbol,
      name: input.name,
      side: input.side,
      type: 'limit',
      size,
      limitPrice: price,
      leverage: input.leverage,
      stopLoss,
      takeProfit,
      stops: input.stops,
      takes: input.takes,
      reservedAccount: debit,
      createdAt: env.now,
      szDecimals: input.szDecimals,
    };
    next.cash -= debit;
    next.orders.unshift(order);
    return ok({ book: next, events: [] });
  }

  const fillPrice = input.orderType === 'limit' ? price : env.price;
  return ok(
    commitPerpOpen(
      next,
      { ...input, stopLoss, takeProfit },
      fillPrice,
      size,
      marginAccount,
      feeAccount,
      env,
      input.orderType === 'limit' ? 'limit' : 'market',
    ),
  );
}

function commitPerpOpen(
  book: Book,
  input: Pick<PerpOrderInput, 'coin' | 'symbol' | 'name' | 'side' | 'leverage' | 'stopLoss' | 'takeProfit' | 'stops' | 'takes'>,
  fillPrice: number,
  size: number,
  marginAccount: number,
  feeAccount: number,
  env: TradeEnv,
  fillType: 'market' | 'limit',
  orderId?: string,
  reservedAlready = false,
): TradeSuccess {
  const position: Position = {
    id: uid('pos'),
    kind: 'perp',
    coin: input.coin,
    symbol: input.symbol,
    name: input.name,
    side: input.side,
    size,
    entryPrice: fillPrice,
    leverage: input.leverage,
    marginAccount,
    costAccount: 0,
    stopLoss: input.stopLoss,
    takeProfit: input.takeProfit,
    stops: input.stops?.map((level) => ({ ...level })),
    takes: input.takes?.map((level) => ({ ...level })),
    exitBasis: input.stops?.length || input.takes?.length ? size : undefined,
    openedAt: env.now,
    feesAccount: feeAccount,
  };
  if (!reservedAlready) book.cash -= marginAccount + feeAccount;
  else book.cash += 0;
  book.positions.unshift(position);
  const fill: FillRecord = {
    id: uid('fill'),
    positionId: position.id,
    orderId,
    kind: 'perp',
    coin: input.coin,
    symbol: input.symbol,
    name: input.name,
    side: input.side,
    action: 'open',
    type: fillType,
    size,
    price: fillPrice,
    feeAccount,
    time: env.now,
  };
  pushFill(book, fill);
  const event: EngineEvent = {
    type: 'opened',
    phase: 'open',
    positionId: position.id,
    coin: input.coin,
    symbol: input.symbol,
    name: input.name,
    side: input.side,
    reason: 'open',
  };
  return { book, events: [event] };
}

export function openSpot(book: Book, input: SpotOrderInput, env: TradeEnv): Result<TradeSuccess> {
  const fx = fxOf(env);
  if (!(env.price > 0)) return err('Price is not available yet.');
  if (!(input.spendAccount > 0)) return err('Enter how much paper cash to use.');
  if (book.cash + 1e-8 < input.spendAccount) return err('That amount is larger than your paper cash.');
  const fillPrice = env.price * (1 + env.slippage);
  const guard = validateProtection('long', fillPrice, input.stopLoss, input.takeProfit);
  if (guard) return err(guard);

  const spendUsd = input.spendAccount / fx;
  const feeUsd = spendUsd * env.memeFee;
  const feeAccount = feeUsd * fx;
  const netUsd = spendUsd - feeUsd;
  if (!(netUsd > 0) || !(fillPrice > 0)) return err('That amount is too small after fees.');
  const size = netUsd / fillPrice;
  const next = cloneBook(book);
  next.cash -= input.spendAccount;

  const existing = next.positions.find((p) => p.kind === 'spot' && p.coin === input.coin);
  let positionId: string;
  if (existing) {
    const newSize = existing.size + size;
    existing.entryPrice = (existing.entryPrice * existing.size + fillPrice * size) / newSize;
    existing.size = newSize;
    existing.costAccount += input.spendAccount;
    existing.feesAccount += feeAccount;
    if (input.stopLoss !== undefined) existing.stopLoss = input.stopLoss;
    if (input.takeProfit !== undefined) existing.takeProfit = input.takeProfit;
    if (input.iconUrl) existing.iconUrl = input.iconUrl;
    positionId = existing.id;
  } else {
    const position: Position = {
      id: uid('pos'),
      kind: 'spot',
      coin: input.coin,
      symbol: input.symbol,
      name: input.name,
      side: 'long',
      size,
      entryPrice: fillPrice,
      leverage: 1,
      marginAccount: 0,
      costAccount: input.spendAccount,
      stopLoss: input.stopLoss,
      takeProfit: input.takeProfit,
      openedAt: env.now,
      feesAccount: feeAccount,
      iconUrl: input.iconUrl,
      poolAddress: input.poolAddress,
      tokenAddress: input.tokenAddress ?? input.coin,
    };
    next.positions.unshift(position);
    positionId = position.id;
  }

  pushFill(next, {
    id: uid('fill'),
    positionId,
    kind: 'spot',
    coin: input.coin,
    symbol: input.symbol,
    name: input.name,
    side: 'long',
    action: 'open',
    type: 'market',
    size,
    price: fillPrice,
    feeAccount,
    time: env.now,
  });

  return ok({
    book: next,
    events: [
      {
        type: 'opened',
        phase: 'open',
        positionId,
        coin: input.coin,
        symbol: input.symbol,
        name: input.name,
        side: 'long',
        reason: 'open',
      },
    ],
  });
}

export function cancelOrder(book: Book, orderId: string): Result<TradeSuccess> {
  const order = book.orders.find((o) => o.id === orderId);
  if (!order) return err('That order is no longer working.');
  const next = cloneBook(book);
  next.orders = next.orders.filter((o) => o.id !== orderId);
  next.cash += order.reservedAccount;
  return ok({ book: next, events: [] });
}

export function updateProtection(
  book: Book,
  positionId: string,
  stop: number | null | undefined,
  take: number | null | undefined,
  price: number,
): Result<TradeSuccess> {
  const position = book.positions.find((p) => p.id === positionId);
  if (!position) return err('That position is already closed.');
  const ref = price > 0 ? price : position.entryPrice;
  const nextStop = stop === null ? undefined : stop === undefined ? position.stopLoss : stop;
  const nextTake = take === null ? undefined : take === undefined ? position.takeProfit : take;
  const guard = validateProtection(position.side, ref, nextStop, nextTake);
  if (guard) return err(guard);
  const next = cloneBook(book);
  const target = next.positions.find((p) => p.id === positionId)!;
  if (stop === null) delete target.stopLoss;
  else if (stop !== undefined) target.stopLoss = stop;
  if (take === null) delete target.takeProfit;
  else if (take !== undefined) target.takeProfit = take;
  return ok({ book: next, events: [] });
}

function closePerp(
  book: Book,
  position: Position,
  fraction: number,
  exitPrice: number,
  feeRate: number,
  fx: number,
  now: number,
  reason: ClosedTrade['reason'],
  fillType: FillRecord['type'],
): EngineEvent {
  const portion = fraction >= 0.999 ? 1 : fraction;
  const size = position.size * portion;
  const pnl = pnlUsd(position.side, position.entryPrice, exitPrice, size) * fx;
  const feeAccount = size * exitPrice * feeRate * fx;
  const marginRelease = position.marginAccount * portion;
  const entryFee = position.feesAccount * portion;
  book.cash += marginRelease + pnl - feeAccount;
  const trade: ClosedTrade = {
    id: uid('trd'),
    positionId: position.id,
    kind: 'perp',
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: position.side,
    size,
    entryPrice: position.entryPrice,
    exitPrice,
    leverage: position.leverage,
    realizedPnlAccount: pnl - feeAccount,
    feesAccount: entryFee + feeAccount,
    openedAt: position.openedAt,
    closedAt: now,
    reason: portion < 1 ? 'partial' : reason,
  };
  book.closed.unshift(trade);
  pushFill(book, {
    id: uid('fill'),
    positionId: position.id,
    closedTradeId: trade.id,
    kind: 'perp',
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: position.side,
    action: 'close',
    type: fillType,
    size,
    price: exitPrice,
    feeAccount,
    time: now,
  });
  if (portion >= 1) {
    book.positions = book.positions.filter((p) => p.id !== position.id);
  } else {
    position.size -= size;
    position.marginAccount -= marginRelease;
    position.feesAccount -= entryFee;
  }
  return {
    type: 'closed',
    phase: 'close',
    positionId: position.id,
    closedTradeId: trade.id,
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: position.side,
    reason: trade.reason,
  };
}

function closeSpot(
  book: Book,
  position: Position,
  fraction: number,
  mark: number,
  feeRate: number,
  slippage: number,
  fx: number,
  now: number,
  reason: ClosedTrade['reason'],
  fillType: FillRecord['type'],
): EngineEvent {
  const portion = fraction >= 0.999 ? 1 : fraction;
  const size = position.size * portion;
  const exitPrice = mark * (1 - slippage);
  const grossUsd = size * exitPrice;
  const feeUsd = grossUsd * feeRate;
  const feeAccount = feeUsd * fx;
  const proceeds = (grossUsd - feeUsd) * fx;
  const cost = position.costAccount * portion;
  const entryFee = position.feesAccount * portion;
  book.cash += proceeds;
  const trade: ClosedTrade = {
    id: uid('trd'),
    positionId: position.id,
    kind: 'spot',
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: 'long',
    size,
    entryPrice: position.entryPrice,
    exitPrice,
    leverage: 1,
    realizedPnlAccount: proceeds - cost,
    feesAccount: entryFee + feeAccount,
    openedAt: position.openedAt,
    closedAt: now,
    reason: portion < 1 ? 'partial' : reason,
  };
  book.closed.unshift(trade);
  pushFill(book, {
    id: uid('fill'),
    positionId: position.id,
    closedTradeId: trade.id,
    kind: 'spot',
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: 'long',
    action: 'close',
    type: fillType,
    size,
    price: exitPrice,
    feeAccount,
    time: now,
  });
  if (portion >= 1) {
    book.positions = book.positions.filter((p) => p.id !== position.id);
  } else {
    position.size -= size;
    position.costAccount -= cost;
    position.feesAccount -= entryFee;
  }
  return {
    type: 'closed',
    phase: 'close',
    positionId: position.id,
    closedTradeId: trade.id,
    coin: position.coin,
    symbol: position.symbol,
    name: position.name,
    side: 'long',
    reason: trade.reason,
  };
}

export function closePosition(
  book: Book,
  positionId: string,
  fraction: number,
  env: TradeEnv,
  reason: ClosedTrade['reason'] = 'market',
): Result<TradeSuccess> {
  const position = book.positions.find((p) => p.id === positionId);
  if (!position) return err('That position is already closed.');
  if (!(fraction > 0)) return err('Enter a size to close.');
  if (!(env.price > 0)) return err('Price is not available yet.');
  const next = cloneBook(book);
  const target = next.positions.find((p) => p.id === positionId)!;
  const fx = fxOf(env);
  const event =
    target.kind === 'spot'
      ? closeSpot(next, target, fraction, env.price, env.memeFee, env.slippage, fx, env.now, reason, 'market')
      : closePerp(next, target, fraction, env.price, env.takerFee, fx, env.now, reason, 'market');
  return ok({ book: next, events: [event] });
}

function fillExitLevels(
  book: Book,
  position: Position,
  kind: 'stop' | 'take',
  prev: number | undefined,
  price: number,
  env: StepEnv,
  fx: number,
  events: EngineEvent[],
): boolean {
  let fired = false;
  for (let guard = 0; guard < 8; guard++) {
    const live = book.positions.find((item) => item.id === position.id);
    if (!live) return fired;
    const stored = kind === 'stop' ? live.stops : live.takes;
    const levels = stored?.length
      ? stored
      : kind === 'stop'
        ? live.stopLoss
          ? [{ price: live.stopLoss, fraction: 1 }]
          : []
        : live.takeProfit
          ? [{ price: live.takeProfit, fraction: 1 }]
          : [];
    const triggered = levels
      .map((level, index) => ({ level, index }))
      .filter(({ level }) =>
        kind === 'stop'
          ? stopTriggered(live.side, prev, price, level.price)
          : takeProfitTriggered(live.side, prev, price, level.price),
      );
    if (!triggered.length) return fired;
    const higherFirst = (kind === 'stop' && live.side === 'long') || (kind === 'take' && live.side === 'short');
    triggered.sort((a, b) => (higherFirst ? b.level.price - a.level.price : a.level.price - b.level.price));
    const hit = triggered[0]!;
    const basis = live.exitBasis && live.exitBasis > 0 ? live.exitBasis : live.size;
    const qty = Math.min(live.size, basis * hit.level.fraction);
    const fraction = qty / live.size;
    if (!(fraction > 0)) return fired;
    const reason = kind === 'stop' ? 'stop' : 'take-profit';
    events.push(
      live.kind === 'spot'
        ? closeSpot(book, live, fraction, hit.level.price, env.memeFee, env.slippage, fx, env.now, reason, reason)
        : closePerp(book, live, fraction, hit.level.price, env.takerFee, fx, env.now, reason, reason),
    );
    fired = true;
    const still = book.positions.find((item) => item.id === position.id);
    if (!still) return true;
    if (kind === 'stop' && still.stops) still.stops = still.stops.filter((_, index) => index !== hit.index);
    if (kind === 'take' && still.takes) still.takes = still.takes.filter((_, index) => index !== hit.index);
    if (kind === 'stop' && !still.stops?.length) delete still.stopLoss;
    if (kind === 'take' && !still.takes?.length) delete still.takeProfit;
  }
  return fired;
}

export function step(book: Book, env: StepEnv): TradeSuccess {
  const next = cloneBook(book);
  const events: EngineEvent[] = [];
  const fx = fxOf(env);

  for (const order of [...next.orders]) {
    const price = env.prices[order.coin];
    const prev = env.prev[order.coin];
    if (price === undefined) continue;
    if (!limitTriggered(order.side, prev, price, order.limitPrice)) continue;
    next.orders = next.orders.filter((o) => o.id !== order.id);
    const notionalUsd = order.size * order.limitPrice;
    const feeAccount = notionalUsd * env.makerFee * fx;
    const marginAccount = order.reservedAccount - feeAccount;
    const opened = commitPerpOpen(
      next,
      order,
      order.limitPrice,
      order.size,
      Math.max(0, marginAccount),
      feeAccount,
      {
        price,
        fx,
        takerFee: env.takerFee,
        makerFee: env.makerFee,
        memeFee: env.memeFee,
        slippage: env.slippage,
        maintenanceRate: env.maintenanceRate,
        now: env.now,
      },
      'limit',
      order.id,
      true,
    );
    events.push(...opened.events);
  }

  for (const position of [...next.positions]) {
    if (!next.positions.some((p) => p.id === position.id)) continue;
    const live = next.positions.find((p) => p.id === position.id);
    if (!live) continue;
    const price = env.prices[live.coin];
    const prev = env.prev[live.coin];
    if (price === undefined) continue;

    if (live.kind === 'perp') {
      const liq = liquidationPrice(live.entryPrice, live.leverage, live.side, env.maintenanceRate);
      if (isLiquidated(live.side, price, liq)) {
        events.push(closePerp(next, live, 1, liq, env.takerFee, fx, env.now, 'liquidation', 'liquidation'));
        continue;
      }
    }

    const triggerRef = price;
    const stopped = fillExitLevels(next, live, 'stop', prev, triggerRef, env, fx, events);
    if (stopped) continue;
    fillExitLevels(next, live, 'take', prev, triggerRef, env, fx, events);
  }

  return { book: next, events };
}
