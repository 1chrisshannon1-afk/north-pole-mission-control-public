import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BUTTON_SIZES, BUTTON_VARIANTS, KitGallery, TONES } from './index';

const html = renderToStaticMarkup(<KitGallery />);

/** The component/state pairs the page shows, read back from its markup. */
const shown = new Set(
  [...html.matchAll(/data-kit-component="([^"]+)" data-kit-state="([^"]+)"/g)].map(
    (m) => `${m[1] ?? ''}: ${m[2] ?? ''}`,
  ),
);

const readings = ['empty', 'half', 'full', 'no reading'];

/** Every state each component has, written out from the kit's own lists of tones, variants and sizes. */
const required: Record<string, string[]> = {
  Panel: [...TONES, 'untitled', 'with aside'],
  Card: [...TONES, 'selected', 'untitled'],
  Badge: TONES.flatMap((t) => [`${t} outline`, `${t} solid`]),
  Button: BUTTON_VARIANTS.flatMap((variant) =>
    BUTTON_SIZES.flatMap((size) =>
      ['default', 'disabled', 'busy'].map((s) => `${variant} ${size} ${s}`),
    ),
  ),
  Meter: TONES.flatMap((t) => readings.map((r) => `${t} ${r}`)),
  Gauge: TONES.flatMap((t) => readings.map((r) => `${t} ${r}`)),
  Ticker: ['empty', 'single', 'scrolling'],
  Toast: [...TONES, 'untitled', 'dismissible'],
  Mascot: ['panic', 'panic running', 'mini'],
};

describe('the /kit gallery', () => {
  it('covers exactly the eight components issue #12 names, and the mascot (#78)', () => {
    const shownComponents = new Set([...shown].map((s) => s.split(':')[0]));
    expect([...shownComponents].sort()).toEqual(Object.keys(required).sort());
  });

  it.each(Object.entries(required))('shows %s in every state', (component, states) => {
    for (const state of states) {
      expect(shown, `${component}: ${state}`).toContain(`${component}: ${state}`);
    }
  });

  it('shows nothing but those states', () => {
    const expected = Object.entries(required).flatMap(([c, ss]) => ss.map((s) => `${c}: ${s}`));
    expect([...shown].sort()).toEqual(expected.sort());
  });

  it('renders each component through its own root, one per state', () => {
    for (const kit of [
      'panel',
      'card',
      'badge',
      'button',
      'meter',
      'gauge',
      'ticker',
      'toast',
      'mascot',
    ]) {
      expect(html).toContain(`data-kit="${kit}"`);
    }
  });

  it('writes the theme: tokens and the reduced-motion rule', () => {
    expect(html).toContain('--np-colour-bg');
    expect(html).toContain('prefers-reduced-motion');
  });
});

describe('honest readings', () => {
  it('shows a missing value as no reading, never as zero', () => {
    expect(html).toContain('aria-valuetext="no reading"');
    expect(html).toContain('data-state="no-reading"');
  });

  it('gives every meter and dial an accessible name', () => {
    expect(html).not.toMatch(/role="meter"(?![^>]*aria-label)[^>]*>/);
  });
});

describe('no component takes a game type', () => {
  const raw = import.meta.glob<string>(['./*.ts', './*.tsx', '!./*.test.*'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const sources = Object.entries(raw).map(([f, text]) => ({ f, text }));

  it('reads the kit’s own source files', () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  it('imports nothing from outside the kit, so no contract type can reach a prop', () => {
    for (const { f, text } of sources) {
      const specifiers = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? '');
      for (const specifier of specifiers) {
        const local = specifier.startsWith('./');
        const packaged = !specifier.startsWith('.');
        expect(local || packaged, `${f} imports ${specifier}`).toBe(true);
      }
    }
  });

  it('has no word of the game in its source', () => {
    for (const { f, text } of sources) {
      expect(text, f).not.toMatch(
        /\b(toy|toys|reindeer|elf|elves|grinch|disaster|wish|readiness)\b/i,
      );
    }
  });
});
