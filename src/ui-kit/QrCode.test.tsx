import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QrCode, qrModules } from './index';

describe('qrModules', () => {
  it('is a square grid with the three finder patterns in its corners', () => {
    const grid = qrModules('https://example.org/join');
    const n = grid.length;
    expect(grid.every((row) => row.length === n)).toBe(true);
    // A finder pattern is a 7x7 dark ring with a 3x3 dark centre.
    for (const [r, c] of [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ] as const) {
      expect(grid[r]?.slice(c, c + 7)).toEqual(Array(7).fill(true));
      expect(grid[r + 3]?.[c + 3]).toBe(true);
      expect(grid[r + 1]?.[c + 1]).toBe(false);
    }
  });

  it('differs for a different text', () => {
    expect(qrModules('https://a.example/join')).not.toEqual(qrModules('https://b.example/join'));
  });
});

describe('QrCode', () => {
  it('renders a labelled SVG with a quiet zone', () => {
    const html = renderToStaticMarkup(<QrCode value="https://example.org/join" label="Join" />);
    const n = qrModules('https://example.org/join').length;
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Join"');
    expect(html).toContain(`viewBox="0 0 ${String(n + 8)} ${String(n + 8)}"`);
  });
});
