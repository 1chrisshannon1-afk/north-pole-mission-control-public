import { CHAOS_TAKEOVER_MS, type GameEvent } from '../contracts';
import { createWalkers, MAX_WALKERS, type Walker, type WalkerScene } from './walkers';

// The effects model: events in, particles out. It is handed events and elapsed time and nothing
// else, so it cannot read the game (docs/architecture.md, "The engine": effects subscribe to events
// and read no state). Positions are shares of the screen, 0 to 1 across and down.

/** What the viewer chose, and what their system asks for. */
export interface FxSettings {
  /** The master switch. Off draws nothing and keeps nothing. */
  effects: boolean;
  /** The system's reduced-motion preference: nothing travels, shakes or flickers. */
  reducedMotion: boolean;
  /** Fewer, simpler effects for a weak machine. */
  lowPower: boolean;
}

export const DEFAULT_SETTINGS: FxSettings = {
  effects: true,
  reducedMotion: false,
  lowPower: false,
};

/** The most of each kind on screen at once, which is what keeps a frame cheap. */
export interface FxLimits {
  snow: number;
  confetti: number;
  /** The most walkers: the room's own wishes moving through the workshop. */
  walkers: number;
  /** Whether the screen may shake. */
  shake: boolean;
  /** The strongest a disaster flash may be, 0 to 1. */
  flash: number;
  /**
   * Whether the disaster takeover moves: the band slams in, the elf runs, the screen tilts. Without
   * it the takeover still shows, whole and still, because it is what tells the room what happened.
   */
  takeoverMotion: boolean;
  /** Whether the walkers walk. Without it they stand at their station, whole and still. */
  walkerMotion: boolean;
}

export const FULL_LIMITS: FxLimits = {
  snow: 140,
  confetti: 160,
  walkers: MAX_WALKERS,
  shake: true,
  flash: 0.5,
  takeoverMotion: true,
  walkerMotion: true,
};
export const LOW_POWER_LIMITS: FxLimits = {
  snow: 40,
  confetti: 40,
  walkers: MAX_WALKERS,
  shake: false,
  flash: 0.35,
  takeoverMotion: false,
  walkerMotion: false,
};
/** Reduced motion keeps one soft, slow tint for a disaster so it is still marked, and nothing else. */
export const REDUCED_LIMITS: FxLimits = {
  snow: 0,
  confetti: 0,
  walkers: MAX_WALKERS,
  shake: false,
  flash: 0.2,
  takeoverMotion: false,
  walkerMotion: false,
};
export const OFF_LIMITS: FxLimits = {
  snow: 0,
  confetti: 0,
  walkers: 0,
  shake: false,
  flash: 0,
  takeoverMotion: false,
  walkerMotion: false,
};

export function limitsFor(settings: FxSettings): FxLimits {
  if (!settings.effects) return OFF_LIMITS;
  if (settings.reducedMotion) return REDUCED_LIMITS;
  return settings.lowPower ? LOW_POWER_LIMITS : FULL_LIMITS;
}

export interface Flake {
  x: number;
  y: number;
  /** Radius as a share of the screen's height. */
  r: number;
  /** Fall speed, screens per second. */
  speed: number;
  phase: number;
}

export interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  turn: number;
  /** Which of the palette's confetti colours. */
  colour: number;
  age: number;
}

/** One disaster on its way to the screen, or on it. */
export interface Takeover {
  /** Counts up from 1, so a screen can tell one takeover from the next even for the same disaster. */
  id: number;
  disaster: string;
  /** The phone that played it, or null for the CHAOS button, the remote and the Grinch. */
  by: string | null;
  /** How long it stays up, from the first frame. */
  totalMs: number;
  /** How long it has left. */
  leftMs: number;
}

export interface FxView {
  flakes: readonly Flake[];
  pieces: readonly Piece[];
  walkers: readonly Walker[];
  /** The flash's strength now, 0 to 1. */
  flash: number;
  /** How far the screen is pushed, as shares of its height. */
  shake: { x: number; y: number };
  /** How hard the wind blows the snow, for a blizzard. */
  wind: number;
  /** The disaster takeover on screen now, or null. The ones behind it wait their turn. */
  takeover: Takeover | null;
  /** How many more disasters wait behind the takeover on screen. */
  takeoversWaiting: number;
}

