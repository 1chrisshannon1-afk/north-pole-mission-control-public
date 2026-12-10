// @vitest-environment happy-dom
// The presenter's remote against a real stage: the stage opens a room, the K key shows the remote's
// link, the remote opens that link, and the show is driven from the remote and from the keyboard.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MUTE_KEY } from './audio';
import { content } from './content';
import { parseDirectorLink } from './contracts';
import { createLocalRoomService, type RoomService } from './room';
import { RemoteScreen } from './screens/remote';
import { StageScreen, stagePage as stageReload } from './screens/stage';
import { CHECKPOINT_KEY } from './showrunner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A whole show is played in these tests, stepped by fake timers. A busy machine (the commit hook runs
// the full suite) can take longer than the default 5 s; a test that times out leaves a stage behind.
// The golden path plays through the 20 seconds of calm before a round, which a loaded machine plays slowly.
vi.setConfig({ testTimeout: 90_000 });

/** A room service whose channels deliver at once, so a stage and a remote in one test hear each other. */
function fakeRoomService(roomId: string): { service: RoomService } {
  const channels = new Map<string, Set<FakeChannel>>();
  class FakeChannel {
    onmessage: ((event: MessageEvent) => void) | null = null;
    constructor(readonly name: string) {
      const peers = channels.get(name) ?? new Set<FakeChannel>();
      peers.add(this);
      channels.set(name, peers);
    }
    postMessage(data: unknown): void {
      for (const peer of [...(channels.get(this.name) ?? [])]) {
        if (peer !== this) peer.onmessage?.({ data } as MessageEvent);
      }
    }
    close(): void {
      channels.get(this.name)?.delete(this);
    }
  }
  return {
    service: createLocalRoomService({
      newRoomId: () => roomId,
      channel: (name) => new FakeChannel(name) as unknown as BroadcastChannel,
    }),
  };
}

/** The sleigh's flight, which the phones see end as the finale: a city every `flightSecondsPerCity`. */
const FLIGHT_MS =
  Math.ceil(content.cities.length * 1000 * (content.tuning['flightSecondsPerCity'] ?? 2)) + 2000;

const disasters = content.disasters.map(({ id, name }) => ({ id, name }));
const flush = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

let stagePage: HTMLElement;
let remotePage: HTMLElement;
let stageRoot: Root;
let remoteRoot: Root | null;
let rooms: ReturnType<typeof fakeRoomService>;

beforeEach(async () => {
  vi.useFakeTimers();
  window.localStorage.clear();
  rooms = fakeRoomService('ABCD');
  stagePage = document.createElement('div');
  remotePage = document.createElement('div');
  document.body.append(stagePage, remotePage);
  stageRoot = createRoot(stagePage);
  remoteRoot = null;
  act(() => {
    stageRoot.render(<StageScreen service={rooms.service} />);
  });
  await flush();
});
afterEach(() => {
  act(() => {
    remoteRoot?.unmount();
    stageRoot.unmount();
  });
  stagePage.remove();
  remotePage.remove();
  window.localStorage.clear();
  vi.useRealTimers();
});

const keyDown = (key: string, shift = false) => {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: shift, bubbles: true }));
  });
};

/** The link the stage shows when the presenter presses K. */
function pairingLink(): { roomId: string | null; key: string | null } {
  keyDown('k');
  const shown = stagePage.querySelector('aside[aria-label="Remote link"] code')?.textContent;
  keyDown('k');
  if (shown === undefined) throw new Error('the stage showed no remote link');
  const url = new URL(shown);
  return parseDirectorLink(url.search, url.hash);
}

async function openRemote(link: { roomId: string | null; key: string | null }) {
  remoteRoot = createRoot(remotePage);
  act(() => {
    remoteRoot?.render(
      <RemoteScreen
        service={rooms.service}
        roomId={link.roomId}
        remoteKey={link.key}
        disasters={disasters}
      />,
    );
  });
  await flush();
}

const button = (label: string): HTMLButtonElement => {
  const found = [...remotePage.querySelectorAll('button')].find((b) =>
    b.textContent.includes(label),
  );
  if (found === undefined) throw new Error(`no button "${label}" on the remote`);
  return found;
};
const tap = async (label: string, ms = 0) => {
  act(() => {
    button(label).click();
  });
  await flush(ms);
};
const stageText = () => stagePage.textContent;
const inLobby = () => stagePage.querySelector('.np-lobby') !== null;

