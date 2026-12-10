import { describe, expect, it } from 'vitest';
import type { ClosedRound, OpenRound, PublicSnapshot } from '../../contracts';
import {
  alertNotes,
  causedDisaster,
  chaosButton,
  chaosChoices,
  wishPhaseNote,
  helpView,
  roundEnd,
  audiencePlaces,
  myWishes,
  PENDING_MS,
  sendStatus,
  phoneFinale,
  PHONE_CHAOS_SHOWN,
  rollElfName,
  sourceLink,
  trackWish,
  wishesLeft,
  wishLimit,
  type PhoneContent,
} from './model';

const content: PhoneContent = {
  toys: [
    {
      id: 'drone',
      name: 'Drone',
      emoji: 'D',
      parts: { plastic: 1 },
      route: ['electronics', 'paintShop', 'wrapping', 'qualityCheck'],
    },
  ],
  stations: [
    { id: 'electronics', name: 'Electronics', baseRate: 5 },
    { id: 'paintShop', name: 'Paint Shop', baseRate: 5 },
    { id: 'wrapping', name: 'Wrapping', baseRate: 8 },
    { id: 'qualityCheck', name: 'Quality Check', baseRate: 8 },
  ],
  cities: [
    { id: 'denver', name: 'Denver', region: 'americas', audience: true, latitude: 0, longitude: 0 },
    { id: 'paris', name: 'Paris', region: 'europe', latitude: 0, longitude: 0 },
    { id: 'chicago', name: 'Chicago', region: 'americas', latitude: 0, longitude: 0 },
    { id: 'aspen', name: 'Aspen', region: 'americas', audience: true, latitude: 0, longitude: 0 },
  ],
  disasters: [
    {
      id: 'blizzard',
      name: 'Blizzard',
      headline: 'Blizzard on the Woodshop',
      line: 'The Woodshop is snowed in',
      effect: { kind: 'stationOffline', station: 'woodshop', days: 2 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle', 'Tinsel'], second: ['Toes', 'Bells', 'Socks'] },
  tuning: { wishesPerPhone: 3 },
};

const wish = (
  over: Partial<PublicSnapshot['wishes'][number]> = {},
): PublicSnapshot['wishes'][number] => ({
  id: 'w1',
  playerId: 'me',
  toyId: 'drone',
  cityId: 'denver',
  stage: 'building',
  progress: 0.5,
  ...over,
});

describe('the elf name', () => {
  it('is one word from each list, chosen by the randomness it is given', () => {
    expect(rollElfName(content, () => 0)).toBe('Jingle Toes');
    expect(rollElfName(content, () => 0.99)).toBe('Tinsel Socks');
  });

  it('can be rerolled to a different name', () => {
    const picks = [0, 0.5, 0.7, 0.2];
    let i = 0;
    const next = () => picks[i++ % picks.length] ?? 0;
    expect(rollElfName(content, next)).not.toBe(rollElfName(content, next));
  });
});

describe('wishes left', () => {
  const base = { limit: 3, inSnapshot: 0 };

  it('counts what the snapshot shows the host accepted', () => {
    expect(wishesLeft({ ...base, inSnapshot: 2 })).toBe(1);
    expect(wishesLeft({ ...base, inSnapshot: 3 })).toBe(0);
  });

  it('counts a wish only once the host has it, so the count never dips for a wish it refuses', () => {
    expect(wishesLeft({ ...base, inSnapshot: 0 })).toBe(3);
  });

  it('never goes below zero', () => {
    expect(wishesLeft({ ...base, inSnapshot: 9 })).toBe(0);
  });

  it('reads the limit from the content, and fails loudly without it', () => {
    expect(wishLimit(content)).toBe(3);
    expect(() => wishLimit({ ...content, tuning: {} })).toThrow(/wishesPerPhone/);
  });
});

describe('the last wish sent', () => {
  const pending = { expected: 1, at: 0 };

  it('holds while the snapshot may still be catching up', () => {
    expect(sendStatus({ pending, inSnapshot: 0, now: 100 })).toBe('waiting');
  });

  it('is settled once the snapshot shows the wish, or when none was sent', () => {
    expect(sendStatus({ pending, inSnapshot: 1, now: 100 })).toBe('settled');
    expect(sendStatus({ pending: null, inSnapshot: 0, now: 100 })).toBe('settled');
  });

  it('is refused when the snapshot still lacks the wish after PENDING_MS', () => {
    expect(sendStatus({ pending, inSnapshot: 0, now: PENDING_MS })).toBe('refused');
  });

  it('settles when a late snapshot finally shows the wish', () => {
    expect(sendStatus({ pending, inSnapshot: 1, now: PENDING_MS * 2 })).toBe('settled');
  });
});

describe('tracking a wish', () => {
  it('says where a building wish is, and how far along', () => {
    // Half of a four-station route is done, so it has reached the third station.
    expect(trackWish(content, wish({ progress: 0.5 })).line).toBe(
      'Your Drone is in the Wrapping, 50% done',
    );
    expect(trackWish(content, wish({ progress: 0.25 })).line).toBe(
      'Your Drone is in the Paint Shop, 25% done',
    );
  });

  it('says a queued wish is waiting', () => {
    const card = trackWish(content, wish({ stage: 'queued', progress: 0 }));
    expect(card.line).toBe('Your Drone is waiting for its turn');
    expect(card.tone).toBe('neutral');
  });

  it('says wrapped, then delivered to the city', () => {
    expect(trackWish(content, wish({ stage: 'wrapped', progress: 1 })).line).toMatch(/^Wrapped!/);
    const done = trackWish(content, wish({ stage: 'delivered', progress: 1 }));
    expect(done.line).toBe('Delivered to Denver!');
    expect(done.percent).toBe(100);
    expect(done.tone).toBe('good');
  });

  it('never says 100% or Wrapped while the bar is short: the label, the badge and the bar read one value', () => {
    const wrapped = trackWish(content, wish({ stage: 'wrapped', progress: 0.6 }));
    expect([wrapped.line, wrapped.percent]).toEqual(['Wrapped! Waiting for the sleigh.', 100]);
    const nearly = trackWish(content, wish({ stage: 'building', progress: 0.996 }));
    expect(nearly.percent).toBe(99);
    expect(nearly.line).toContain('99% done');
    expect(nearly.line).not.toContain('100%');
  });

  it('shows an id the content does not know as it is, never a blank', () => {
    const card = trackWish(content, wish({ toyId: 'kite', cityId: 'oslo' }));
    expect(card.title).toBe('kite for oslo');
    expect(card.line).toContain('being built');
  });
});

describe('the lists', () => {
  it('keeps only this phone’s wishes', () => {
    const snapshot = {
      wishes: [wish({ id: 'a' }), wish({ id: 'b', playerId: 'you' })],
    } as PublicSnapshot;
    expect(myWishes(snapshot, 'me').map((w) => w.id)).toEqual(['a']);
    expect(myWishes(null, 'me')).toEqual([]);
  });

  it('offers only the places the audience can wish to', () => {
    expect(audiencePlaces(content).map((c) => c.name)).toEqual(['Denver', 'Aspen']);
  });
});

describe('chaosChoices', () => {
  it('reads the number of cards from the content, and refuses a workshop without it', () => {
    expect(chaosChoices({ ...content, tuning: { chaosCardChoices: 3 } })).toBe(3);
    expect(() => chaosChoices({ ...content, tuning: {} })).toThrow('chaosCardChoices');
  });
});

describe('alertNotes', () => {
  const all = { vibrate: true, sound: true, wakeLock: true };

  it('says nothing when every capability is there and unlocked', () => {
    expect(alertNotes(all, { sound: true, wakeLock: true })).toEqual([]);
  });

  it('says alerts are off until the tap, before the unlock', () => {
    expect(alertNotes(all, null)).toEqual([expect.stringContaining('Turn on alerts')]);
  });

  it('says a phone that cannot vibrate flashes instead', () => {
    expect(alertNotes({ ...all, vibrate: false }, { sound: true, wakeLock: true })).toEqual([
      expect.stringContaining('flashes the screen'),
    ]);
  });

  it('says what the browser refused after the unlock', () => {
    expect(alertNotes(all, { sound: false, wakeLock: false })).toEqual([
      expect.stringContaining('no jingle'),
      expect.stringContaining('lock its screen'),
    ]);
  });
});

describe('the finale card', () => {
  const finale = (phase: PublicSnapshot['phase'], readiness: number): PublicSnapshot => ({
    version: 1,
    phase,
    date: 24,
    readiness,
    ghost: 10,
    lastDisaster: null,
    wishes: [],
    playerCount: 0,
    leaderboard: ['a', 'b', 'c', 'd'].map((id, i) => ({
      playerId: id,
      elfName: `Elf ${id}`,
      chaos: 10 - i,
    })),
  });
  const withSaved: PhoneContent = {
    ...content,
    tuning: { ...content.tuning, savedReadinessPercent: 90, justSavedReadinessPercent: 70 },
  };

  it('is absent before the finale', () => {
    expect(phoneFinale(withSaved, null)).toBeNull();
    expect(phoneFinale(withSaved, finale('christmasEve', 95))).toBeNull();
  });

  it('is saved at the Readiness the engine saves Christmas at, and cancelled below it', () => {
    expect(phoneFinale(withSaved, finale('finale', 90))).toMatchObject({
      saved: true,
      percent: 90,
    });
    expect(phoneFinale(withSaved, finale('finale', 89.6))).toMatchObject({
      saved: true,
      outcome: 'justSaved',
      percent: 90,
    });
    expect(phoneFinale(withSaved, finale('finale', 70))).toMatchObject({ outcome: 'justSaved' });
    expect(phoneFinale(withSaved, finale('finale', 69.9))).toMatchObject({
      saved: false,
      outcome: 'cancelled',
    });
  });

  it("takes the host's own ending and its reason when the snapshot has one", () => {
    const snapshot = {
      ...finale('finale', 85),
      ending: {
        outcome: 'justSaved' as const,
        why: 'Blitzen never came home, so the sleigh flew light.',
      },
    };
    expect(phoneFinale(withSaved, snapshot)).toMatchObject({
      outcome: 'justSaved',
      why: 'Blitzen never came home, so the sleigh flew light.',
    });
  });

  it('lists only players whose card cost points', () => {
    const snapshot = {
      ...finale('finale', 50),
      leaderboard: [{ playerId: 'x', elfName: 'Helper', chaos: 0, helps: 4 }],
    };
    expect(phoneFinale(withSaved, snapshot)?.chaos).toEqual([]);
  });

  it('lists the first few chaos agents, best first', () => {
    const card = phoneFinale(withSaved, finale('finale', 50));
    expect(card?.chaos.map((entry) => entry.playerId)).toEqual(
      ['a', 'b', 'c'].slice(0, PHONE_CHAOS_SHOWN),
    );
  });

  it('says so when the workshop has no saved-Readiness number', () => {
    expect(() => phoneFinale(content, finale('finale', 50))).toThrow(/savedReadinessPercent/);
  });
});

describe('the link to the code', () => {
  it('is an https address, or nothing', () => {
    expect(sourceLink('https://code.example/x')).toBe('https://code.example/x');
    for (const bad of [null, undefined, '', 'http://code.example', 'javascript:alert(1)']) {
      expect(sourceLink(bad)).toBeNull();
    }
  });
});

describe('the disaster a card caused', () => {
  it('is the disaster that struck after the card was played, by its name', () => {
    expect(causedDisaster(content, null, 'blizzard')).toBe('Blizzard');
    expect(causedDisaster(content, 'elfFlu', 'blizzard')).toBe('Blizzard');
  });

  it('is nothing until one strikes: none yet, or the one that stood already', () => {
    expect(causedDisaster(content, null, null)).toBeNull();
    expect(causedDisaster(content, 'blizzard', 'blizzard')).toBeNull();
  });

  it('is nothing for an id the workshop does not know, rather than a made-up name', () => {
    expect(causedDisaster(content, null, 'mystery')).toBeNull();
  });
});

describe('the HELP FIX IT screen and the chaos button', () => {
  const open = (over: Partial<OpenRound> = {}): OpenRound => ({
    id: 'r1',
    disaster: 'blizzard',
    openedAt: 0,
    taps: 25,
    tapTarget: 100,
    deadline: 12_000,
    phase: 'helping',
    ...over,
  });
  const snap = (over: Record<string, unknown>): PublicSnapshot =>
    ({ phase: 'running', ...over }) as unknown as PublicSnapshot;

  it('names what broke, the fix label, the meter and the seconds left', () => {
    const view = helpView(content, open(), 9_500);
    expect(view.broke).toBe(content.disasters[0]?.name);
    expect(view.fix).toBe(content.disasters[0]?.fix.label);
    expect([view.percent, view.secondsLeft, view.canTap]).toEqual([25, 3, true]);
  });

  it('shows the whole window while the takeover holds the screen, then counts down from it', () => {
    // Opened at 0: 3 s of takeover, then 20 s to tap.
    const round = open({ deadline: 23_000 });
    expect(helpView(content, round, 0).secondsLeft).toBe(20);
    expect(helpView(content, round, 2_900).secondsLeft).toBe(20);
    expect(helpView(content, round, 13_000).secondsLeft).toBe(10);
    expect(helpView(content, round, 23_000).secondsLeft).toBe(0);
  });

  it('stops the tap button in the too-slow window and never counts below 0 seconds', () => {
    const view = helpView(content, open({ phase: 'tooSlow' }), 99_000);
    expect([view.canTap, view.secondsLeft]).toEqual([false, 0]);
  });

  it('ends a round with the host outcome, or what the taps show when the host does not say', () => {
    const closed = (outcome: ClosedRound['outcome']): ClosedRound => ({
      id: 'r1',
      disaster: 'blizzard',
      openedAt: 0,
      closedAt: 1,
      taps: 1,
      tapTarget: 100,
      outcome,
    });
    expect(roundEnd(open(), closed('fixedByHeadElf'), 1).headline).toContain('Head Elf');
    expect(roundEnd(open(), closed('missed'), 1).headline).toContain('Too slow');
    expect(roundEnd(open({ taps: 100 }), null, 4).headline).toContain('room fixed it');
    expect(roundEnd(open(), undefined, 4).headline).toBe('The round is over.');
    expect(roundEnd(open(), null, 1).helped).toBe('You helped with 1 tap');
    expect(roundEnd(open(), null, 13).helped).toBe('You helped with 13 taps');
    expect(roundEnd(open(), null, 0).helped).toContain('Next round, tap!');
    expect(roundEnd(open(), closed('fixedByRoom'), 1).tone).toBe('good');
    expect(roundEnd(open(), closed('fixedByHeadElf'), 1).tone).toBe('warn');
    expect(roundEnd(open(), closed('missed'), 1).tone).toBe('bad');
  });

  it('says why a card cannot be played', () => {
    const joined = true;
    const note = (s: PublicSnapshot | null, card: number | null = null) =>
      chaosButton({ snapshot: s, card, joined });
    expect(note(snap({}))).toMatchObject({ open: true });
    expect(note(snap({ chaosSlot: 'open' })).open).toBe(true);
    expect(note(snap({ round: open() })).note).toContain('round is on');
    expect(note(snap({ chaosSlot: 'slotTaken' })).note).toContain('Slot taken');
    expect(note(snap({ chaosSlot: 'calm' })).note).toContain('Calm');
    expect(note(snap({ chaosSlot: 'noneLeft' })).note).toContain('No disasters left');
    expect(note(snap({}), 1)).toEqual({ open: false, note: 'Card played' });
    expect(note(snap({ phase: 'lobby' })).open).toBe(false);
    expect(chaosButton({ snapshot: snap({}), card: null, joined: false }).open).toBe(false);
  });

  it('says the right thing in each phase, never "Opens when the show starts" after the show began', () => {
    const chaos = (phase: PublicSnapshot['phase'], card: number | null = null) =>
      chaosButton({ snapshot: snap({ phase }), card, joined: true });
    const flying = 'The sleigh is flying! Watch the big screen';
    expect(chaos('lobby').note).toBe('Opens when the show starts');
    expect(chaos('christmasEve').note).toBe(flying);
    expect(chaos('christmasEve', 1).note).toBe('Card played');
    expect(chaos('finale').note).toBe('Show over');
    expect(chaos('finale', 1).note).toBe('Show over');
    expect(wishPhaseNote(snap({ phase: 'lobby' }))).toBe('Opens when the show starts');
    expect(wishPhaseNote(snap({ phase: 'running' }))).toBeNull();
    expect(wishPhaseNote(snap({ phase: 'christmasEve' }))).toBe(flying);
    expect(wishPhaseNote(snap({ phase: 'finale' }))).toBe('Show over');
  });
});
