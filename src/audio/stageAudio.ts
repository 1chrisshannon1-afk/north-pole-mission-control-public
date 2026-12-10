import type { GameEvent } from '../contracts';
import { effectFor, effectTones, type Effect, type Tone } from './effects';
import { loopNotes, type TimedNote } from './melody';

/** The key the mute choice is remembered under. */
export const MUTE_KEY = 'npmc.muted';

/** The part of `Storage` the mute choice uses. */
export interface MuteStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The pieces of the browser the module uses, so a test hands in fakes. */
export interface AudioEnv {
  /** Absent when the browser has no Web Audio. */
  audioContext?: new () => AudioContext;
  /** Where the mute choice is kept; absent or throwing means it is not remembered, and the screen says so. */
  storage?: MuteStore;
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

/**
 * What the sound is doing, for the screen to say:
 * - `locked`: no one has touched the page yet, and a browser plays nothing before a touch;
 * - `on`: the loop and the effects are sounding;
 * - `muted`: the choice is to be silent;
 * - `unavailable`: this browser cannot make sound.
 */
export type SoundStatus = 'locked' | 'on' | 'muted' | 'unavailable';

export interface AudioView {
  status: SoundStatus;
  muted: boolean;
  /** False when the mute choice could not be saved or read, so a reload will forget it. */
  remembered: boolean;
}

export interface StageAudio {
  view: () => AudioView;
  /** Calls `listener` whenever the view changes; returns how to stop. */
  subscribe: (listener: () => void) => () => void;
  /** Call from a user gesture: makes the audio context and, unless muted, starts the loop. Safe to repeat. */
  unlock: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  /** Sound one effect, if sound is on. */
  play: (effect: Effect) => void;
  /** Sound what an event calls for, if anything. */
  react: (event: GameEvent) => void;
  /** Stop everything and let go of the audio context. `unlock` brings sound back. */
  dispose: () => void;
}

/** Effects of one kind closer together than this are one: a burst of wishes is one jingle. */
const MIN_GAP_SECONDS = 1.2;
const LOOP_GAIN = 0.07;
/** The next pass is queued this long before the current one ends. */
const LOOKAHEAD_SECONDS = 1;

/** Reads the remembered choice; `ok` is false when storage is missing or refuses. */
export function loadMuted(storage: MuteStore | undefined): { muted: boolean; ok: boolean } {
  if (storage === undefined) return { muted: false, ok: false };
  try {
    return { muted: storage.getItem(MUTE_KEY) === '1', ok: true };
  } catch {
    return { muted: false, ok: false };
  }
}

function sound(
  context: AudioContext,
  out: AudioNode,
  tone: Pick<Tone, 'hertz' | 'length' | 'wave' | 'gain'> & { at: number },
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = tone.wave;
  oscillator.frequency.value = tone.hertz;
  gain.gain.setValueAtTime(0.0001, tone.at);
  gain.gain.exponentialRampToValueAtTime(tone.gain, tone.at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, tone.at + tone.length);
  oscillator.connect(gain);
  gain.connect(out);
  oscillator.start(tone.at);
  oscillator.stop(tone.at + tone.length + 0.02);
}

export function createStageAudio(env: AudioEnv): StageAudio {
  const first = loadMuted(env.storage);
  let muted = first.muted;
  let remembered = first.ok;
  let context: AudioContext | null = null;
  let running = false;
  let loopBus: GainNode | null = null;
  let loopTimer: unknown = null;
  let lastPlayed = new Map<Effect, number>();
  const listeners = new Set<() => void>();
  const loop = loopNotes();

  const statusOf = (): SoundStatus => {
    if (env.audioContext === undefined) return 'unavailable';
    if (muted) return 'muted';
    return running ? 'on' : 'locked';
  };
  let current: AudioView = { status: statusOf(), muted, remembered };
  const publish = (): void => {
    const next: AudioView = { status: statusOf(), muted, remembered };
    if (
      next.status === current.status &&
      next.muted === current.muted &&
      next.remembered === current.remembered
    ) {
      return;
    }
    current = next;
    listeners.forEach((listener) => {
      listener();
    });
  };

  const stopLoop = (): void => {
    if (loopTimer !== null) env.clearTimeout(loopTimer);
    loopTimer = null;
    // Notes already queued stop at once when their bus goes silent.
    if (loopBus !== null) {
      loopBus.gain.value = 0;
      loopBus.disconnect();
    }
    loopBus = null;
  };

  const queuePass = (ctx: AudioContext, bus: GainNode, from: number): void => {
    loop.notes.forEach((note: TimedNote) => {
      sound(ctx, bus, { ...note, at: from + note.start, wave: 'triangle', gain: 1 });
    });
    const waitMs = Math.max(0, (from + loop.seconds - LOOKAHEAD_SECONDS - ctx.currentTime) * 1000);
    loopTimer = env.setTimeout(() => {
      if (loopBus === bus) queuePass(ctx, bus, from + loop.seconds);
    }, waitMs);
  };

  const startLoop = (): void => {
    if (!running || muted || context === null || loopBus !== null) return;
    const bus = context.createGain();
    bus.gain.value = LOOP_GAIN;
    bus.connect(context.destination);
    loopBus = bus;
    queuePass(context, bus, context.currentTime + 0.1);
  };

  const save = (): void => {
    if (env.storage === undefined) {
      remembered = false;
      return;
    }
    try {
      env.storage.setItem(MUTE_KEY, muted ? '1' : '0');
      remembered = true;
    } catch {
      remembered = false;
    }
  };

  const audio: StageAudio = {
    view: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async unlock() {
      if (env.audioContext === undefined) return;
      try {
        context ??= new env.audioContext();
        if (context.state === 'suspended') await context.resume();
        running = context.state === 'running';
      } catch {
        running = false;
      }
      startLoop();
      publish();
    },
    setMuted(value) {
      if (value === muted) return;
      muted = value;
      save();
      if (muted) stopLoop();
      else startLoop();
      publish();
    },
    toggleMute() {
      audio.setMuted(!muted);
    },
    play(effect) {
      if (!running || muted || context === null) return;
      const now = context.currentTime;
      const last = lastPlayed.get(effect);
      if (last !== undefined && now - last < MIN_GAP_SECONDS) return;
      lastPlayed.set(effect, now);
      effectTones(effect).forEach((tone) => {
        sound(context as AudioContext, (context as AudioContext).destination, {
          ...tone,
          at: now + tone.start,
        });
      });
    },
    react(event) {
      const effect = effectFor(event);
      if (effect !== null) audio.play(effect);
    },
    dispose() {
      stopLoop();
      running = false;
      lastPlayed = new Map();
      const closing = context;
      context = null;
      if (closing !== null) void closing.close().catch(() => undefined);
      publish();
    },
  };
  return audio;
}
