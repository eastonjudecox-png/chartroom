import { describe, expect, it } from 'vitest';
import { closePosition, createBook, openPerp } from '../engine/matching';
import { closeDialogHtml, reduceCloseConfirm, type CloseTarget } from './confirmClose';

const env = {
  price: 100,
  fx: 1,
  takerFee: 0.00045,
  makerFee: 0.00015,
  memeFee: 0.001,
  slippage: 0.01,
  maintenanceRate: 0.005,
  now: 1,
};

function target(id: string): CloseTarget {
  return { kind: 'position', id, symbol: 'BTC', side: 'long', sizeLabel: '0.05', priceLabel: '100', fraction: 1 };
}

describe('close confirmation', () => {
  it('does not close on the first click, and does close after confirm', () => {
    const opened = openPerp(
      createBook(10_000),
      {
        coin: 'BTC',
        symbol: 'BTC',
        name: 'Bitcoin',
        side: 'long',
        leverage: 2,
        maxLeverage: 20,
        szDecimals: 5,
        sizing: { mode: 'margin', value: 1000 },
        orderType: 'market',
      },
      env,
    );
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const id = opened.value.book.positions[0]!.id;
    const asked = reduceCloseConfirm(null, { type: 'ask', target: target(id) });
    expect(asked.commit).toBeNull();
    expect(opened.value.book.positions).toHaveLength(1);

    const dismissed = reduceCloseConfirm(asked.pending, { type: 'dismiss' });
    expect(dismissed.commit).toBeNull();
    expect(opened.value.book.positions).toHaveLength(1);

    const confirmed = reduceCloseConfirm(reduceCloseConfirm(null, { type: 'ask', target: target(id) }).pending, { type: 'confirm' });
    expect(confirmed.commit?.id).toBe(id);
    const closed = closePosition(opened.value.book, confirmed.commit!.id, confirmed.commit!.fraction, env);
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    expect(closed.value.book.positions).toHaveLength(0);
  });

  it('names the instrument, side, and size, and does not autofocus confirm', () => {
    const html = closeDialogHtml({
      kind: 'order',
      id: 'ord_1',
      symbol: 'ETH',
      side: 'short',
      sizeLabel: '1.25',
      priceLabel: '3200',
      fraction: 1,
    });
    expect(html).toContain('ETH');
    expect(html).toContain('short');
    expect(html).toContain('1.25');
    expect(html).toContain('3200');
    expect(html).not.toContain('autofocus');
    expect(html.indexOf('>Cancel<')).toBeLessThan(html.indexOf('data-action="confirm-close"'));
  });
});