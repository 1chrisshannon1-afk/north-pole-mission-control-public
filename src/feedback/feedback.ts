import type { PhoneAlert } from '../contracts';

/** What this phone's browser offers. Every field is checked, never assumed from the device's name. */
export interface Capabilities {
  /** `navigator.vibrate` exists. iPhones never have it. */
  vibrate: boolean;
  /** A Web Audio context can be made. Whether the phone is silenced cannot be read. */
  sound: boolean;
  /** `navigator.wakeLock` exists. */
  wakeLock: boolean;
}

/** What an alert does on this phone. The flash is the stand-in for a vibration the phone cannot give. */
export interface AlertPlan {
  vibrate: boolean;
  jingle: boolean;
  flash: boolean;
}

/** The device matrix of docs/phone-feedback.md, as code: a phone that cannot vibrate flashes instead. */
export function planAlert(capabilities: Capabilities): AlertPlan {
  return {
    vibrate: capabilities.vibrate,
    jingle: capabilities.sound,
    flash: !capabilities.vibrate,
  };
}

/** The pieces of the browser the module uses, so a test hands in fakes and a phone hands in its own. */
export interface FeedbackEnv {
  vibrate?: (pattern: number[]) => boolean;
  audioContext?: new () => AudioContext;
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
  /** Calls `listener` whenever the page comes back to the front; returns how to stop. */
  onVisible?: (listener: () => void) => () => void;
}

export function detectCapabilities(env: FeedbackEnv): Capabilities {
  return {
    vibrate: env.vibrate !== undefined,
    sound: env.audioContext !== undefined,
    wakeLock: env.wakeLock !== undefined,
  };
}

/** What the Join tap managed. A false is shown to the player, never hidden. */
export interface Unlocked {
  sound: boolean;
  wakeLock: boolean;
}

/** What an alert actually did. */
export interface AlertOutcome {
  vibrated: boolean;
  jingled: boolean;
  flashed: boolean;
}

export interface Feedback {
  capabilities: Capabilities;
  /** Call from a tap: unlocks sound and asks to keep the screen awake. Safe to call again. */
  unlock: () => Promise<Unlocked>;
  /** Give one alert in the ways this phone can. */
  alert: (alert: PhoneAlert, options?: { silent?: boolean }) => AlertOutcome;
  /** Called with each alert that flashes; the screen draws the flash. Returns how to stop. */
  onFlash: (listener: (alert: PhoneAlert) => void) => () => void;
  /** Let the screen sleep again and stop listening. */
  release: () => void;
}

const PATTERN = { wrapped: [200], delivered: [200, 100, 200, 100, 400] } as const;
/** Note frequencies in hertz, one note each 0.15 s: a short rising pair, then a longer run. */
const NOTES = { wrapped: [659, 880], delivered: [523, 659, 784, 1047] } as const;
const NOTE_SECONDS = 0.15;

function play(context: AudioContext, notes: readonly number[]): void {
  const start = context.currentTime;
  notes.forEach((hertz, i) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = hertz;
    const at = start + i * NOTE_SECONDS;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_SECONDS);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + NOTE_SECONDS);
  });
}

export function createFeedback(env: FeedbackEnv): Feedback {
  const capabilities = detectCapabilities(env);
  const plan = planAlert(capabilities);
  const listeners = new Set<(alert: PhoneAlert) => void>();
  let context: AudioContext | null = null;
  let lock: WakeLockSentinel | null = null;
  let wanted = false;
  let stopVisible: (() => void) | null = null;

  const holdScreen = async (): Promise<boolean> => {
    if (env.wakeLock === undefined) return false;
    if (lock !== null && !lock.released) return true;
    try {
      lock = await env.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  };

  const unlockSound = async (): Promise<boolean> => {
    if (env.audioContext === undefined) return false;
    try {
      context ??= new env.audioContext();
      if (context.state === 'suspended') await context.resume();
      return context.state === 'running';
    } catch {
      return false;
    }
  };

  return {
    capabilities,
    async unlock() {
      wanted = true;
      // The browser frees a wake lock when the page is hidden, so take it again on return.
      stopVisible ??=
        env.onVisible?.(() => {
          if (wanted) void holdScreen();
        }) ?? null;
      const [sound, wakeLock] = await Promise.all([unlockSound(), holdScreen()]);
      return { sound, wakeLock };
    },
    alert(alert, options) {
      let vibrated = false;
      let jingled = false;
      if (plan.vibrate) {
        try {
          vibrated = env.vibrate?.([...PATTERN[alert.kind]]) ?? false;
        } catch {
          vibrated = false;
        }
      }
      if (
        plan.jingle &&
        options?.silent !== true &&
        context !== null &&
        context.state === 'running'
      ) {
        try {
          play(context, NOTES[alert.kind]);
          jingled = true;
        } catch {
          jingled = false;
        }
      }
      if (plan.flash) for (const listener of listeners) listener(alert);
      return { vibrated, jingled, flashed: plan.flash };
    },
    onFlash(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    release() {
      wanted = false;
      stopVisible?.();
      stopVisible = null;
      void lock?.release().catch(() => undefined);
      lock = null;
      void context?.close().catch(() => undefined);
      context = null;
    },
  };
}

/** The browser's own pieces, for the real phone. Only the ones this browser has are present. */
export function browserEnv(): FeedbackEnv {
  const env: FeedbackEnv = {
    onVisible: (listener) => {
      const on = () => {
        if (document.visibilityState === 'visible') listener();
      };
      document.addEventListener('visibilitychange', on);
      return () => {
        document.removeEventListener('visibilitychange', on);
      };
    },
  };
  if (typeof navigator !== 'undefined') {
    if (typeof navigator.vibrate === 'function') {
      env.vibrate = (pattern) => navigator.vibrate(pattern);
    }
    if ('wakeLock' in navigator) env.wakeLock = navigator.wakeLock;
  }
  const g = globalThis as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  const audio = g.AudioContext ?? g.webkitAudioContext;
  if (audio !== undefined) env.audioContext = audio;
  return env;
}
