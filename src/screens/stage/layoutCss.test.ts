import { describe, expect, it } from 'vitest';
import { missionControlCss } from './missionControlCss';
import { headElfCss } from './headElfCss';
import { soundCss } from './soundCss';

describe('the stage’s top bar', () => {
  const css = missionControlCss();

  it('keeps the wishes a readable width and wraps rather than squeezing them into a column', () => {
    expect(css).toMatch(/\.np-mc__top \{[^}]*display: flex; flex-wrap: wrap/);
    expect(css).toMatch(/\.np-mc__wishes \{[^}]*flex: 1 1 var\(--np-size-stageWishes\)/);
    expect(css).toMatch(/\.np-mc__wishes \.np-ticker__empty[^{]*\{[^}]*white-space: nowrap/);
  });

  it('shrinks the host’s buttons, and at Christmas Eve keeps only the launch button’s name', () => {
    expect(css).toMatch(/\.np-mc__host \.np-button \{[^}]*font-size: var\(--np-text-lg\)/);
    expect(css).toMatch(
      /\.np-mc\[data-phase='christmasEve'\] \.np-mc__host-label:not\(\[data-keep\]\) \{[^}]*clip-path/,
    );
  });

  it('never lets the story slide up over the banners above it', () => {
    expect(css).toMatch(/\.np-mc__story \{[^}]*align-self: safe center/);
  });
});

describe('the workshop strip', () => {
  const css = missionControlCss();

  it('wraps a pile of team sprites inside its station, above the name, instead of spilling over it', () => {
    expect(css).toMatch(/\.np-mc__chip-top \{[^}]*flex-wrap: wrap[^}]*max-width: 100%/);
    expect(css).toMatch(/\.np-mc__teams \{[^}]*flex-wrap: wrap[^}]*max-width: 100%/);
  });
});

describe('the Head Elf line', () => {
  it('wraps to at most two lines with an ellipsis, inside a banner column that cannot grow past the screen', () => {
    expect(headElfCss()).toMatch(/\.np-explain__line \{[^}]*-webkit-line-clamp: 2/);
    expect(headElfCss()).toMatch(/\.np-explain__line \{[^}]*min-width: 0/);
    expect(missionControlCss()).toMatch(
      /\.np-mc__banners \{[^}]*grid-template-columns: minmax\(0, 1fr\)/,
    );
  });
});

describe('the sound pill', () => {
  it('moves to the left corner on the globe and the finale, above the offline notice and clear of the caption', () => {
    expect(soundCss()).toMatch(
      /body:has\(\.np-eve, \.np-finale\) \.np-sound \{[^}]*left: var\(--np-space-s3\)/,
    );
  });
});

describe('the floor lane', () => {
  it('is its own row between the stage and the strip, so no walker is drawn over the stage above it (its height is measured in the browser)', () => {
    const css = missionControlCss();
    expect(css).toMatch(/grid-template-areas:[^;]*'main main' 'floor floor' 'strip strip'/);
    expect(css).toMatch(
      /\.np-mc__floor \{[^}]*grid-area: floor; height: var\(--np-size-stageFloor\)/,
    );
  });

  it('gives the middle row to the story and the gauge together, sized by what the rows around it leave', () => {
    const css = missionControlCss();
    expect(css).toMatch(/\.np-mc__main \{[^}]*grid-area: main; container-type: size/);
    expect(css).toMatch(/grid-template-rows: auto auto auto minmax\(0, 1fr\) auto auto/);
    expect(css).toMatch(/\.np-mc__ring \{[^}]*100cqh/);
  });
});
