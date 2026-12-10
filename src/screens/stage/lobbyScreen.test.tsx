// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEnv } from '../../audio';
import { content } from '../../content';
import { PLAYER_NAME_MAX, type Command, type PlayerRecord } from '../../contracts';
import type { RoomService } from '../../room';
import { qrModules } from '../../ui-kit';
import { fakeRoomService } from './fakeRoom';
import { joinUrl, NAMES_SHOWN, withPlayer } from './lobbyModel';
import { Lobby } from './Lobby';
import { PROBLEM_MS } from './useStageRoom';
import { lobbyCss } from './lobbyCss';
import { StageScreen } from './StageScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORIGIN = 'https://stage.example.test';
const KEY = 'the-remote-key';
const { first, second } = content.elfNames;
const word = (list: readonly string[], i: number): string => list[i] ?? '';
const elf = (i: number): string =>
  `${word(first, i % first.length)} ${word(second, Math.floor(i / first.length))}`;

describe('the join link', () => {
  it('is this site’s join page, with the room’s code when there is one', () => {
    expect(joinUrl(ORIGIN)).toBe(`${ORIGIN}/join`);
    expect(joinUrl(ORIGIN, 'ABCD')).toBe(`${ORIGIN}/join?room=ABCD`);
  });
});

describe('the lobby roster', () => {
  it('counts a phone that joins twice once', () => {
    const one = { uid: 'a', elfName: elf(0) };
    const roster = withPlayer(withPlayer([], one), { ...one });
    expect(roster).toEqual([one]);
  });
});

/** A browser audio that is ready at once, so the first key press unlocks it within the press. */
function runningAudio(): AudioEnv {
  const param = {
    value: 1,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  };
  class FakeContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume = () => Promise.resolve();
    close = () => Promise.resolve();
    createGain = () => ({
      gain: { ...param },
      connect: () => undefined,
      disconnect: () => undefined,
    });
    createOscillator = () => ({
      type: '',
      frequency: { value: 0 },
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    });
  }
  return {
    audioContext: FakeContext as unknown as new () => AudioContext,
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  };
}

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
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
  vi.useRealTimers();
});

describe('the lobby screen', () => {
  const link = `${ORIGIN}/join?room=ABCD`;
  const render = (
    players: { uid: string; elfName: string }[],
    room = { status: 'open', roomId: 'ABCD' } as const,
  ) => {
    act(() => {
      root.render(<Lobby joinUrl={link} room={room} players={players} />);
    });
  };

  it('draws a large code for the room’s link, the room’s code and a count', () => {
    render([]);
    const code = page.querySelector('svg[role="img"]');
    expect(code?.getAttribute('aria-label')).toBe(`QR code to join: ${link}`);
    // The drawn code is the link's own: one dark module per `true`.
    const dark = qrModules(link).flat().filter(Boolean).length;
    expect(code?.querySelector('path')?.getAttribute('d')?.split('M').length).toBe(dark + 1);
    expect(page.textContent).toContain('ABCD');
    expect(page.textContent).toContain('0elves have joined');
    expect(page.textContent).toContain('Waiting for the first elf');
  });

  it('lists the elves newest first, and says how many more there are past the limit', () => {
    const players = Array.from({ length: NAMES_SHOWN + 3 }, (_, i) => ({
      uid: `u${String(i)}`,
      elfName: elf(i),
    }));
    render(players);
    const names = [...page.querySelectorAll('.np-lobby__name')].map((n) => n.textContent);
    expect(names).toHaveLength(NAMES_SHOWN);
    expect(names[0]).toBe(elf(NAMES_SHOWN + 2));
    expect(page.textContent).toContain('+ 3 more');
    expect(page.textContent).toContain(`${String(NAMES_SHOWN + 3)}elves have joined`);
  });

  it('says when the room is opening, and when it could not be opened and why', () => {
    render([], { status: 'opening' } as never);
    expect(page.querySelector('svg')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent).toContain('Opening the room');
    render([], { status: 'failed', problem: 'No network.' } as never);
    expect(page.querySelector('svg')).toBeNull();
    expect(page.querySelector('[role="alert"]')?.textContent).toMatch(
      /no phone can join.*No network\./,
    );
  });
});