export interface Fx {
  /** Give it one engine event. Events it has no effect for are ignored. */
  handle: (event: GameEvent) => void;
  /** Move everything on by `dtMs` of real time. */
  tick: (dtMs: number) => void;
  view: () => FxView;
  settings: () => FxSettings;
  configure: (patch: Partial<FxSettings>) => void;
  /**
   * The room's own wishes and where the stations are: the walkers follow them. Null when the strip is
   * not on screen, which shows none. Call it as often as they change; it is cheap.
   */
  setScene: (scene: WalkerScene | null) => void;
}

export interface FxOptions {
  settings?: Partial<FxSettings>;
  /** Defaults to `Math.random`. Tests hand in a seeded one. */
  random?: () => number;
}

/** Longest step the model takes at once, so a tab that was hidden does not burst on return. */
export const MAX_STEP_MS = 50;
const FLASH_MS = 700;
const FLASH_REDUCED_MS = 1500;
const SHAKE_MS = 450;
/** How long a disaster takeover holds the whole screen; the round's tap window starts after it. */
export const TAKEOVER_MS = CHAOS_TAKEOVER_MS;
/** The most disasters kept waiting for their turn; a hidden tab that comes back drops the oldest. */
export const TAKEOVER_WAITING_LIMIT = 5;
const WIND_MS = 5000;
const GRAVITY = 1.1;
/** A piece of confetti lives this long, in seconds. */
const CONFETTI_SECONDS = 2.6;

const CONFETTI_FOR: Partial<Record<GameEvent['type'], number>> = {
  wishWrapped: 6,
  giftDelivered: 3,
  cityDelivered: 14,
};
const SAVED_BURST = 80;