describe('the stage’s remote link', () => {
  it('is hidden until K, carries the key in the fragment only, and hides again on the second K', () => {
    expect(stagePage.querySelector('aside[aria-label="Remote link"]')).toBeNull();
    keyDown('k');
    const shown =
      stagePage.querySelector('aside[aria-label="Remote link"] code')?.textContent ?? '';
    const url = new URL(shown);
    expect(url.pathname).toBe('/director');
    expect(url.search).toBe('?room=ABCD');
    expect(url.hash).toMatch(/^#key=.+/);
    expect(shown.split('#')[0]).not.toContain(url.hash.slice(5));
    keyDown('k');
    expect(stagePage.querySelector('aside[aria-label="Remote link"]')).toBeNull();
  });
});

describe('the golden path from the phone', () => {
  it('starts, plays a disaster, asks the Head Elf, approves, jumps, launches and mutes', async () => {
    const link = pairingLink();
    expect(link.key).not.toBeNull();
    await openRemote(link);
    expect(remotePage.textContent).toContain('Live with the stage');
    expect(remotePage.textContent).toContain('Lobby: waiting to start');
    expect(button('Launch the sleigh').disabled).toBe(true);

    await tap('Start');
    expect(inLobby()).toBe(false);
    expect(remotePage.textContent).toContain('Running');
    expect(remotePage.textContent).toContain('Readiness');
    expect(remotePage.querySelector('[aria-label="Christmas Readiness"]')?.textContent).toMatch(
      /^\d+%$/,
    );

    await tap('Play the disaster', 21_000);
    expect(stageText()).toContain('Blizzard');

    await tap('Ask the Head Elf for advice', 1000);
    expect(stagePage.querySelector('.np-head')).not.toBeNull();

    await tap('Mute');
    expect(window.localStorage.getItem(MUTE_KEY)).toBe('1');
    await tap('Unmute');
    expect(window.localStorage.getItem(MUTE_KEY)).toBe('0');

    await tap('Jump to Christmas Eve');
    expect(remotePage.textContent).toContain('Christmas Eve: ready to launch');
    expect(stageText()).toContain('LAUNCH THE SLEIGH');

    await tap('Launch the sleigh');
    expect(stageText()).not.toContain('LAUNCH THE SLEIGH');
    await flush(FLIGHT_MS);
    expect(remotePage.textContent).toContain('Finale');
  });

  it('asks for a second tap before it resets, then starts a new show with no save', async () => {
    const reload = vi.spyOn(stageReload, 'reload').mockImplementation(() => {});
    await openRemote(pairingLink());
    await tap('Reset the show');
    expect(button('Tap again').textContent).toContain('Tap again');
    expect(reload).not.toHaveBeenCalled();
    await tap('Tap again');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(CHECKPOINT_KEY)).toBeNull();
    reload.mockRestore();
  });
});

describe('a remote without the key', () => {
  it('shows no controls and sends nothing when its link has no key', async () => {
    await openRemote({ roomId: 'ABCD', key: null });
    expect(remotePage.querySelectorAll('button')).toHaveLength(0);
    expect(remotePage.querySelector('[role="alert"]')?.textContent).toContain('no key');
    expect(inLobby()).toBe(true);
  });

  it('shows no controls when its link has no room', async () => {
    await openRemote({ roomId: null, key: 'anything' });
    expect(remotePage.querySelectorAll('button')).toHaveLength(0);
    expect(remotePage.querySelector('[role="alert"]')?.textContent).toContain('no room');
  });

  it('is ignored by the stage when it sends commands under a key that is not the stage’s', async () => {
    await openRemote({ roomId: 'ABCD', key: 'guessed-key' });
    expect(remotePage.textContent).toContain('Live with the stage');
    await tap('Start');
    expect(inLobby()).toBe(true);
    // The right key, on the same stage, is obeyed: the guess was refused for its key alone.
    act(() => {
      remoteRoot?.unmount();
    });
    remoteRoot = null;
    await openRemote(pairingLink());
    await tap('Start');
    expect(inLobby()).toBe(false);
  });
});

describe('the stage’s keyboard', () => {
  it('sends the remote’s commands: start, speed, pause, disaster, jump and launch', async () => {
    const link = pairingLink();
    await openRemote(link);
    keyDown('p');
    expect(inLobby()).toBe(true);
    keyDown(' ');
    expect(inLobby()).toBe(false);

    keyDown('3');
    keyDown('c');
    await flush(2000);
    expect(stageText()).toMatch(/Blizzard|flu|Glitter|Blitzen|nose|craze|jam|oven/i);

    keyDown('e');
    await flush();
    expect(remotePage.textContent).toContain('Christmas Eve: ready to launch');
    expect(stageText()).toContain('LAUNCH THE SLEIGH');
    keyDown('l');
    await flush();
    expect(stageText()).not.toContain('LAUNCH THE SLEIGH');
    await flush(FLIGHT_MS);
    expect(remotePage.textContent).toContain('Finale');
  });

  it('opens the Head Elf from H, and starts a new show on Shift+R', async () => {
    keyDown('Enter');
    keyDown('h');
    await flush(1000);
    expect(stagePage.querySelector('.np-head')).not.toBeNull();
    const reload = vi.spyOn(stageReload, 'reload').mockImplementation(() => {});
    keyDown('r');
    expect(reload).not.toHaveBeenCalled();
    keyDown('r', true);
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
    reload.mockRestore();
  });

  it('leaves keys alone while a field has focus, and when a modifier is held', () => {
    const input = document.createElement('input');
    stagePage.append(input);
    input.focus();
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    expect(inLobby()).toBe(true);
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', ctrlKey: true, bubbles: true }),
      );
    });
    expect(inLobby()).toBe(true);
  });
});
