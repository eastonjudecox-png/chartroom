import type { Book, JournalEntry } from '../engine/types';
import { formatDecimal } from './format';

function cell(value: string | number | undefined): string {
  const text = value === undefined ? '' : typeof value === 'number' ? formatDecimal(value, { grouping: false }) : value;
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function historyCsv(book: Book, journal: JournalEntry[], currency: string): string {
  const header = [
    'record',
    'time',
    'symbol',
    'name',
    'side',
    'kind',
    'action',
    'size',
    'price',
    'entry',
    'exit',
    'leverage',
    'pnl_account',
    'fees_account',
    'currency',
    'reason',
    'journal_reason',
    'emotion',
    'confidence',
    'lesson',
  ];
  const lines = [header.join(',')];
  const noteFor = (phase: 'open' | 'close', positionId?: string, closedTradeId?: string) =>
    journal.find((entry) =>
      phase === 'close' ? entry.closedTradeId === closedTradeId : entry.phase === 'open' && entry.positionId === positionId,
    );

  for (const fill of [...book.fills].reverse()) {
    const note = noteFor(fill.action === 'close' ? 'close' : 'open', fill.positionId, fill.closedTradeId);
    lines.push(
      [
        'fill',
        new Date(fill.time).toISOString(),
        fill.symbol,
        fill.name,
        fill.side,
        fill.kind,
        fill.type,
        fill.size,
        fill.price,
        '',
        '',
        '',
        '',
        fill.feeAccount,
        currency,
        fill.action,
        note?.reason ?? '',
        note?.emotion ?? '',
        note?.confidence ?? '',
        note?.lesson ?? '',
      ]
        .map(cell)
        .join(','),
    );
  }
  for (const trade of [...book.closed].reverse()) {
    const note = noteFor('close', trade.positionId, trade.id);
    lines.push(
      [
        'closed_trade',
        new Date(trade.closedAt).toISOString(),
        trade.symbol,
        trade.name,
        trade.side,
        trade.kind,
        trade.reason,
        trade.size,
        '',
        trade.entryPrice,
        trade.exitPrice,
        trade.leverage,
        trade.realizedPnlAccount,
        trade.feesAccount,
        currency,
        trade.reason,
        note?.reason ?? '',
        note?.emotion ?? '',
        note?.confidence ?? '',
        note?.lesson ?? '',
      ]
        .map(cell)
        .join(','),
    );
  }
  return lines.join('\n');
}
