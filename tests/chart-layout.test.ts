import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8');

describe('meme chart layout', () => {
  it('does not apply the desk grid placement to meme charts', () => {
    expect(css).toContain('.desk > .chart-card { grid-column: 2;');
    expect(css).toContain('.desk > .ticket { grid-column: 3;');
    expect(css).not.toMatch(/\n {2}\.chart-card \{ grid-column: 2/);
    expect(css).not.toMatch(/\n {2}\.ticket \{ grid-column: 3/);
  });

  it('gives the meme chart and locked placeholder a full-width chart height', () => {
    expect(css).toContain('.meme-split > .chart-card { grid-column: 1;');
    expect(css).toContain('.meme-split .chart-host,\n  .meme-chart-lock');
    expect(css).toMatch(/\.meme-chart-lock \{[^}]*min-height: min\(62dvh, 520px\)/);
    expect(css).toMatch(/\.chart-host,\n {2}\.meme-chart-lock \{ height: min\(62dvh, 520px\)/);
  });
});
