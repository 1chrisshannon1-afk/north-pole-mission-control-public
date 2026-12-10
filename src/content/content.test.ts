import { describe, expect, it } from 'vitest';
import { Content, DISASTER_IDS, PART_IDS, STATION_IDS } from '../contracts';
import { composeElfName, content } from './index';
import { tuning } from './tuning';

const ids = (list: { id: string }[]): string[] => list.map((item) => item.id);

describe('the workshop content', () => {
  it('validates against its schema', () => {
    expect(Content.safeParse(content).success).toBe(true);
  });

  it('is the size the spec gives', () => {
    expect(content.toys).toHaveLength(8);
    expect(content.stations).toHaveLength(6);
    expect(content.teams).toHaveLength(8);
    expect(content.reindeer).toHaveLength(9);
    expect(content.cities.length).toBeGreaterThanOrEqual(22);
    expect(content.cities.length).toBeLessThanOrEqual(32);
    expect(content.disasters).toHaveLength(8);
  });

  it('gives every id once', () => {
    for (const list of [
      content.toys,
      content.stations,
      content.teams,
      content.reindeer,
      content.cities,
      content.disasters,
    ]) {
      expect(new Set(ids(list)).size).toBe(list.length);
    }
  });

  it('has exactly the stations and the disasters the contract names', () => {
    expect(ids(content.stations).sort()).toEqual([...STATION_IDS].sort());
    expect(ids(content.disasters).sort()).toEqual([...DISASTER_IDS].sort());
  });

  it('routes every toy only through stations that exist', () => {
    const known = new Set(ids(content.stations));
    for (const toy of content.toys) {
      for (const station of toy.route)
        expect(known.has(station), `${toy.id}: ${station}`).toBe(true);
    }
  });

  it('builds every toy only from parts that exist, and uses every part somewhere', () => {
    const known = new Set<string>(PART_IDS);
    const used = new Set<string>();
    for (const toy of content.toys) {
      const parts = Object.keys(toy.parts);
      expect(parts.length, toy.id).toBeGreaterThan(0);
      for (const part of parts) {
        expect(known.has(part), `${toy.id}: ${part}`).toBe(true);
        used.add(part);
      }
    }
    expect([...used].sort()).toEqual([...PART_IDS].sort());
  });

  it('puts every team on a station that exists, and covers every station', () => {
    const known = new Set(ids(content.stations));
    for (const team of content.teams) expect(known.has(team.station), team.id).toBe(true);
    expect(new Set(content.teams.map((team) => team.station))).toEqual(known);
  });

  it('points every disaster effect at things that exist', () => {
    const stations = new Set(ids(content.stations));
    const toys = new Set(ids(content.toys));
    const reindeer = new Set(ids(content.reindeer));
    for (const { id, effect } of content.disasters) {
      if ('station' in effect) expect(stations.has(effect.station), id).toBe(true);
      if ('toyId' in effect) expect(toys.has(effect.toyId), id).toBe(true);
      if ('reindeerId' in effect) expect(reindeer.has(effect.reindeerId), id).toBe(true);
    }
  });

  it('has a reindeer that guides through fog', () => {
    expect(content.reindeer.some((deer) => deer.guidesThroughFog)).toBe(true);
  });

  it('spreads the cities across the time zones', () => {
    const longitudes = content.cities.map((city) => city.longitude);
    expect(Math.min(...longitudes)).toBeLessThan(-150);
    expect(Math.max(...longitudes)).toBeGreaterThan(170);
    for (const region of ['americas', 'europe', 'africa', 'asia', 'oceania']) {
      expect(
        content.cities.some((city) => city.region === region),
        region,
      ).toBe(true);
    }
  });

  it('offers the audience a short list of Colorado places that fits one phone screen', () => {
    const places = content.cities.filter((city) => city.audience === true);
    expect(places.map((city) => city.name)).toEqual(
      expect.arrayContaining(['Colorado Springs', 'Denver']),
    );
    expect(places.length).toBeGreaterThanOrEqual(5);
    expect(places.length).toBeLessThanOrEqual(8);
    for (const place of places) {
      expect(place.latitude, place.id).toBeGreaterThan(37);
      expect(place.latitude, place.id).toBeLessThan(41);
      expect(place.longitude, place.id).toBeGreaterThan(-109.05);
      expect(place.longitude, place.id).toBeLessThan(-102.05);
    }
  });

  it('keeps Colorado on the route between the eastern cities and Los Angeles', () => {
    const longitude = (id: string) => content.cities.find((c) => c.id === id)?.longitude ?? NaN;
    for (const city of content.cities.filter((c) => c.audience === true)) {
      expect(city.longitude).toBeLessThan(longitude('chicago'));
      expect(city.longitude).toBeGreaterThan(longitude('losAngeles'));
    }
  });

  it('draws the disaster numbers from the tuning file', () => {
    const effect = (id: string) => content.disasters.find((card) => card.id === id)?.effect;
    expect(effect('blizzard')).toMatchObject({ days: tuning.blizzardOfflineDays });
    expect(effect('elfFlu')).toMatchObject({ fraction: tuning.elfFluFraction });
    expect(effect('toyCraze')).toMatchObject({ count: tuning.toyCrazeWishes });
    expect(effect('conveyorJam')).toMatchObject({ factor: tuning.conveyorJamFactor });
    expect(effect('ovenBreaks')).toMatchObject({ amount: tuning.ovenEnergyLoss });
  });

  it('gives every disaster one named fix that parses, and a fix for each of the eight', () => {
    expect(content.disasters).toHaveLength(8);
    for (const card of content.disasters) {
      expect(card.fix.label, card.id).toMatch(/\S/);
      expect(card.fix.actions.length, card.id).toBeGreaterThan(0);
    }
  });

  it('names the fix of each disaster as the plan does', () => {
    const fix = (id: string) => content.disasters.find((card) => card.id === id)?.fix;
    expect(fix('blizzard')).toEqual({
      label: 'Dig out the Woodshop',
      actions: [{ type: 'repair', station: 'woodshop' }],
    });
    expect(fix('glitterShortage')?.actions).toEqual([
      { type: 'reorder', part: 'paint', quantity: tuning.glitterRushQuantity },
    ]);
    expect(fix('blitzenMissing')?.actions).toEqual([
      { type: 'searchParty', reindeerId: 'blitzen' },
    ]);
    expect(fix('noseFlicker')?.actions).toEqual([{ type: 'clearFog' }]);
    expect(fix('conveyorJam')?.actions).toEqual([{ type: 'repair', station: 'wrapping' }]);
    expect(fix('toyCraze')?.actions).toEqual([
      { type: 'prioritize', toyId: 'drone' },
      ...['tinsel', 'sprinkle', 'holly', 'nutmeg'].map((teamId) => ({ type: 'overtime', teamId })),
    ]);
    const everyTeam = content.teams.map((team) => team.id);
    const teamsOf = (id: string) =>
      fix(id)?.actions.map((a) => ('teamId' in a ? a.teamId : undefined));
    expect(teamsOf('ovenBreaks')).toEqual(everyTeam);
    expect(teamsOf('elfFlu')).toEqual(everyTeam);
    expect(fix('ovenBreaks')?.actions.every((a) => a.type === 'cocoaBreak')).toBe(true);
    expect(fix('elfFlu')?.actions.every((a) => a.type === 'nurseTeam')).toBe(true);
  });

  it('holds the round numbers in the tuning file', () => {
    for (const key of [
      'roundTapTarget',
      'roundTapsPerPhone',
      'roundSeconds',
      'roundTooSlowSeconds',
      'roundCalmSeconds',
      'roundMaxDisasters',
    ] as const) {
      expect(tuning[key], key).toBeGreaterThan(0);
    }
    expect(tuning.roundMaxDisasters).toBe(5);
    expect(tuning.roundSeconds).toBe(20);
  });

  it('paces a show of five rounds at 6 to 8 minutes at 1x', () => {
    const days = tuning.christmasEveDay - tuning.firstDay;
    const clockSeconds = days * tuning.secondsPerDay;
    // The clock stops while a round is open: a quick one (takeover and about 12 s of taps) to the
    // slowest (takeover, the whole tap window, the too-slow window).
    const quick = 3 + 12;
    const slow = 3 + tuning.roundSeconds + tuning.roundTooSlowSeconds;
    const rounds = tuning.roundMaxDisasters;
    expect(clockSeconds + rounds * quick).toBeGreaterThanOrEqual(6 * 60);
    expect(clockSeconds + rounds * slow).toBeLessThanOrEqual(8 * 60);
    // Seconds per in-game day at 1x, as the PR and the runbook say it.
    expect(tuning.secondsPerDay).toBe(14);
  });

  it('exposes the tuning file as the content tuning', () => {
    expect(content.tuning).toEqual(tuning);
  });
});

describe('elf names', () => {
  const { first, second } = content.elfNames;

  it('have no repeats and no spaces inside a part', () => {
    expect(new Set(first).size).toBe(first.length);
    expect(new Set(second).size).toBe(second.length);
    for (const word of [...first, ...second]) expect(word).toMatch(/^\S+$/);
  });

  it('come only from the lists, for every pair of picks', () => {
    for (let a = 0; a < first.length; a += 1) {
      for (let b = 0; b < second.length; b += 1) {
        expect(composeElfName(content.elfNames, a, b)).toBe([first[a], second[b]].join(' '));
      }
    }
  });

  it('come only from the lists for any pick, negative or past the end', () => {
    for (const pick of [-1, -13, 0, 11, 12, 1000, 7.9]) {
      const [one, two, ...rest] = composeElfName(content.elfNames, pick, -pick).split(' ');
      expect(rest).toEqual([]);
      expect(first).toContain(one);
      expect(second).toContain(two);
    }
  });
});
