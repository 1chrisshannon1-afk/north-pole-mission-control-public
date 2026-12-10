// @vitest-environment happy-dom
import { REPLAY_PLAYLIST_URL } from '../../content';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import type { Command } from '../../contracts';
import type { Ending } from '../../showrunner';
import { fakeRoomService } from './fakeRoom';
import { Finale } from './Finale';
import { finaleHeadline, finaleNumbers, LEADERS_SHOWN, visibleLeaders } from './finaleModel';
import { silentContext } from './recordingContext';
import { StageScreen } from './StageScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'the-remote-key';
const LEG_MS = 1500;
const LINK = 'https://code.example.test/north-pole';

const ending = (over: Partial<Ending> = {}): Ending => ({
  outcome: 'saved',
  reason: 'Every gift was wrapped and ready, and the sleigh carried them all.',
  doNothing: false,
  readiness: 93.4,
  delivered: 1234,
  wishes: 7,
  disasters: 3,
  elves: 5,
  leaderboard: [
    { playerId: 'a', elfName: 'Jingle Toes', chaos: 12 },
    { playerId: 'b', elfName: 'Holly Bells', chaos: 4 },
  ],
  ...over,
});

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
    KEY as `${string}-${string}-${string}-${string}-${string}`,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(silentContext());
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  page.remove();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('what the finale says', () => {
  it('names each ending, and says when it is the do-nothing timeline', () => {
    expect(finaleHeadline(ending()).headline).toMatch(/SAVED/);
    expect(finaleHeadline(ending({ outcome: 'cancelled' })).headline).toMatch(/CANCELLED/);
    const ghost = finaleHeadline(ending({ outcome: 'cancelled', doNothing: true }));
    expect(ghost.headline).toBe('😢 CHRISTMAS CANCELLED');
    expect(ghost.sub).toMatch(/do-nothing/);
    expect(finaleHeadline(ending({ doNothing: true })).headline).toMatch(/Even with nobody/);
  });

  it('has a headline and a tone for each tier, and says why in one line from what happened', () => {
    const why = 'Blitzen never came home, so the sleigh flew light.';
    expect(finaleHeadline(ending({ outcome: 'saved' })).tone).toBe('good');
    const just = finaleHeadline(ending({ outcome: 'justSaved', reason: why }));
    expect(just).toMatchObject({ tone: 'warn', sub: why });
    expect(just.headline).toMatch(/SAVED, JUST/);
    expect(finaleHeadline(ending({ outcome: 'cancelled', reason: why }))).toMatchObject({
      tone: 'bad',
      sub: why,
    });
    expect(finaleHeadline(ending({ outcome: 'justSaved', doNothing: true })).headline).toMatch(
      /saved, just/,
    );
  });

  it('lists the show’s numbers with thousands separated', () => {
    expect(finaleNumbers(ending())).toEqual([
      { label: 'gifts delivered', value: '1,234' },
      { label: 'wishes from the audience', value: '7' },
      { label: 'disasters survived', value: '3' },
      { label: 'elves on the team', value: '5' },
    ]);
  });
});

