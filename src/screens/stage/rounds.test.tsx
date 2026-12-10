import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ClosedRound, GameState, OpenRound } from '../../contracts';
import { missionControlFixtures } from './fixtures';
import { ExplanationLine } from './ExplanationLine';
import { MissionControl } from './MissionControl';
import { momentOf, roundView, shortLine, topHelperOf } from './roundModel';
import { standingOf, storyOf } from './selectors';
import { topHelpers } from './finaleModel';
import { shortcutFor, type ShortcutContext } from './shortcuts';

const JOIN = 'https://example.test/join';
const base = missionControlFixtures.normal;
const card = base.state.content.disasters[0];
if (card === undefined) throw new Error('the content has no disasters');

const open: OpenRound = {
  id: 'r1',
  disaster: card.id,
  playerId: 'p1',
  openedAt: 1000,
  taps: 6,
  tapTarget: 24,
  deadline: 13_000,
  phase: 'helping',
};
const closed = (outcome: ClosedRound['outcome']): ClosedRound => ({
  id: 'r1',
  disaster: card.id,
  openedAt: 1000,
  closedAt: 9000,
  taps: 24,
  tapTarget: 24,
  outcome,
});
const withRound = (round: OpenRound | null, history: ClosedRound[] = []): GameState => ({
  ...base.state,
  round,
  roundHistory: history,
});
const names = (id: string) => (id === 'p1' ? 'Tinsel Pip' : id);

describe('the one colour rule', () => {
  it('is green only at the saving line or above with no round open', () => {
    expect(standingOf(base.state, 0.88)).toBe('onTrack');
    expect(standingOf(base.state, 0.99)).toBe('onTrack');
    expect(standingOf(base.state, 0.87)).toBe('atRisk');
    expect(standingOf(base.state, null)).toBe('atRisk');
  });

  it('is red while a round is open, however high Readiness is', () => {
    expect(standingOf(withRound(open), 0.99)).toBe('disaster');
  });

  it('stays red after a missed round until the forecast is back over the line, and goes back to the numbers after a fixed one', () => {
    expect(standingOf(withRound(null, [closed('missed')]), 0.8)).toBe('disaster');
    expect(standingOf(withRound(null, [closed('missed')]), 0.99)).toBe('onTrack');
    expect(standingOf(withRound(null, [closed('fixedByRoom')]), 0.99)).toBe('onTrack');
    expect(standingOf(withRound(null, [closed('fixedByHeadElf')]), 0.7)).toBe('atRisk');
  });

  it('gives the headline, its badge and the gauge the same colour', () => {
    for (const [state, readiness, tone, tag] of [
      [base.state, 0.95, 'good', 'ON TRACK'],
      [base.state, 0.8, 'warn', 'AT RISK'],
      [withRound(open), 0.97, 'bad', 'DISASTER'],
    ] as const) {
      const story = storyOf(state, readiness, []);
      expect(story.tone).toBe(tone);
      expect(story.tag).toContain(tag);
      const html = renderToStaticMarkup(
        <MissionControl scene={{ ...base, state, readiness }} joinUrl={JOIN} />,
      );
      expect(html).toContain(`class="np-mc__story" data-tone="${tone}"`);
      expect(html).toMatch(new RegExp(`class="np-mc__ring" data-tone="${tone}"`));
    }
  });

  it('leaves a small slowdown to the bottom strip', () => {
    const state: GameState = {
      ...base.state,
      stations: base.state.stations.map((s, i) => (i === 0 ? { ...s, speedFactor: 0.5 } : s)),
    };
    const story = storyOf(state, 0.8, []);
    expect(story.lead).not.toContain('slowed');
    expect(story.also).toBeNull();
    const html = renderToStaticMarkup(
      <MissionControl scene={{ ...base, state, readiness: 0.8 }} joinUrl={JOIN} />,
    );
    expect(html).toContain('SLOWED');
  });
});