export function createFx(options: FxOptions = {}): Fx {
  const random = options.random ?? Math.random;
  let current: FxSettings = { ...DEFAULT_SETTINGS, ...options.settings };
  let limits = limitsFor(current);
  const flakes: Flake[] = [];
  const pieces: Piece[] = [];
  const walkers = createWalkers();
  let scene: WalkerScene | null = null;
  const shake = { x: 0, y: 0 };
  let flash = 0;
  let flashMs = FLASH_MS;
  let shakeLeft = 0;
  let windLeft = 0;

  const newFlake = (anywhere: boolean): Flake => ({
    x: random(),
    y: anywhere ? random() : -0.02,
    r: 0.002 + random() * 0.003,
    speed: 0.04 + random() * 0.06,
    phase: random() * Math.PI * 2,
  });

  const burst = (count: number, x: number, y: number, spread: number): void => {
    for (let i = 0; i < count && pieces.length < limits.confetti; i += 1) {
      const angle = -Math.PI / 2 + (random() - 0.5) * spread;
      const power = 0.35 + random() * 0.55;
      pieces.push({
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        spin: 4 + random() * 8,
        turn: random() * Math.PI * 2,
        colour: Math.floor(random() * 1000),
        age: 0,
      });
    }
  };

  const disaster = (id: string): void => {
    if (limits.flash > 0) {
      flash = limits.flash;
      flashMs = current.reducedMotion ? FLASH_REDUCED_MS : FLASH_MS;
    }
    if (limits.shake) shakeLeft = SHAKE_MS;
    if (id === 'blizzard' && limits.snow > 0) windLeft = WIND_MS;
  };

  let takeoverCount = 0;
  let takeover: Takeover | null = null;
  const takeoversWaiting: Takeover[] = [];
  const showNext = (): void => {
    takeover = takeoversWaiting.shift() ?? null;
  };
  const announce = (id: string, by: string | undefined): void => {
    takeoverCount += 1;
    takeoversWaiting.push({
      id: takeoverCount,
      disaster: id,
      by: by ?? null,
      totalMs: TAKEOVER_MS,
      leftMs: TAKEOVER_MS,
    });
    while (takeoversWaiting.length > TAKEOVER_WAITING_LIMIT) takeoversWaiting.shift();
    if (takeover === null) showNext();
  };

  const clear = (): void => {
    flakes.length = 0;
    pieces.length = 0;
    walkers.clear();
    shake.x = 0;
    shake.y = 0;
    flash = 0;
    shakeLeft = 0;
    windLeft = 0;
  };

  /** Drop what a lower limit no longer allows. */
  const trim = (): void => {
    flakes.length = Math.min(flakes.length, limits.snow);
    pieces.length = Math.min(pieces.length, limits.confetti);
    if (!limits.shake) {
      shakeLeft = 0;
      shake.x = 0;
      shake.y = 0;
    }
    flash = Math.min(flash, limits.flash);
  };

  const view: FxView = {
    flakes,
    pieces,
    get walkers() {
      return walkers.view();
    },
    get flash() {
      return flash;
    },
    shake,
    get wind() {
      return windLeft > 0 ? 1 : 0;
    },
    get takeover() {
      return takeover;
    },
    get takeoversWaiting() {
      return takeoversWaiting.length;
    },
  };

  return {
    handle(event) {
      switch (event.type) {
        case 'disasterStruck':
          disaster(event.disaster);
          announce(event.disaster, event.by);
          break;
        case 'christmasOutcome':
          if (event.outcome !== 'cancelled') {
            burst(SAVED_BURST, 0.3, 0.85, Math.PI);
            burst(SAVED_BURST, 0.7, 0.85, Math.PI);
          }
          break;
        default: {
          const count = CONFETTI_FOR[event.type];
          if (count !== undefined) burst(count, 0.2 + random() * 0.6, 0.9, Math.PI * 0.8);
        }
      }
    },

    tick(dtMs) {
      const ms = Math.min(Math.max(dtMs, 0), MAX_STEP_MS);
      // The takeover runs whatever the switches say: it is the news, not an effect.
      if (takeover !== null) {
        takeover.leftMs -= ms;
        if (takeover.leftMs <= 0) showNext();
      }
      if (limits === OFF_LIMITS) return;
      const s = ms / 1000;

      while (flakes.length < limits.snow) flakes.push(newFlake(true));
      const wind = windLeft > 0 ? 0.25 : 0;
      for (const f of flakes) {
        f.y += f.speed * s * (windLeft > 0 ? 3 : 1);
        f.phase += s * 1.5;
        f.x += (Math.sin(f.phase) * 0.01 + wind) * s;
        if (f.y > 1.02) Object.assign(f, newFlake(false));
        if (f.x > 1.02) f.x -= 1.04;
      }
      windLeft = Math.max(0, windLeft - ms);

      let kept = 0;
      for (const p of pieces) {
        p.age += s;
        if (p.age >= CONFETTI_SECONDS) continue;
        p.vy += GRAVITY * s;
        p.vx *= 1 - 0.8 * s;
        p.x += p.vx * s;
        p.y += p.vy * s;
        p.turn += p.spin * s;
        pieces[kept] = p;
        kept += 1;
      }
      pieces.length = kept;

      walkers.tick(ms);

      flash = Math.max(0, flash - (limits.flash * ms) / flashMs);
      if (shakeLeft > 0) {
        shakeLeft = Math.max(0, shakeLeft - ms);
        const strength = (shakeLeft / SHAKE_MS) * 0.008;
        shake.x = shakeLeft > 0 ? (random() - 0.5) * 2 * strength : 0;
        shake.y = shakeLeft > 0 ? (random() - 0.5) * 2 * strength : 0;
      }
    },

    view: () => view,
    settings: () => current,

    configure(patch) {
      current = { ...current, ...patch };
      limits = limitsFor(current);
      if (limits === OFF_LIMITS) clear();
      else trim();
      walkers.update(scene, limits.walkers, limits.walkerMotion);
    },

    setScene(next) {
      scene = next;
      walkers.update(scene, limits.walkers, limits.walkerMotion);
    },
  };
}
