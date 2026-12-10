import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import { STATION_IDS, type GameState } from '../../contracts';
import { createGame } from '../../sim-core';
import { WORLD_PLAYER } from '../../showrunner';
import { stationSpots, walkerWishes } from './walkerWishes';

describe('the walkers’ wishes', () => {
  it('are the room’s own wishes only, with the toy’s emoji, the player’s name and the station', () => {
    const base = createGame(content, 1);
    const toy = base.content.toys[0];
    if (toy === undefined) throw new Error('no toys');
    const state: GameState = {
      ...base,
      audienceWishes: [
        {
          id: 'w1',
          playerId: 'p1',
          toyId: toy.id,
          cityId: base.content.cities[0]?.id ?? 'x',
          stage: 'building',
          station: 'electronics',
          progress: 0.3,
        },
      ],
    };
    const out = walkerWishes(state, (id) => (id === 'p1' ? 'Chris' : '?'));
    expect(out).toEqual([
      { id: 'w1', name: 'Chris', emoji: toy.emoji, stage: 'building', station: 1 },
    ]);
  });
});

describe('the walkers’ names', () => {
  const toyOf = () => {
    const base = createGame(content, 1);
    const toy = base.content.toys[0];
    if (toy === undefined) throw new Error('no toys');
    return { base, toy };
  };

  it('are the elf names of the players who made the wishes, found by the id the wish holds', () => {
    const { base, toy } = toyOf();
    const players = [
      { uid: 'phone-uid-1', elfName: 'Pip Tinsel' },
      { uid: 'phone-uid-2', elfName: 'Jingle Bo' },
    ];
    const wish = (id: string, playerId: string) => ({
      id,
      playerId,
      toyId: toy.id,
      cityId: base.content.cities[0]?.id ?? 'x',
      stage: 'building' as const,
      station: 'woodshop' as const,
      progress: 0.1,
    });
    const state: GameState = {
      ...base,
      audienceWishes: [wish('w1', 'phone-uid-2'), wish('w2', 'phone-uid-1')],
    };
    const out = walkerWishes(
      state,
      (id) => players.find((p) => p.uid === id)?.elfName ?? 'a player',
    );
    expect(out.map((w) => w.name)).toEqual(['Jingle Bo', 'Pip Tinsel']);
  });

  it('leave out the show’s own world wishes, which have no player to name', () => {
    const { base, toy } = toyOf();
    const state: GameState = {
      ...base,
      audienceWishes: [
        {
          id: 'w1',
          playerId: WORLD_PLAYER,
          toyId: toy.id,
          cityId: base.content.cities[0]?.id ?? 'x',
          stage: 'building',
          station: 'woodshop',
          progress: 0.1,
        },
      ],
    };
    expect(walkerWishes(state, () => 'a player')).toEqual([]);
  });
});

describe('the stations’ spots', () => {
  const chip = (left: number, top: number, width: number, bottom = top) => ({
    getBoundingClientRect: () => ({ left, top, width, bottom }),
  });

  it('are measured from the strip: each station’s centre, and the strip’s top edge', () => {
    const root = {
      querySelector: (selector: string) => {
        const at = STATION_IDS.findIndex((id) => selector.includes(`"${id}"`));
        return chip(at * 160, 560, 160);
      },
    } as unknown as ParentNode;
    const spots = stationSpots(root, 1280, 720);
    expect(spots?.xs[0]).toBeCloseTo(80 / 1280);
    expect(spots?.xs[5]).toBeCloseTo(880 / 1280);
    expect(spots?.laneY).toBeCloseTo(560 / 720);
  });

  it('put the walkers on the floor lane’s bottom edge when the page has one, above the strip', () => {
    const root = {
      querySelector: (selector: string) => {
        if (selector.includes('np-mc__floor')) return chip(0, 460, 1280, 548);
        const at = STATION_IDS.findIndex((id) => selector.includes(`"${id}"`));
        return chip(at * 160, 560, 160);
      },
    } as unknown as ParentNode;
    expect(stationSpots(root, 1280, 720)?.laneY).toBeCloseTo(548 / 720);
  });

  it('are none when the strip is not on the page, so no walkers are drawn', () => {
    const root = { querySelector: () => null } as unknown as ParentNode;
    expect(stationSpots(root, 1280, 720)).toBeNull();
  });
});
