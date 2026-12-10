import { describe, expect, it } from 'vitest';
import { phoneCss } from './phoneCss';

describe('the phone stylesheet', () => {
  it('sizes every pick by the touch token, which is at least 44 px (see the kit’s token test)', () => {
    expect(phoneCss()).toMatch(/\.np-pick \{[^}]*min-height: var\(--np-size-touch\)/);
  });

  it('holds no colour or size literal: it names tokens only', () => {
    expect(phoneCss()).not.toMatch(/#[0-9a-f]{3,8}\b|\d(px|rem|em)\b/i);
  });

  it('makes the chaos cards tall tap targets, side by side in one row so the hand needs no scrolling', () => {
    const css = phoneCss();
    expect(css).toMatch(
      /\.np-pick--card \{[^}]*width: 100%; min-height: calc\(var\(--np-size-touchLg\) \* 2\)/,
    );
    expect(css).toMatch(
      /\.np-phone__cards \{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(var\(--np-size-touchLg\), 1fr\)\);/,
    );
  });

  it('stacks a home button’s label over its count, so the two never run together', () => {
    expect(phoneCss()).toMatch(
      /\.np-phone__home \.np-button \{[^}]*display: flex; flex-direction: column;/,
    );
  });

  it('covers the whole screen with the flash, above everything else', () => {
    expect(phoneCss()).toMatch(/\.np-flash \{[^}]*position: fixed; inset: 0;/);
  });

  it('draws the chaos takeover over the flash, with stripes, a siren and a counting ring', () => {
    const css = phoneCss();
    expect(css).toMatch(/\.np-chaos \{[^}]*position: fixed; inset: 0; z-index: 11;/);
    expect(css).toContain('.np-chaos__stripe');
    expect(css).toContain('@keyframes np-siren');
    expect(css).toContain('@keyframes np-drain');
  });

  it('makes HELP FIX IT big: the seconds and the meter in large type, and each tap restarts a +1 and a count bump', () => {
    const css = phoneCss();
    expect(css).toMatch(/\.np-help__clock strong \{[^}]*font-size: var\(--np-text-display\)/);
    expect(css).toMatch(/\.np-help__meter \{[^}]*height: var\(--np-space-s7\)/);
    expect(css).toMatch(/\.np-help__burst \{[^}]*animation: np-burst/);
    expect(css).toMatch(/\.np-help__mine strong \{[^}]*animation: np-bump/);
    expect(css).toContain('@keyframes np-burst');
    expect(css).toContain('@keyframes np-bump');
  });

  it('dresses the round result as a full-screen moment, by how the round ended', () => {
    const css = phoneCss();
    expect(css).toMatch(/\.np-end \{[^}]*position: fixed; inset: 0;/);
    expect(css).toContain(".np-end[data-tone='good']");
    expect(css).toContain(".np-end[data-tone='bad']");
  });
});
