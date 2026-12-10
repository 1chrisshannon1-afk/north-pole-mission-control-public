import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GameState } from '../../contracts';
import { FIXTURE_NAMES, missionControlFixtures } from './fixtures';
import { MissionControl } from './MissionControl';
import { missionControlCss } from './missionControlCss';
import { fixtureFromQuery } from './MissionControlPreview';
import { calendar, disasterNow, stationRows } from './selectors';

const JOIN = 'https://example.test/join';
const render = (name: (typeof FIXTURE_NAMES)[number]) =>
  renderToStaticMarkup(<MissionControl scene={missionControlFixtures[name]} joinUrl={JOIN} />);

describe('the frozen game', () => {
  it.each(FIXTURE_NAMES)('%s is a valid GameState', (name) => {
    expect(() => GameState.parse(missionControlFixtures[name].state)).not.toThrow();
  });

  it('is December 14, ten days to launch, in every state', () => {
    for (const name of FIXTURE_NAMES) {
      expect(calendar(missionControlFixtures[name].state)).toEqual({
        day: 14,
        daysLeft: 10,
        time: '10:00',
      });
    }
  });

  it('runs normally: no station is a bottleneck or offline, and no disaster has struck', () => {
    const { state, shortfalls } = missionControlFixtures.normal;
    expect(stationRows(state, shortfalls).map((s) => s.status)).toEqual(Array(6).fill('running'));
    expect(disasterNow(state)).toBeNull();
  });

  it('has one bottleneck, at Electronics, which cannot clear its work before Christmas Eve', () => {
    const { state, shortfalls } = missionControlFixtures.bottleneck;
    const stuck = stationRows(state, shortfalls).filter((s) => s.status === 'bottleneck');
    expect(stuck.map((s) => s.id)).toEqual(['electronics']);
    expect(stuck[0]?.daysOfWork).toBeGreaterThan(10);
    expect(stuck[0]?.held).toBe(320);
  });

  it("counts a team on overtime at the engine's faster rate", () => {
    const { state } = missionControlFixtures.normal;
    const pace = (s: GameState) => {
      const row = stationRows(s, []).find((r) => r.id === 'woodshop');
      return row?.daysOfWork ?? 0;
    };
    const overtime: GameState = {
      ...state,
      teams: state.teams.map((t) =>
        t.id === 'jingle' ? { ...t, overtimeUntilMinute: state.minute + 60 } : t,
      ),
    };
    expect(pace(overtime)).toBeCloseTo(
      pace(state) / (state.content.tuning['overtimeRateBoost'] ?? NaN),
    );
  });

  it('has a blizzard that shut the Woodshop, with a conveyor jam queued behind it', () => {
    const { state, shortfalls } = missionControlFixtures.disaster;
    const woodshop = stationRows(state, shortfalls).find((s) => s.id === 'woodshop');
    expect(woodshop?.status).toBe('offline');
    expect(woodshop?.daysOfWork).toBeNull();
    expect(disasterNow(state)).toEqual({ headline: 'Blizzard on the Woodshop', queued: 1 });
  });
});

