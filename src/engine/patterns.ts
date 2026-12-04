export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export type PatternId =
  | 'doji'
  | 'hammer'
  | 'shooting-star'
  | 'bullish-engulfing'
  | 'bearish-engulfing'
  | 'morning-star'
  | 'evening-star';

export interface PatternHit {
  id: PatternId;
  index: number;
  time: number;
  name: string;
  bias: 'bullish' | 'bearish' | 'neutral';
  explanation: string;
}

const COPY: Record<PatternId, Pick<PatternHit, 'name' | 'bias' | 'explanation'>> = {
  doji: {
    name: 'Doji',
    bias: 'neutral',
    explanation:
      'A doji has a very small body: the open and close finished near each other. Traders study it as indecision. It does not predict the next move.',
  },
  hammer: {
    name: 'Hammer',
    bias: 'bullish',
    explanation:
      'A hammer has a small body near the top of the range and a long lower wick. It shows price was pushed down and then recovered. It is a description of that candle, not a buy signal.',
  },
  'shooting-star': {
    name: 'Shooting star',
    bias: 'bearish',
    explanation:
      'A shooting star has a small body near the low and a long upper wick. Price rallied and gave most of it back within the candle. It is not a guarantee of a drop.',
  },
  'bullish-engulfing': {
    name: 'Bullish engulfing',
    bias: 'bullish',
    explanation:
      'A bullish engulfing pair is a down candle followed by an up candle whose body covers the previous body. It shows a strong shift inside those two candles only.',
  },
  'bearish-engulfing': {
    name: 'Bearish engulfing',
    bias: 'bearish',
    explanation:
      'A bearish engulfing pair is an up candle followed by a down candle whose body covers the previous body. It describes selling pressure in that pair, not a forecast.',
  },
  'morning-star': {
    name: 'Morning star',
    bias: 'bullish',
    explanation:
      'A morning star is three candles: a long down candle, a small-bodied candle, then an up candle that closes back into the first candle. Students use it to practice reading a possible shift.',
  },
  'evening-star': {
    name: 'Evening star',
    bias: 'bearish',
    explanation:
      'An evening star is three candles: a long up candle, a small-bodied candle, then a down candle that closes back into the first candle. It is a pattern label, not advice to sell.',
  },
};

export function body(c: Candle): number {
  return Math.abs(c.close - c.open);
}

export function range(c: Candle): number {
  return c.high - c.low;
}

export function upperWick(c: Candle): number {
  return c.high - Math.max(c.open, c.close);
}

export function lowerWick(c: Candle): number {
  return Math.min(c.open, c.close) - c.low;
}

export function isBull(c: Candle): boolean {
  return c.close > c.open;
}

export function isBear(c: Candle): boolean {
  return c.close < c.open;
}

export function isDoji(c: Candle): boolean {
  const r = range(c);
  if (!(r > 0)) return false;
  return body(c) / r <= 0.1;
}

export function isHammer(c: Candle): boolean {
  const b = body(c);
  const r = range(c);
  if (!(r > 0) || !(b > 0)) return false;
  const lower = lowerWick(c);
  const upper = upperWick(c);
  return lower >= b * 2 && upper <= b && lower / r >= 0.55 && Math.max(c.open, c.close) >= c.low + r * 0.6;
}

export function isShootingStar(c: Candle): boolean {
  const b = body(c);
  const r = range(c);
  if (!(r > 0) || !(b > 0)) return false;
  const upper = upperWick(c);
  const lower = lowerWick(c);
  return upper >= b * 2 && lower <= b && upper / r >= 0.55 && Math.min(c.open, c.close) <= c.low + r * 0.4;
}

export function isBullishEngulfing(prev: Candle, cur: Candle): boolean {
  if (!(isBear(prev) && isBull(cur))) return false;
  const prevBody = body(prev);
  if (!(prevBody > 0) || !(body(cur) > prevBody)) return false;
  return cur.open <= prev.close && cur.close >= prev.open;
}

export function isBearishEngulfing(prev: Candle, cur: Candle): boolean {
  if (!(isBull(prev) && isBear(cur))) return false;
  const prevBody = body(prev);
  if (!(prevBody > 0) || !(body(cur) > prevBody)) return false;
  return cur.open >= prev.close && cur.close <= prev.open;
}

export function isMorningStar(a: Candle, b: Candle, c: Candle): boolean {
  const ra = range(a);
  const rc = range(c);
  if (!(ra > 0) || !(rc > 0)) return false;
  if (!(isBear(a) && body(a) / ra >= 0.55)) return false;
  if (!(body(b) <= body(a) * 0.4)) return false;
  const midpoint = (a.open + a.close) / 2;
  return isBull(c) && c.close > midpoint && body(c) / rc >= 0.45;
}

export function isEveningStar(a: Candle, b: Candle, c: Candle): boolean {
  const ra = range(a);
  const rc = range(c);
  if (!(ra > 0) || !(rc > 0)) return false;
  if (!(isBull(a) && body(a) / ra >= 0.55)) return false;
  if (!(body(b) <= body(a) * 0.4)) return false;
  const midpoint = (a.open + a.close) / 2;
  return isBear(c) && c.close < midpoint && body(c) / rc >= 0.45;
}

function hit(id: PatternId, index: number, candle: Candle): PatternHit {
  return { id, index, time: candle.time, ...COPY[id] };
}

/** Detect patterns. Three-candle patterns are preferred over a doji on the same candle. */
export function detectPatterns(candles: Candle[]): PatternHit[] {
  const hits: PatternHit[] = [];
  const covered = new Set<number>();

  for (let i = 2; i < candles.length; i++) {
    const a = candles[i - 2]!;
    const b = candles[i - 1]!;
    const c = candles[i]!;
    if (isMorningStar(a, b, c)) {
      hits.push(hit('morning-star', i, c));
      covered.add(i);
      covered.add(i - 1);
    } else if (isEveningStar(a, b, c)) {
      hits.push(hit('evening-star', i, c));
      covered.add(i);
      covered.add(i - 1);
    }
  }

  for (let i = 1; i < candles.length; i++) {
    if (covered.has(i)) continue;
    const prev = candles[i - 1]!;
    const cur = candles[i]!;
    if (isBullishEngulfing(prev, cur)) {
      hits.push(hit('bullish-engulfing', i, cur));
      covered.add(i);
    } else if (isBearishEngulfing(prev, cur)) {
      hits.push(hit('bearish-engulfing', i, cur));
      covered.add(i);
    }
  }

  for (let i = 0; i < candles.length; i++) {
    if (covered.has(i)) continue;
    const c = candles[i]!;
    if (isHammer(c)) {
      hits.push(hit('hammer', i, c));
      covered.add(i);
    } else if (isShootingStar(c)) {
      hits.push(hit('shooting-star', i, c));
      covered.add(i);
    }
  }

  for (let i = 0; i < candles.length; i++) {
    if (covered.has(i)) continue;
    const c = candles[i]!;
    if (isDoji(c)) hits.push(hit('doji', i, c));
  }

  hits.sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
  return hits;
}
