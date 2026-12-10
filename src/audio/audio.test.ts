import { describe, expect, it } from 'vitest';
import { GameEvent } from '../contracts';
import {
  CHORUS,
  createStageAudio,
  effectFor,
  effectTones,
  loadMuted,
  loopNotes,
  MUTE_KEY,
  type AudioEnv,
  type Effect,
} from './index';

/** A context that records what is built on it, with a clock the test moves. */
function fakeAudio(initial: 'running' | 'suspended' = 'suspended') {
  const log = { oscillators: 0, contexts: 0, closed: 0, resumed: 0 };
  const clock = { now: 0 };
  class FakeContext {
    state: 'running' | 'suspended' = initial;
    destination = { id: 'destination' };
    get currentTime(): number {
      return clock.now;
    }
    constructor() {
      log.contexts += 1;
    }
    resume(): Promise<void> {
      log.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    close(): Promise<void> {
      log.closed += 1;
      return Promise.resolve();
    }
    createGain() {
      const param = {
        value: 1,
        setValueAtTime: () => undefined,
        exponentialRampToValueAtTime: () => undefined,
      };
      return { gain: param, connect: () => undefined, disconnect: () => undefined };
    }
    createOscillator() {
      log.oscillators += 1;
      return {
        type: 'sine',
        frequency: { value: 0 },
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    }
  }
  return { Context: FakeContext as unknown as new () => AudioContext, log, clock };
}

function memory(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[MUTE_KEY, initial]]);
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function timers() {
  const pending = new Map<number, () => void>();
  let next = 1;
  return {
    pending,
    setTimeout: (run: () => void) => {
      pending.set(next, run);
      return next++;
    },
    clearTimeout: (handle: unknown) => {
      pending.delete(handle as number);
    },
  };
}

function setup(options: { muted?: string; state?: 'running' | 'suspended' } = {}) {
  const fake = fakeAudio(options.state);
  const store = memory(options.muted);
  const timer = timers();
  const env: AudioEnv = { audioContext: fake.Context, storage: store, ...timer };
  return { ...fake, store, timer, audio: createStageAudio(env) };
}

const wrapped: GameEvent = { type: 'wishWrapped', wishId: 'w1' };

describe('the melody', () => {
  it('is the Jingle Bells chorus: 64 beats, closing on a low C', () => {
    const beats = CHORUS.reduce((sum, [, length]) => sum + length, 0);
    expect(beats).toBe(64);
    expect(CHORUS.slice(0, 3).map(([pitch]) => pitch)).toEqual(['E', 'E', 'E']);
    expect(CHORUS.at(-1)).toEqual(['C', 4]);
  });

  it('lays its notes end to end at the tempo, and leaves a beat before the loop repeats', () => {
    const { notes, seconds } = loopNotes(120);
    expect(seconds).toBeCloseTo(65 * 0.5);
    expect(notes[1]?.start).toBeCloseTo(0.5);
    expect(notes[0]?.hertz).toBeCloseTo(329.63, 1);
  });
});

describe('the effects', () => {
  const effects: Effect[] = ['bells', 'alarm', 'chime'];

  it.each(effects)('%s is a handful of audible, short tones', (effect) => {
    const tones = effectTones(effect);
    expect(tones.length).toBeGreaterThan(2);
    for (const tone of tones) {
      expect(tone.hertz).toBeGreaterThan(100);
      expect(tone.gain).toBeGreaterThan(0);
      expect(tone.gain).toBeLessThanOrEqual(1);
      expect(tone.start + tone.length).toBeLessThan(2);
    }
  });

  it('gives bad news the alarm and good news a chime or bells', () => {
    const outcome = (kind: 'saved' | 'cancelled'): GameEvent => ({
      type: 'christmasOutcome',
      outcome: kind,
      delivered: 1,
      total: 2,
      readiness: 50,
    });
    expect(effectFor({ type: 'disasterStruck', disaster: 'blizzard' })).toBe('alarm');
    expect(effectFor(outcome('saved'))).toBe('chime');
    expect(effectFor(outcome('cancelled'))).toBe('alarm');
    expect(effectFor(wrapped)).toBe('bells');
    expect(effectFor({ type: 'reindeerFound', reindeerId: 'r' })).toBe('chime');
  });
});

describe('sound and the gesture', () => {
  it('makes no context and no sound until a gesture unlocks it', () => {
    const { audio, log, timer } = setup();
    audio.react(wrapped);
    expect(audio.view().status).toBe('locked');
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toBe(0);
    expect(timer.pending.size).toBe(0);
  });

  it('starts the loop on the unlock, then sounds effects', async () => {
    const { audio, log } = setup();
    await audio.unlock();
    expect(audio.view().status).toBe('on');
    expect(log.resumed).toBe(1);
    const loopOnly = log.oscillators;
    expect(loopOnly).toBe(CHORUS.length);
    audio.react(wrapped);
    expect(log.oscillators).toBeGreaterThan(loopOnly);
  });

  it('queues the next pass of the loop before the first one ends', async () => {
    const { audio, log, timer, clock } = setup();
    await audio.unlock();
    expect([...timer.pending.values()]).toHaveLength(1);
    clock.now = 20;
    [...timer.pending.values()][0]?.();
    expect(log.oscillators).toBe(CHORUS.length * 2);
  });

  it('plays a burst of the same effect once', async () => {
    const { audio, log, clock } = setup();
    await audio.unlock();
    const before = log.oscillators;
    audio.react(wrapped);
    const one = log.oscillators - before;
    audio.react(wrapped);
    expect(log.oscillators - before).toBe(one);
    clock.now += 2;
    audio.react(wrapped);
    expect(log.oscillators - before).toBe(one * 2);
  });

  it('says so when the browser cannot make sound', async () => {
    const audio = createStageAudio({ ...timers(), storage: memory() });
    await audio.unlock();
    audio.react(wrapped);
    expect(audio.view().status).toBe('unavailable');
  });

  it('stays locked when the browser will not resume the context', async () => {
    const fake = fakeAudio();
    class Stubborn extends (fake.Context as unknown as new () => { resume(): Promise<void> }) {
      override resume(): Promise<void> {
        return Promise.reject(new Error('blocked'));
      }
    }
    const audio = createStageAudio({
      audioContext: Stubborn as unknown as new () => AudioContext,
      ...timers(),
    });
    await audio.unlock();
    expect(audio.view().status).toBe('locked');
  });
});

describe('mute', () => {
  it('silences the loop and the effects at once, and unmuting brings the loop back', async () => {
    const { audio, log, timer } = setup();
    await audio.unlock();
    audio.toggleMute();
    expect(audio.view()).toMatchObject({ status: 'muted', muted: true });
    expect(timer.pending.size).toBe(0);
    const before = log.oscillators;
    audio.react(wrapped);
    expect(log.oscillators).toBe(before);
    audio.toggleMute();
    expect(audio.view().status).toBe('on');
    expect(log.oscillators).toBe(before + CHORUS.length);
  });

  it('is remembered, and a muted page stays silent after the unlock', async () => {
    const first = setup();
    first.audio.setMuted(true);
    expect(first.store.data.get(MUTE_KEY)).toBe('1');

    const second = setup({ muted: '1' });
    expect(second.audio.view().muted).toBe(true);
    await second.audio.unlock();
    second.audio.react(wrapped);
    expect(second.log.oscillators).toBe(0);
    expect(second.audio.view().status).toBe('muted');
  });

  it('tells its listeners when the view changes, and only then', () => {
    const { audio } = setup();
    let calls = 0;
    const stop = audio.subscribe(() => (calls += 1));
    audio.setMuted(false);
    expect(calls).toBe(0);
    audio.setMuted(true);
    expect(calls).toBe(1);
    stop();
    audio.setMuted(false);
    expect(calls).toBe(1);
  });

  it('says when the choice cannot be remembered', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadMuted(throwing)).toEqual({ muted: false, ok: false });
    expect(loadMuted(undefined).ok).toBe(false);
    const audio = createStageAudio({ ...timers(), storage: throwing });
    expect(audio.view().remembered).toBe(false);
    audio.setMuted(true);
    expect(audio.view()).toMatchObject({ muted: true, remembered: false });
    expect(loadMuted(memory('0'))).toEqual({ muted: false, ok: true });
  });
});

describe('dispose', () => {
  it('stops the loop and closes the context, and a later unlock starts afresh', async () => {
    const { audio, log, timer } = setup();
    await audio.unlock();
    audio.dispose();
    expect(timer.pending.size).toBe(0);
    expect(log.closed).toBe(1);
    expect(audio.view().status).toBe('locked');
    await audio.unlock();
    expect(log.contexts).toBe(2);
    expect(audio.view().status).toBe('on');
  });
});
