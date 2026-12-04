export function markSvg(frame = 'currentColor', bar = 'currentColor', accent = 'var(--accent)', size = 32): string {
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M12 56V16h40v40" fill="none" stroke="${frame}" stroke-width="7" stroke-linejoin="miter"/>
    <rect x="20" y="38" width="7" height="12" fill="${bar}"/>
    <rect x="30" y="28" width="7" height="22" fill="${bar}"/>
    <rect x="40" y="18" width="7" height="32" fill="${accent}"/>
  </svg>`;
}

function icon(path: string): string {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}

export const icons = {
  markets: icon('<path d="M4 19V5M4 19h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M8 15v-3M12 15V8M16 15v-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  chart: icon('<path d="M4 16l4.2-4.2 3 3L20 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 6h6v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
  trade: icon('<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 12h8M12 8v8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  history: icon('<path d="M5 12a7 7 0 1 0 2-4.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M5 4v4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8v4.5l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  learn: icon('<path d="M5 6.5h6.5a2.5 2.5 0 0 1 2.5 2.5v9H7.2A2.2 2.2 0 0 0 5 20.2V6.5zM19 6.5h-6.5A2.5 2.5 0 0 0 10 9v9h6.8a2.2 2.2 0 0 1 2.2 2.2V6.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'),
  memes: icon('<circle cx="8" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 18c.6-2 2-3 3-3s2.4 1 3 3M13 18c.6-2 2-3 3-3s2.4 1 3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  journal: icon('<path d="M7 4h9a2 2 0 0 1 2 2v14l-3-1.6L12 20l-3-1.6L6 20V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8h6M9 12h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  settings: icon('<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  search: icon('<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16 16l3.5 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  star: (filled: boolean) =>
    icon(
      `<path d="M12 3.8l2.1 4.4 4.8.6-3.5 3.3.9 4.8L12 14.8 7.7 17.9l.9-4.8L5.1 8.8l4.8-.6L12 3.8z" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`,
    ),
  lock: icon('<rect x="6" y="10" width="12" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 10V8a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
  back: icon('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
  close: icon('<path d="M7 7l10 10M17 7 7 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  more: icon('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
};
