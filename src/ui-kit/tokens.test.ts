import { describe, expect, it } from 'vitest';
import { kitCss } from './styles';
import { contrast, fraction, themeCss, tickerDuration, tokens, TONES, v } from './tokens';

const { colour } = tokens;
const surfaces = [colour.bg, colour.panel, colour.raised] as const;
const toneColours = TONES.map((tone) => colour[tone]);

// Projector distance: body text and tones clear WCAG AAA (7:1). Lines and focus clear 3:1.
const AAA = 7;
const NON_TEXT = 3;

describe('contrast at projector distance', () => {
  it.each(surfaces)('text and muted text clear 7:1 on %s', (surface) => {
    expect(contrast(colour.text, surface)).toBeGreaterThanOrEqual(AAA);
    expect(contrast(colour.muted, surface)).toBeGreaterThanOrEqual(AAA);
  });

  it.each(surfaces)('every tone and the accent clear 7:1 as text on %s', (surface) => {
    for (const c of [...toneColours, colour.accent]) {
      expect(contrast(c, surface)).toBeGreaterThanOrEqual(AAA);
    }
  });

  it('dark ink clears 7:1 on every filled tone and the accent', () => {
    for (const c of [...toneColours, colour.accent]) {
      expect(contrast(colour.ink, c)).toBeGreaterThanOrEqual(AAA);
    }
  });

  it.each(surfaces)('borders and the focus ring clear 3:1 on %s', (surface) => {
    expect(contrast(colour.border, surface)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(contrast(colour.focus, surface)).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it('the smallest type step is at least the browser default', () => {
    expect(parseFloat(tokens.text.sm)).toBeGreaterThanOrEqual(1);
  });

  it('measures a known pair: black on white is 21:1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
});

describe('stage type, legible at 10 m', () => {
  // The stage canvas is 67.5 rem tall (size.stageRoot), so a stage rem is the screen's height / 67.5.
  const STAGE_REMS_TALL = 67.5;
  const stageSteps = Object.entries(tokens.text).filter(([name]) => name.startsWith('stage'));

  it('draws the stage on a canvas 67.5 rem tall', () => {
    expect(tokens.size.stageRoot).toContain(`calc(100vh / ${String(STAGE_REMS_TALL)})`);
  });

  it('puts the smallest stage type at 1/30 of the screen or more: 24px at 1280x720', () => {
    const px = (parseFloat(tokens.text.stageMin) * 720) / STAGE_REMS_TALL;
    expect(px).toBeGreaterThanOrEqual(720 / 30);
  });

  it('keeps every stage type step at or above that floor', () => {
    expect(stageSteps.length).toBeGreaterThan(3);
    for (const [name, value] of stageSteps) {
      expect(parseFloat(value), name).toBeGreaterThanOrEqual(parseFloat(tokens.text.stageMin));
    }
  });
});

describe('theme css', () => {
  it('declares every token as a custom property that v refers to', () => {
    const css = themeCss();
    for (const [group, entries] of Object.entries(tokens)) {
      for (const [key, value] of Object.entries(entries)) {
        expect(css).toContain(`--np-${group}-${key}: ${value};`);
      }
    }
    expect(v.colour.bg).toBe('var(--np-colour-bg)');
  });

  it('is the start of the kit stylesheet', () => {
    expect(kitCss().startsWith(themeCss())).toBe(true);
  });
});

describe('reduced motion', () => {
  const css = kitCss();
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));

  it('has a reduced-motion block', () => {
    expect(block.startsWith('@media (prefers-reduced-motion: reduce)')).toBe(true);
  });

  it('zeroes every duration token the kit declares', () => {
    for (const name of Object.keys(tokens.motion).filter((k) => k !== 'ease' && k !== 'instant')) {
      expect(block).toContain(`--np-motion-${name}: ${v.motion.instant};`);
    }
  });

  it('stops animations and transitions, and un-scrolls the ticker', () => {
    expect(block).toContain('animation: none !important');
    expect(block).toContain('transition: none !important');
    expect(block).toContain('.np-ticker__lane[aria-hidden');
  });

  it('every looping or entering animation sits outside that block, so only the block stops it', () => {
    const outside = css.slice(0, css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(outside).toContain('infinite');
  });
});

describe('fraction', () => {
  it.each([
    [50, 0, 100, 0.5],
    [0, 0, 100, 0],
    [100, 0, 100, 1],
    [150, 0, 100, 1],
    [-5, 0, 100, 0],
    [15, 10, 20, 0.5],
  ])('%d between %d and %d is %d of the way', (value, min, max, expected) => {
    expect(fraction(value, min, max)).toBe(expected);
  });

  it.each([
    [null, 0, 100],
    [Number.NaN, 0, 100],
    [Infinity, 0, 100],
    [5, 10, 10],
    [5, 10, 0],
  ])('%s between %d and %d is no reading', (value, min, max) => {
    expect(fraction(value, min, max)).toBeNull();
  });
});

describe('tickerDuration', () => {
  it('grows with the item count and never reaches zero', () => {
    expect(tickerDuration(0)).toBe(tickerDuration(1));
    expect(parseInt(tickerDuration(4))).toBe(4 * parseInt(tickerDuration(1)));
  });
});

// A thumb needs 44 px. The phone's controls are sized by `size.touch`, which the root size can
// shrink (the stage scales it) but a phone leaves at the browser's 16 px.
describe('tap targets', () => {
  const MIN_PX = 44;
  const ROOT_PX = 16;

  it.each([['touch'], ['touchLg']] as const)(
    '%s is at least 44 px at the default root size',
    (name) => {
      const rem = Number.parseFloat(tokens.size[name]);
      expect(tokens.size[name].endsWith('rem')).toBe(true);
      expect(rem * ROOT_PX).toBeGreaterThanOrEqual(MIN_PX);
    },
  );

  it('is what the kit button and the phone pick are sized by', () => {
    expect(kitCss()).toMatch(/\.np-button \{[^}]*min-height: var\(--np-size-touch\)/);
  });
});

describe('the chaos takeover', () => {
  it('is a red veil that all but covers the page, so nothing behind it is readable', () => {
    const veil = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(tokens.colour.chaosVeil);
    expect(Number(veil?.[1])).toBeGreaterThan(Number(veil?.[2]) * 3);
    expect(Number(veil?.[4])).toBeGreaterThanOrEqual(0.95);
  });

  it('keeps the panel and the stripes slightly see-through over the veil', () => {
    const alpha = (value: string): number => Number(/^rgba\(.*, ([\d.]+)\)$/.exec(value)?.[1]);
    // Between 50% and 75%: the headline stays legible over the stripes and panel.
    for (const fill of [
      tokens.colour.chaosPanel,
      tokens.colour.chaosStripeLight,
      tokens.colour.chaosStripeDark,
    ]) {
      expect(alpha(fill)).toBeGreaterThanOrEqual(0.5);
      expect(alpha(fill)).toBeLessThanOrEqual(0.75);
    }
  });

  it('puts the headline at 8% of the viewport height or more at 1280 by 720, and at 4:3', () => {
    const size = /^min\(([\d.]+)vh, ([\d.]+)vw\)$/;
    for (const [width, height] of [
      [1280, 720],
      [1920, 1080],
      [1024, 768],
    ] as const) {
      const [, vh, vw] = size.exec(tokens.size.takeoverHeadline) ?? [];
      const px = Math.min((Number(vh) / 100) * height, (Number(vw) / 100) * width);
      expect(px).toBeGreaterThanOrEqual(0.08 * height);
    }
  });

  it('reads on the dark panel it sits on', () => {
    expect(contrast(colour.text, '#0a0004')).toBeGreaterThanOrEqual(AAA);
    expect(contrast(colour.warn, '#0a0004')).toBeGreaterThanOrEqual(AAA);
  });
});