describe('the stage opens in the lobby', () => {
  async function mountStage(service: RoomService) {
    await act(async () => {
      root.render(
        <StrictMode>
          <StageScreen service={service} />
        </StrictMode>,
      );
      await Promise.resolve();
    });
  }
  const press = (key: string) => {
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    });
  };
  const text = () => page.textContent;

  it('shows the room’s code and no Mission Control, and the clock does not run', async () => {
    const { service } = fakeRoomService();
    await mountStage(service);
    expect(page.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      `QR code to join: ${window.location.origin}/join?room=ABCD`,
    );
    expect(text()).not.toContain('NORTH POLE MISSION CONTROL'.concat(' ', 'Dec'));
    expect(page.querySelector('.np-mc')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(page.querySelector('.np-mc')).toBeNull();
  });

  it('shows an elf’s name within two seconds of the phone joining, once, and counts it', async () => {
    const { service } = fakeRoomService();
    await mountStage(service);
    const phone = await service.join('ABCD');
    await act(async () => {
      await phone.join({ uid: 'p1', elfName: elf(5) });
      await phone.join({ uid: 'p1', elfName: elf(5) });
      vi.advanceTimersByTime(2_000);
    });
    expect([...page.querySelectorAll('.np-lobby__name')].map((n) => n.textContent)).toEqual([
      elf(5),
    ]);
    expect(text()).toContain('1elf has joined');
    phone.close();
  });

  it('shows a name the player typed, as the phone sent it', async () => {
    const { service } = fakeRoomService();
    await mountStage(service);
    const phone = await service.join('ABCD');
    await act(async () => {
      await phone.join({ uid: 'p1', elfName: 'Holly' });
      vi.advanceTimersByTime(2_000);
    });
    expect([...page.querySelectorAll('.np-lobby__name')].map((n) => n.textContent)).toEqual([
      'Holly',
    ]);
    expect(page.querySelector('[role="alert"]')).toBeNull();
    phone.close();
  });

  it('clears a refusal after a few seconds, and says it again when it happens again', async () => {
    // The room parses a name before it gets here, so the stage's own check is reached by handing it a
    // record the room did not parse.
    const { service } = fakeRoomService();
    let deliver: (player: PlayerRecord) => void = () => undefined;
    const spying: RoomService = {
      join: (code) => service.join(code),
      create: async () => {
        const room = await service.create();
        return {
          ...room,
          onPlayer: (handler) => {
            deliver = handler;
            return room.onPlayer(handler);
          },
        };
      },
    };
    await mountStage(spying);
    const refuse = () => {
      act(() => {
        deliver({ uid: 'p1', elfName: 'x'.repeat(PLAYER_NAME_MAX + 1) });
      });
    };
    refuse();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'a name the room does not keep',
    );
    act(() => {
      vi.advanceTimersByTime(PROBLEM_MS - 1);
    });
    expect(page.querySelector('[role="alert"]')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(page.querySelector('[role="alert"]')).toBeNull();
    refuse();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'a name the room does not keep',
    );
  });

  it('keeps room under the hint for the foot, where the sound pill and the offline notice sit', () => {
    expect(lobbyCss()).toMatch(
      /\.np-lobby \{[^}]*padding-bottom: calc\(var\(--np-size-stageFoot\)/,
    );
  });

  it('draws the joined names at the stage body size, readable at 10 m', () => {
    expect(lobbyCss()).toMatch(/\.np-lobby__name \{[^}]*font-size: var\(--np-text-stageBody\)/);
  });

  it('keeps one key listener through the re-render the first key press causes', async () => {
    // The first press unlocks the sound, which re-renders the stage. A listener taken off and put back
    // during that press never hears it, and the show would not start until the second.
    const { service } = fakeRoomService();
    const added: EventListenerOrEventListenerObject[] = [];
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    await act(async () => {
      root.render(<StageScreen service={service} audioEnv={() => runningAudio()} />);
      await Promise.resolve();
    });
    add.mock.calls.forEach(([type, listener]) => {
      if (type === 'keydown') added.push(listener);
    });
    add.mockClear();
    remove.mockClear();
    press(' ');
    expect(page.querySelector('.np-lobby')).toBeNull();
    const churn = [...add.mock.calls, ...remove.mock.calls].filter(([type]) => type === 'keydown');
    expect(churn).toEqual([]);
    expect(added.length).toBeGreaterThanOrEqual(2);
  });

  it.each([' ', 'Enter'])(
    'starts the show on %j, and keeps a small code in the header',
    async (key) => {
      const { service } = fakeRoomService();
      await mountStage(service);
      press('a');
      expect(page.querySelector('.np-mc')).toBeNull();
      press(key);
      expect(page.querySelector('.np-lobby')).toBeNull();
      expect(text()).toContain('NORTH POLE MISSION CONTROL');
      expect(text()).toContain('Dec 1 ·');
      const small = page.querySelector('.np-mc__qr svg');
      expect(small?.getAttribute('aria-label')).toBe(
        `QR code to join: ${window.location.origin}/join?room=ABCD`,
      );
      act(() => {
        vi.advanceTimersByTime(20_000);
      });
      expect(Number(/Dec (\d+) ·/.exec(text())?.[1])).toBeGreaterThan(1);
    },
  );

  it('starts the show from the remote’s start command, and not from one with the wrong key', async () => {
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
      KEY as `${string}-${string}-${string}-${string}-${string}`,
    );
    const { service } = fakeRoomService();
    await mountStage(service);
    const remote = await service.join('ABCD');
    const start = (id: string, key: string): Command => ({
      id,
      uid: 'remote',
      ts: 1,
      type: 'start',
      key,
      payload: {},
    });
    await act(async () => {
      await remote.send(start('c1', 'a-guess'));
    });
    expect(page.querySelector('.np-lobby')).not.toBeNull();
    await act(async () => {
      await remote.send(start('c2', KEY));
    });
    expect(page.querySelector('.np-lobby')).toBeNull();
    expect(page.querySelector('.np-mc')).not.toBeNull();
    remote.close();
  });

  it('tells the phones the show has started', async () => {
    const { service } = fakeRoomService();
    await mountStage(service);
    const phone = await service.join('ABCD');
    const phases: string[] = [];
    phone.onSnapshot((s) => phases.push(s.phase));
    await act(async () => {
      await phone.join({ uid: 'p1', elfName: elf(1) });
    });
    press(' ');
    expect(phases.at(0)).toBe('lobby');
    expect(phases.at(-1)).toBe('running');
    phone.close();
  });

  it('says so when the room cannot be opened, and still starts the show', async () => {
    const service: RoomService = {
      create: () => Promise.reject(new Error('No network.')),
      join: () => Promise.reject(new Error('No network.')),
    };
    await mountStage(service);
    expect(page.querySelector('[role="alert"]')?.textContent).toMatch(
      /no phone can join.*No network\./,
    );
    press(' ');
    expect(page.querySelector('.np-mc')).not.toBeNull();
    expect(page.querySelector('[data-notice="room-failed"]')?.textContent).toContain('No network.');
  });

  it('keeps its one room when the game moves on, so a phone is never left in an old one', async () => {
    const fake = fakeRoomService();
    let created = 0;
    const service: RoomService = {
      create: () => {
        created += 1;
        return fake.service.create();
      },
      join: (roomId) => fake.service.join(roomId),
    };
    await mountStage(service);
    const opened = created;
    const phone = await fake.service.join('ABCD');
    await act(async () => {
      await phone.join({ uid: 'p1', elfName: elf(1) });
    });
    press('Enter');
    await act(async () => {
      await phone.send({
        id: 'wish-1',
        uid: 'p1',
        ts: 1,
        type: 'makeWish',
        payload: { toyId: content.toys[0]?.id ?? '', cityId: content.cities[0]?.id ?? '' },
      });
    });
    press('e');
    expect(page.querySelector('.np-mc')).not.toBeNull();
    expect(created).toBe(opened);
    phone.close();
  });

  it('closes the room when the screen leaves', async () => {
    const fake = fakeRoomService();
    await mountStage(fake.service);
    expect(fake.open()).toBe(1);
    act(() => {
      root.render(<p>gone</p>);
    });
    expect(fake.open()).toBe(0);
  });
});