describe('Mission Control', () => {
  it.each(FIXTURE_NAMES)('shows every part of the spec layout in the %s state', (name) => {
    const html = render(name);
    for (const part of [
      'NORTH POLE MISSION CONTROL',
      'days to launch',
      'CHRISTMAS READINESS',
      `QR code to join: ${JOIN}`,
      'aria-label="Audience wishes"',
      'class="np-mc__tag"',
      'class="np-mc__headline"',
      'aria-label="The workshop"',
      'Ask the Head Elf',
      'CHAOS',
    ]) {
      expect(html, part).toContain(part);
    }
    for (const station of missionControlFixtures[name].state.content.stations) {
      expect(html).toContain(station.name.replace('&', '&amp;'));
    }
    expect(html).toContain('data-chip="parts"');
    expect(html).toContain('data-chip="reindeer"');
  });

  it('tells the room all is well in the normal state, and grows no chip', () => {
    const html = render('normal');
    expect(html).toContain('93%');
    expect(html).toMatch(/class="np-mc__headline">Christmas is <em>on track\.<\/em>/);
    expect(html).toContain('ON TRACK');
    expect(html).not.toContain('data-focus="true"');
    expect(html).not.toContain('data-tone="bad"');
    expect(html).not.toContain('BUSY');
    expect(html).not.toContain('role="alert"');
  });

  it('grows the bottleneck chip, turns it amber and names the problem in the headline', () => {
    const html = render('bottleneck');
    expect(html.match(/data-focus="true"/g)).toHaveLength(1);
    expect(html).toMatch(
      /data-chip="electronics" data-tone="warn" data-focus="true">.*?Electronics.*?BUSY/,
    );
    expect(html).toMatch(
      /class="np-mc__headline">Electronics can’t keep up\. <em>Christmas is slipping\.<\/em>/,
    );
    expect(html).toContain('320 wishes will still be waiting there on Christmas Eve.');
    expect(html).toMatch(/class="np-mc__story" data-tone="warn"/);
    expect(missionControlCss()).toMatch(
      /\.np-mc__chip\[data-focus='true'\] \{ flex-grow: [\d.]+; \}/,
    );
    expect(missionControlCss()).toMatch(
      /\.np-mc__chip\[data-tone='bad'\] \{ background: [^;]*alarm\)/,
    );
  });

  it('marks a station as a bottleneck only because the forecast lists it', () => {
    const scene = missionControlFixtures.bottleneck;
    const quiet = renderToStaticMarkup(
      <MissionControl scene={{ ...scene, shortfalls: [] }} joinUrl={JOIN} />,
    );
    expect(quiet).not.toContain('BUSY');
  });

  it('names the part that is running low on the parts chip, and no second problem line under the headline', () => {
    const html = render('bottleneck');
    expect(html).toMatch(/data-chip="parts" data-tone="(bad|warn)">.*?Electronics LOW/);
    expect(html).not.toContain('Also:');
    expect(render('normal')).toMatch(/data-chip="parts" data-tone="good">.*?STOCKED/);
  });

  it('shows a part that is gone as out, not low', () => {
    const { state, shortfalls } = missionControlFixtures.bottleneck;
    const scene = {
      ...missionControlFixtures.bottleneck,
      state: { ...state, inventory: { ...state.inventory, electronics: 0 } },
      shortfalls,
    };
    const html = renderToStaticMarkup(<MissionControl scene={scene} joinUrl={JOIN} />);
    expect(html).toMatch(/data-chip="parts" data-tone="bad">.*?Electronics OUT/);
  });

  it('grows the parts chip when a part the forecast says blocks building is the only problem', () => {
    const scene = {
      ...missionControlFixtures.normal,
      readiness: 0.7,
      shortfalls: [{ kind: 'part' as const, part: 'wood' as const, wishes: 40 }],
    };
    const html = renderToStaticMarkup(<MissionControl scene={scene} joinUrl={JOIN} />);
    expect(html).toMatch(/data-chip="parts" data-tone="warn" data-focus="true">.*?Wood LOW/);
    expect(html).toContain('40 wishes can’t be built without it.');
  });

  it('grows the reindeer chip and names a reindeer that is down', () => {
    const { state } = missionControlFixtures.normal;
    const scene = {
      ...missionControlFixtures.normal,
      readiness: 0.7,
      state: {
        ...state,
        reindeer: state.reindeer.map((r) =>
          r.id === 'comet' ? { ...r, status: 'missing' as const } : r,
        ),
      },
    };
    const html = renderToStaticMarkup(<MissionControl scene={scene} joinUrl={JOIN} />);
    expect(html).toMatch(/data-chip="reindeer" data-tone="bad" data-focus="true">.*?Comet MISSING/);
    expect(html).toMatch(/class="np-mc__headline">Comet is still missing\./);
  });

  it('carries the latest audience wishes on the ticker, and none of the world’s', () => {
    const html = render('normal');
    const ticker = /aria-label="Audience wishes".*?<\/div>/.exec(html)?.[0] ?? '';
    const shown = missionControlFixtures.normal.state.audienceWishes.length;
    expect(ticker.match(/class="np-ticker__item"/g)?.length).toBe(Math.min(5, shown) * 2);
    expect(ticker).toMatch(/ for [A-Z]/);
    expect(missionControlCss()).toMatch(/\.np-mc__wishes \.np-ticker__item[^{]*\{[^}]*accent/);
  });

  it('says one thing after a missed round, and grows the station it shut, with the disaster still named', () => {
    // No second red banner, badge-twice or queue count: the tag, the headline and the key to press.
    const { state } = missionControlFixtures.disaster;
    const missed = {
      ...missionControlFixtures.disaster,
      state: {
        ...state,
        roundHistory: [
          {
            id: 'r0',
            disaster: 'blizzard' as const,
            openedAt: 0,
            closedAt: 1,
            taps: 0,
            tapTarget: 24,
            outcome: 'missed' as const,
          },
        ],
      },
    };
    const html = renderToStaticMarkup(<MissionControl scene={missed} joinUrl={JOIN} />);
    expect(html).not.toContain('np-mc__alarm');
    expect(html).not.toContain('queued');
    expect(html.split('DISASTER').length - 1).toBe(1);
    const asking = renderToStaticMarkup(
      <MissionControl
        scene={missed}
        joinUrl={JOIN}
        askHeadElf={() => Promise.reject(new Error('not asked'))}
      />,
    );
    expect(asking).toContain('Only the room can fix this: watch for the next disaster.');
    expect(asking).not.toContain('wishes will still be waiting');
    expect(html).toMatch(/data-chip="woodshop" data-tone="bad" data-focus="true">.*?SHUT DOWN/);
    expect(html).toMatch(
      /class="np-mc__headline">The Woodshop is still snowed in\. <em>Christmas is in danger!<\/em>/,
    );
    expect(html).toContain('Only the room can fix what comes next: watch for the next disaster.');
  });

  it('shows a missing forecast as no reading, never as zero', () => {
    const scene = { ...missionControlFixtures.normal, readiness: null, ghost: null };
    const html = renderToStaticMarkup(<MissionControl scene={scene} joinUrl={JOIN} />);
    expect(html).toContain('aria-valuetext="no forecast"');
    expect(html).toContain('data-state="no-reading"');
    expect(html).not.toContain('if nobody');
  });
});

describe('legible at 10 m', () => {
  // The floor itself, and every stage type step clearing it, are held in ui-kit's tokens.test.ts.
  it('sets every size the room reads from a stage type token', () => {
    const css = missionControlCss();
    const sizes = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].flatMap(
      ([, selector = '', body = '']) =>
        [...body.matchAll(/font-size: ([^;]+);/g)].map((m) => ({
          selector: selector.trim(),
          value: m[1] ?? '',
        })),
    );
    expect(sizes.length).toBeGreaterThan(10);
    for (const { selector, value } of sizes) {
      if (selector.startsWith('html') || selector.includes('.np-mc__host')) continue;
      // The ring's number and the headline may step down when squeezed, never past a stage type token.
      expect(value, selector).toMatch(
        /^(var\(--np-text-stage\w+\)|min\(var\(--np-text-stage\w+\), [\d.]+cqw\)|max\(var\(--np-text-stageMin\), min\(var\(--np-text-stage\w+\), calc\(\(100cqh - var\(--np-size-stageStoryChrome\)\) \/ 3\.3\)\)\))$/,
      );
    }
  });

  it('sets the whole screen in the floor size, so nothing inherits the smaller kit steps', () => {
    expect(missionControlCss()).toMatch(/\.np-mc \{[^}]*font-size: var\(--np-text-stageMin\)/);
  });
});

describe('the design preview', () => {
  it.each([
    ['', 'normal'],
    ['?state=normal', 'normal'],
    ['?state=bottleneck', 'bottleneck'],
    ['?state=disaster', 'disaster'],
  ])('picks the fixture for "%s"', (search, name) => {
    expect(fixtureFromQuery(search)).toBe(name);
  });

  it('names no fixture for an unknown state', () => {
    expect(fixtureFromQuery('?state=lobby')).toBeNull();
  });
});