describe('the finale screen', () => {
  const draw = (props: Parameters<typeof Finale>[0]) => {
    act(() => {
      root.render(<Finale {...props} />);
    });
  };

  it('hides the Top Chaos Agent row when no card cost points, and shows points only above 0', () => {
    const quiet = [{ playerId: 'z', elfName: 'Chris the Elf', chaos: 0, helps: 3 }];
    expect(visibleLeaders(quiet)).toEqual({ shown: [], more: 0 });
    draw({ ending: ending({ leaderboard: quiet }), sourceUrl: LINK });
    expect(page.querySelector('[aria-label="Top Chaos Agent"]')).toBeNull();
    expect(page.textContent).not.toContain('0 points lost');
    expect(page.textContent).not.toContain('TOP CHAOS AGENT');
    expect(page.textContent).toContain('Chris the Elf');
  });
  it('shows final Readiness, the numbers, the Top Chaos Agent leaderboard and a QR code to the link', () => {
    draw({ ending: ending(), sourceUrl: LINK });
    expect(page.querySelector('.np-finale__headline')?.textContent).toMatch(/SAVED/);
    expect(page.querySelector('.np-finale__readiness')?.textContent).toContain('93%');
    expect(page.querySelector('.np-finale__numbers')?.textContent).toContain('1,234');
    expect([...page.querySelectorAll('.np-finale__chaos li')].map((li) => li.textContent)).toEqual([
      'Jingle Toes12 points lost',
      'Holly Bells4 points lost',
    ]);
    expect(page.querySelector('.np-finale__code svg')).not.toBeNull();
    expect(page.querySelector('.np-finale__link')?.textContent).toBe(LINK);
  });

  it('links to the replay playlist, where the AI-narrated video of the show is posted', () => {
    draw({ ending: ending(), sourceUrl: LINK });
    const replay = [...page.querySelectorAll('a')].find((a) => a.textContent.includes('replay'));
    expect(replay?.getAttribute('href')).toBe(REPLAY_PLAYLIST_URL);
  });

  it('lists the top few Top Chaos Agents at big-screen size and says how many more there were', () => {
    const many = Array.from({ length: LEADERS_SHOWN + 3 }, (_, i) => ({
      playerId: `p${String(i)}`,
      elfName: `Elf ${String(i)}`,
      chaos: 20 - i,
    }));
    expect(visibleLeaders(many.slice(0, 2))).toEqual({ shown: many.slice(0, 2), more: 0 });
    expect(visibleLeaders(many)).toEqual({ shown: many.slice(0, LEADERS_SHOWN), more: 3 });
    draw({ ending: ending({ leaderboard: many }), sourceUrl: LINK });
    expect(page.querySelectorAll('.np-finale__chaos li')).toHaveLength(LEADERS_SHOWN);
    expect(page.querySelector('.np-finale__more')?.textContent).toBe('and 3 more');
    draw({ ending: ending(), sourceUrl: LINK });
    expect(page.querySelector('.np-finale__more')).toBeNull();
  });

  it('is laid out for the back row: centred outcome, giant Readiness, no word under the stage minimum', () => {
    draw({ ending: ending(), sourceUrl: LINK });
    const css = page.querySelector('style')?.textContent ?? '';
    expect(css).toMatch(/\.np-finale__head \{[^}]*text-align: center/);
    expect(css).toMatch(/\.np-finale__headline \{[^}]*font-size: var\(--np-text-stageHeadline\)/);
    expect(css).toMatch(/\.np-finale__readiness \{[^}]*font-size: var\(--np-text-stageHero\)/);
    expect(css).toMatch(/\.np-finale__chaos \{[^}]*font-size: var\(--np-text-stageWish\)/);
    // The small sizes the old layout used are gone.
    expect(css).not.toMatch(/--np-text-(sm|md|lg)\)/);
  });

  it('hides the link and the code when none is configured, and says so in no placeholder', () => {
    draw({ ending: ending(), sourceUrl: null });
    expect(page.querySelector('.np-finale__code')).toBeNull();
    expect(page.querySelector('svg')).toBeNull();
    expect(page.textContent).not.toMatch(/get the code/i);
  });

  it('says plainly that nobody caused chaos, and tells the presenter how to rewind', () => {
    draw({
      ending: ending({ leaderboard: [], doNothing: true, outcome: 'cancelled' }),
      sourceUrl: null,
    });
    expect(page.querySelector('.np-finale__calm')?.textContent).toMatch(/Nobody/);
    expect(page.querySelector('.np-finale__hint')?.textContent).toMatch(/Press R to rewind/);
  });
});

/** The stage, played from the remote to the end of the flight. */
async function toTheFinale(sourceUrl: string | null) {
  const { service } = fakeRoomService();
  await act(async () => {
    root.render(<StageScreen service={service} sourceUrl={sourceUrl} />);
    await Promise.resolve();
  });
  const remote = await service.join('ABCD');
  const send = async (type: Command['type'], payload: object = {}) => {
    await act(async () => {
      await remote.send({
        id: `c${String(Math.random())}`,
        uid: 'remote',
        ts: 1,
        type,
        key: KEY,
        payload,
      } as Command);
    });
  };
  await send('start');
  await send('jumpToChristmasEve');
  await send('launch');
  await act(async () => {
    await vi.advanceTimersByTimeAsync((content.cities.length + 2) * LEG_MS);
  });
  return { send };
}

describe('the endings from the remote', () => {
  it('reaches the show’s ending with Launch, then the do-nothing one (saved: the workshop starts healthy), and back with Rewind', async () => {
    const { send } = await toTheFinale(LINK);
    const finale = () => page.querySelector('.np-finale');
    expect(finale()?.getAttribute('data-ending')).toBe('show');
    expect(page.querySelector('.np-finale__link')?.textContent).toBe(LINK);

    await send('showDoNothing');
    expect(finale()?.getAttribute('data-ending')).toBe('do-nothing');
    expect(page.querySelector('.np-finale__headline')?.textContent).toBe(
      '🎅 Even with nobody helping, Christmas is saved',
    );
    expect(page.querySelector('.np-finale__link')?.textContent).toBe(LINK);

    await send('rewind');
    expect(finale()?.getAttribute('data-ending')).toBe('show');
  });

  it('shows no link on the stage when the deployment names none', async () => {
    await toTheFinale(null);
    expect(page.querySelector('.np-finale')).not.toBeNull();
    expect(page.querySelector('.np-finale__code')).toBeNull();
  });
});
