export interface CloseTarget {
  kind: 'position' | 'order';
  id: string;
  symbol: string;
  side: string;
  sizeLabel: string;
  priceLabel: string;
  fraction: number;
}

export type CloseEvent = { type: 'ask'; target: CloseTarget } | { type: 'confirm' } | { type: 'dismiss' };

export interface CloseState {
  pending: CloseTarget | null;
  /** Set only when a pending close is confirmed. Asking and dismissing never close. */
  commit: CloseTarget | null;
}

export function reduceCloseConfirm(pending: CloseTarget | null, event: CloseEvent): CloseState {
  if (event.type === 'ask') return { pending: event.target, commit: null };
  if (event.type === 'dismiss' || !pending) return { pending: null, commit: null };
  return { pending: null, commit: pending };
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export function closeDialogHtml(target: CloseTarget): string {
  const verb = target.kind === 'order' ? 'Cancel this order?' : target.fraction < 0.999 ? 'Close part of this position?' : 'Close this position?';
  const size =
    target.kind === 'order' || target.fraction >= 0.999
      ? target.sizeLabel
      : `${target.sizeLabel} · close ${Math.round(target.fraction * 100)}%`;
  const detail = `${target.symbol} · ${target.side} · size ${size}${target.kind === 'order' ? ` · price ${target.priceLabel}` : ''}`;
  return `<div class="modal-back" data-action="dismiss-close" data-screen="close-confirm">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="close-title">
      <h2 id="close-title">${esc(verb)}</h2>
      <p>${esc(detail)}</p>
      <p class="help">Nothing is closed until you confirm. Cancel, Escape, and the backdrop leave it open.</p>
      <div class="setting-actions">
        <button type="button" class="btn" data-action="dismiss-close">Cancel</button>
        <button type="button" class="btn btn-danger" data-action="confirm-close">Confirm</button>
      </div>
    </div>
  </div>`;
}