describe('the open round', () => {
  const view = (round: OpenRound) =>
    roundView({
      state: withRound(round),
      readiness: 0.71,
      nameOf: names,
      now: 4000,
    });

  it('says what broke, who played it, what it costs, the fix, the meter and the seconds', () => {
    const v = view(open);
    expect(v?.title).toBe(card.name);
    expect(v?.by).toBe('Tinsel Pip');
    expect(v?.cost).toBe('71% if nobody helps');
    expect(v?.fix).toBe(card.fix.label);
    expect([v?.taps, v?.target, v?.fill]).toEqual([6, 24, 0.25]);
    expect(v?.secondsLeft).toBe(9);
  });

  it('counts the room\u2019s 20 s from the end of the takeover, the same seconds the phone shows', () => {
    const at = (now: number) =>
      roundView({
        state: withRound({ ...open, deadline: 24_000 }),
        readiness: 0.96,
        nameOf: names,
        now,
      })?.secondsLeft;
    // Opened at 1000: the takeover holds until 4000, so the room has 20 s from there.
    expect(at(1_000)).toBe(20);
    expect(at(3_900)).toBe(20);
    expect(at(14_000)).toBe(10);
  });

  it('names the Grinch when no phone played the card', () => {
    const grinch: OpenRound = { ...open };
    delete grinch.playerId;
    expect(view(grinch)?.by).toBe('The Grinch');
  });

  it('says the room was too slow, and that the round stays unfixed, in tooSlow', () => {
    const v = view({ ...open, phase: 'tooSlow' });
    expect(v?.tooSlow).toBe(true);
    expect(v?.prompt).toContain('too slow');
    expect(v?.prompt).toContain('This one stays unfixed.');
  });

  it('is drawn on the stage with "if nobody helps" only while it is open', () => {
    const scene = { ...base, state: withRound(open), readiness: 0.71 };
    const html = renderToStaticMarkup(<MissionControl scene={scene} joinUrl={JOIN} />);
    expect(html).toContain('71% if nobody helps');
    // Said once: on the card, not again under the gauge.
    expect(html.split('if nobody helps').length - 1).toBe(1);
    expect(html).toContain('Played by p1');
    expect(html).not.toContain('played by');
    expect(html).toContain('6 / 24');
    expect(html).toContain(card.fix.label);
    expect(html).not.toContain('if nobody acts');
    const calm = renderToStaticMarkup(
      <MissionControl scene={{ ...base, ghost: 0.71 }} joinUrl={JOIN} />,
    );
    expect(calm).not.toContain('if nobody');
    expect(calm).not.toContain('Disaster round');
  });
});

describe('a round that has closed', () => {
  const state = withRound(null);
  it('says it was fixed by the room, with the top helper', () => {
    const m = momentOf({ round: closed('fixedByRoom'), state, helper: 'Tinsel Pip' });
    expect(m.headline).toContain('FIXED by the room');
    expect(m.detail).toContain('Top helper: Tinsel Pip');
  });
  it('says it was fixed by the Head Elf', () => {
    expect(momentOf({ round: closed('fixedByHeadElf'), state, helper: null }).headline).toContain(
      'FIXED by the Head Elf',
    );
  });
  it('says a missed round was missed', () => {
    const m = momentOf({ round: closed('missed'), state, helper: null });
    expect(m.headline).toContain('Missed');
    expect(m.detail).toContain('stays broken');
  });
  it('finds the top helper from the taps added while the round was open', () => {
    expect(topHelperOf({ a: 5, b: 1 }, { a: 6, b: 9, c: 2 })).toEqual({ id: 'b', taps: 8 });
    expect(topHelperOf({ a: 5 }, { a: 5 })).toBeNull();
  });
});

describe('the keys', () => {
  const running: ShortcutContext = { phase: 'running', paused: false, disaster: null };
  it('has no key that fixes a round; A accepts the plan, which only the room’s taps carry out', () => {
    expect(shortcutFor({ key: 'f', shiftKey: false })).toBeNull();
    expect(shortcutFor({ key: 'a', shiftKey: false })?.body(running)).toEqual({
      type: 'approvePlan',
      payload: {},
    });
    expect(shortcutFor({ key: 'h', shiftKey: false })?.body(running)).toEqual({
      type: 'askHeadElf',
      payload: {},
    });
  });
});

describe('the finale', () => {
  const board = [
    { playerId: 'a', elfName: 'Alder', chaos: 5, helps: 3 },
    { playerId: 'b', elfName: 'Birch', chaos: 2, helps: 40 },
    { playerId: 'c', elfName: 'Cedar', chaos: 9 },
  ];
  it('lists the Top Helper by taps, leaving out players who never tapped', () => {
    expect(topHelpers(board)).toEqual([
      { elfName: 'Birch', helps: 40 },
      { elfName: 'Alder', helps: 3 },
    ]);
  });
});

describe('the Head Elf line as the room reads it', () => {
  it('shows the first clause of a long line, and keeps the rest for screen readers', () => {
    const line =
      'Without Blitzen the sleigh carries less on Christmas Eve; a search party is the only thing that brings him home.';
    const { shown, rest } = shortLine(line);
    expect(shown).toBe('Without Blitzen the sleigh carries less on Christmas Eve');
    expect(shown + rest).toBe(line);
  });

  it('stops a sentence at its full stop, and leaves a line with no break whole', () => {
    expect(shortLine('The paint is gone. A rush order refills it.')).toEqual({
      shown: 'The paint is gone.',
      rest: ' A rush order refills it.',
    });
    expect(shortLine('Rudolph needs a fresh bulb')).toEqual({
      shown: 'Rudolph needs a fresh bulb',
      rest: '',
    });
    expect(shortLine('; odd')).toEqual({ shown: '; odd', rest: '' });
  });

  it('draws one line with a badge, and the reason for a script out of sight', () => {
    const html = renderToStaticMarkup(
      <ExplanationLine
        view={{
          line: 'The paint is gone; a rush order refills it.',
          source: 'scripted',
          fallback: 'noCredentials',
          asking: false,
        }}
      />,
    );
    expect(html).toContain('>The paint is gone<');
    expect(html).toContain('scripted');
    expect(html).toContain('No host sign-in');
    expect(html).not.toContain('<small');
  });
});
