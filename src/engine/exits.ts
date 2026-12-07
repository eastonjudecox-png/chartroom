import type { Side } from './types';

export interface ExitLevel {
  price: number;
  /** Share of the position size when the level was armed. */
  fraction: number;
}

export interface ExitDraft {
  price: string;
  pct: string;
}

export interface ExitPlan {
  stops: ExitLevel[];
  takes: ExitLevel[];
  stopRemainder: number;
  takeRemainder: number;
}

function activeRows(rows: ExitDraft[]): ExitDraft[] | { error: string } {
  if (rows.some((row) => !row.price.trim() && row.pct.trim() && row.pct.trim() !== '100')) {
    return { error: 'Enter a price for each size %.' };
  }
  return rows.filter((row) => row.price.trim());
}

function levelsFrom(rows: ExitDraft[], kind: 'stop' | 'take', side: Side, entry: number): { levels: ExitLevel[]; remainder: number } | { error: string } {
  const active = activeRows(rows);
  if ('error' in active) return active;
  const used = active;
  if (!used.length) return { levels: [], remainder: 1 };
  const blankPct = used.filter((row) => !row.pct.trim()).length;
  if (blankPct > 1 || (blankPct === 1 && used.length > 1)) {
    return { error: `Enter a size % for each ${kind === 'stop' ? 'safety exit' : 'take-profit'}.` };
  }
  const levels: ExitLevel[] = [];
  let sum = 0;
  for (const row of used) {
    const price = Number(row.price);
    if (!(price > 0)) return { error: 'Exit prices have to be above zero.' };
    const pct = row.pct.trim() ? Number(row.pct) : 100;
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return { error: 'Size % has to be between 0 and 100.' };
    if (kind === 'stop') {
      if (side === 'long' && !(price < entry)) return { error: 'For a long, each safety exit sits below the entry price.' };
      if (side === 'short' && !(price > entry)) return { error: 'For a short, each safety exit sits above the entry price.' };
    } else {
      if (side === 'long' && !(price > entry)) return { error: 'For a long, each take-profit sits above the entry price.' };
      if (side === 'short' && !(price < entry)) return { error: 'For a short, each take-profit sits below the entry price.' };
    }
    sum += pct;
    levels.push({ price, fraction: pct / 100 });
  }
  if (sum > 100 + 1e-9) return { error: `${kind === 'stop' ? 'Safety exits' : 'Take-profits'} add up to more than 100%.` };
  return { levels, remainder: (100 - sum) / 100 };
}

export function planExits(side: Side, entry: number, stops: ExitDraft[], takes: ExitDraft[]): { ok: true; plan: ExitPlan } | { ok: false; error: string } {
  if (!(entry > 0)) return { ok: false, error: 'Price is not available yet.' };
  const stopPlan = levelsFrom(stops, 'stop', side, entry);
  if ('error' in stopPlan) return { ok: false, error: stopPlan.error };
  const takePlan = levelsFrom(takes, 'take', side, entry);
  if ('error' in takePlan) return { ok: false, error: takePlan.error };
  return {
    ok: true,
    plan: {
      stops: stopPlan.levels,
      takes: takePlan.levels,
      stopRemainder: stopPlan.remainder,
      takeRemainder: takePlan.remainder,
    },
  };
}

export function validateExitLevels(side: Side, entry: number, stops: ExitLevel[], takes: ExitLevel[]): string | null {
  const toDraft = (levels: ExitLevel[]): ExitDraft[] => levels.map((level) => ({ price: String(level.price), pct: String(level.fraction * 100) }));
  const planned = planExits(side, entry, toDraft(stops), toDraft(takes));
  return planned.ok ? null : planned.error;
}

export function nearestStop(side: Side, levels: ExitLevel[]): number | undefined {
  if (!levels.length) return undefined;
  return side === 'long' ? Math.max(...levels.map((level) => level.price)) : Math.min(...levels.map((level) => level.price));
}

export function nearestTake(side: Side, levels: ExitLevel[]): number | undefined {
  if (!levels.length) return undefined;
  return side === 'long' ? Math.min(...levels.map((level) => level.price)) : Math.max(...levels.map((level) => level.price));
}
