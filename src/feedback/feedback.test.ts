import { describe, expect, it, vi } from 'vitest';
import type { PhoneAlert } from '../contracts';
import { createFeedback, detectCapabilities, planAlert, type FeedbackEnv } from './feedback';

const wrapped: PhoneAlert = { kind: 'wrapped', wishId: 'w1' };
const delivered: PhoneAlert = { kind: 'delivered', wishId: 'w1' };

/** A Web Audio context that records the notes it is asked to play. */
function fakeAudio(start: 'suspended' | 'running' = 'suspended') {
  const played: number[] = [];
  const made: FakeContext[] = [];
  class FakeContext {
    state = start;
    currentTime = 0;
    destination = {};
    constructor() {
      made.push(this);
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      this.state = 'closed' as never;
      return Promise.resolve();
    }
    createGain() {
      const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
      return { gain: param, connect: vi.fn() };
    }
    createOscillator() {
      return {
        type: '',
        frequency: {
          set value(hertz: number) {
            played.push(hertz);
          },
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }
  }
  return { ctor: FakeContext as unknown as new () => AudioContext, played, made };
}

function fakeLock() {
  const sentinel = { released: false, release: vi.fn(() => Promise.resolve()) };
  const request = vi.fn(() => Promise.resolve(sentinel as unknown as WakeLockSentinel));
  return { wakeLock: { request }, request, sentinel };
}

/** The three device kinds of docs/phone-feedback.md. */
const android = (audio = fakeAudio(), lock = fakeLock()) => ({
  env: {
    vibrate: vi.fn(() => true),
    audioContext: audio.ctor,
    wakeLock: lock.wakeLock,
  } satisfies FeedbackEnv,
  audio,
  lock,
});
const iphone = (audio = fakeAudio(), lock = fakeLock()) => ({
  env: { audioContext: audio.ctor, wakeLock: lock.wakeLock } satisfies FeedbackEnv,
  audio,
  lock,
});

describe('capability checks', () => {
  it('reads what the browser offers, field by field', () => {
    expect(detectCapabilities({})).toEqual({ vibrate: false, sound: false, wakeLock: false });
    expect(detectCapabilities(android().env)).toEqual({
      vibrate: true,
      sound: true,
      wakeLock: true,
    });
    expect(detectCapabilities(iphone().env)).toEqual({
      vibrate: false,
      sound: true,
      wakeLock: true,
    });
  });

  it('vibrates and jingles where it can vibrate, and flashes and jingles where it cannot', () => {
    expect(planAlert({ vibrate: true, sound: true, wakeLock: true })).toEqual({
      vibrate: true,
      jingle: true,
      flash: false,
    });
    expect(planAlert({ vibrate: false, sound: true, wakeLock: true })).toEqual({
      vibrate: false,
      jingle: true,
      flash: true,
    });
    expect(planAlert({ vibrate: false, sound: false, wakeLock: false })).toEqual({
      vibrate: false,
      jingle: false,
      flash: true,
    });
  });
});

describe('an Android phone', () => {
  it('vibrates and jingles after the Join tap, and does not flash', async () => {
    const { env, audio } = android();
    const feedback = createFeedback(env);
    const flashes = vi.fn();
    feedback.onFlash(flashes);
    expect(await feedback.unlock()).toEqual({ sound: true, wakeLock: true });
    expect(feedback.alert(wrapped)).toEqual({ vibrated: true, jingled: true, flashed: false });
    expect(env.vibrate).toHaveBeenCalledWith([200]);
    expect(audio.played).toEqual([659, 880]);
    expect(flashes).not.toHaveBeenCalled();
  });

  it('plays a longer jingle and a longer buzz for a delivery', async () => {
    const { env, audio } = android();
    const feedback = createFeedback(env);
    await feedback.unlock();
    feedback.alert(delivered);
    expect(env.vibrate).toHaveBeenCalledWith([200, 100, 200, 100, 400]);
    expect(audio.played).toHaveLength(4);
  });

  it('is silent, and says so, before the Join tap has unlocked sound', () => {
    const { env, audio } = android();
    const feedback = createFeedback(env);
    expect(feedback.alert(wrapped)).toEqual({ vibrated: true, jingled: false, flashed: false });
    expect(audio.played).toEqual([]);
  });
});

describe('an unsilenced iPhone', () => {
  it('flashes and jingles, and does not try to vibrate', async () => {
    const { env, audio } = iphone();
    const feedback = createFeedback(env);
    const flashes: PhoneAlert[] = [];
    feedback.onFlash((a) => flashes.push(a));
    await feedback.unlock();
    expect(feedback.alert(delivered)).toEqual({ vibrated: false, jingled: true, flashed: true });
    expect(flashes).toEqual([delivered]);
    expect(audio.played).toHaveLength(4);
  });

  it('stops flashing once the screen stops listening', () => {
    const feedback = createFeedback(iphone().env);
    const flashes = vi.fn();
    const stop = feedback.onFlash(flashes);
    stop();
    feedback.alert(wrapped);
    expect(flashes).not.toHaveBeenCalled();
  });
});

describe('a phone that offers nothing', () => {
  it('still flashes, and reports that it could unlock neither sound nor a wake lock', async () => {
    const feedback = createFeedback({});
    const flashes = vi.fn();
    feedback.onFlash(flashes);
    expect(await feedback.unlock()).toEqual({ sound: false, wakeLock: false });
    expect(feedback.alert(wrapped)).toEqual({ vibrated: false, jingled: false, flashed: true });
    expect(flashes).toHaveBeenCalledOnce();
  });
});

describe('a browser that refuses', () => {
  it('reports a wake lock the browser denies, and keeps going', async () => {
    const lock = fakeLock();
    lock.request.mockRejectedValueOnce(new Error('NotAllowedError'));
    const feedback = createFeedback(android(fakeAudio(), lock).env);
    expect(await feedback.unlock()).toEqual({ sound: true, wakeLock: false });
  });

  it('reports sound that stays suspended, and jingles nothing', async () => {
    const audio = fakeAudio();
    (audio.ctor.prototype as { resume: () => Promise<void> }).resume = () => Promise.resolve();
    const feedback = createFeedback(android(audio).env);
    expect(await feedback.unlock()).toEqual({ sound: false, wakeLock: true });
    expect(feedback.alert(wrapped).jingled).toBe(false);
  });

  it('survives a vibrate call that throws', () => {
    const env = {
      vibrate: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    const feedback = createFeedback(env);
    expect(feedback.alert(wrapped).vibrated).toBe(false);
  });
});

describe('the wake lock', () => {
  it('is asked for once, taken again when the page returns after the browser freed it, and let go on release', async () => {
    const lock = fakeLock();
    let visible: () => void = () => undefined;
    const stopWatching = vi.fn();
    const env: FeedbackEnv = {
      wakeLock: lock.wakeLock,
      onVisible: (listener) => {
        visible = listener;
        return stopWatching;
      },
    };
    const feedback = createFeedback(env);
    await feedback.unlock();
    await feedback.unlock();
    expect(lock.request).toHaveBeenCalledTimes(1);
    lock.sentinel.released = true;
    visible();
    await Promise.resolve();
    expect(lock.request).toHaveBeenCalledTimes(2);
    feedback.release();
    expect(stopWatching).toHaveBeenCalledOnce();
    expect(lock.sentinel.release).toHaveBeenCalled();
  });
});
