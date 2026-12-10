import type { DisasterId, GameState, RemoteBody } from '../../contracts';

/** What a shortcut needs to know about the show to pick its command. */
export interface ShortcutContext {
  phase: GameState['phase'];
  paused: boolean;
  /** The card CHAOS plays: drawn from the deck, or null when the deck is empty. */
  disaster: DisasterId | null;
  /** True while a disaster round is open; with none open F opens the Head Elf panel instead. */
  roundOpen?: boolean;
}

/** One key on the stage laptop. It sends the command the remote's button sends, through the same door. */
export interface Shortcut {
  /** What the runbook prints. */
  keys: string;
  /** `KeyboardEvent.key`, lower case, except a space. */
  key: string;
  /** True when the key needs Shift (a destructive shortcut does); false when it must not have it. */
  shift: boolean;
  /** What it does, as the runbook says it. */
  does: string;
  /** The command to send now, or null when the key has nothing to send in this state. */
  body: (context: ShortcutContext) => RemoteBody | null;
}

const only =
  (phase: GameState['phase'], body: RemoteBody) =>
  (context: ShortcutContext): RemoteBody | null =>
    context.phase === phase ? body : null;

const running = (body: RemoteBody) => only('running', body);

/** The stage's keys. The runbook's table is checked against this list by a test. */
export const SHORTCUTS: readonly Shortcut[] = [
  {
    keys: 'Space',
    key: ' ',
    shift: false,
    does: 'Start the show (in the lobby)',
    body: only('lobby', { type: 'start', payload: {} }),
  },
  {
    keys: 'Enter',
    key: 'enter',
    shift: false,
    does: 'Start the show (in the lobby)',
    body: only('lobby', { type: 'start', payload: {} }),
  },
  {
    keys: 'P',
    key: 'p',
    shift: false,
    does: 'Pause, or resume',
    body: (c) => (c.phase === 'running' ? { type: 'pause', payload: { paused: !c.paused } } : null),
  },
  {
    keys: '1',
    key: '1',
    shift: false,
    does: 'Speed 1×',
    body: running({ type: 'setSpeed', payload: { speed: 1 } }),
  },
  {
    keys: '2',
    key: '2',
    shift: false,
    does: 'Speed 10×',
    body: running({ type: 'setSpeed', payload: { speed: 10 } }),
  },
  {
    keys: '3',
    key: '3',
    shift: false,
    does: 'Speed 60×',
    body: running({ type: 'setSpeed', payload: { speed: 60 } }),
  },
  {
    keys: 'C',
    key: 'c',
    shift: false,
    does: 'Play a disaster (CHAOS)',
    body: (c) =>
      c.phase === 'running' && c.disaster !== null
        ? { type: 'playDisaster', payload: { disaster: c.disaster } }
        : null,
  },
  {
    keys: 'H',
    key: 'h',
    shift: false,
    does: 'Ask the Head Elf for a plan',
    body: running({ type: 'askHeadElf', payload: {} }),
  },
  {
    keys: 'A',
    key: 'a',
    shift: false,
    does: 'Accept the Head Elf’s plan: the room’s taps carry it out',
    body: running({ type: 'approvePlan', payload: {} }),
  },
  {
    keys: 'E',
    key: 'e',
    shift: false,
    does: 'Jump to Christmas Eve',
    body: running({ type: 'jumpToChristmasEve', payload: {} }),
  },
  {
    keys: 'L',
    key: 'l',
    shift: false,
    does: 'Launch the sleigh',
    body: only('christmasEve', { type: 'launch', payload: {} }),
  },
  {
    keys: 'D',
    key: 'd',
    shift: false,
    does: 'Show the do-nothing ending',
    body: only('finale', { type: 'showDoNothing', payload: {} }),
  },
  {
    keys: 'R',
    key: 'r',
    shift: false,
    does: 'Rewind',
    body: only('finale', { type: 'rewind', payload: {} }),
  },
  {
    keys: 'Shift+R',
    key: 'r',
    shift: true,
    does: 'Reset the show',
    body: () => ({ type: 'reset', payload: {} }),
  },
];

/** The key that shows the remote's link and code. */
export const PAIR_KEY = 'k';

/** Shortcuts that are not commands: they open something on the stage. */
export const STAGE_KEYS = [
  {
    keys: 'F',
    key: 'f',
    does: 'Open the Head Elf panel (it fixes nothing)',
  },
  {
    keys: 'M',
    key: 'm',
    does: 'Mute, or unmute the sound (the sound control’s own key)',
  },
  {
    keys: 'K',
    key: PAIR_KEY,
    does: 'Show or hide the remote’s link and code (keep it off the projector)',
  },
] as const;

/** The shortcut a key press names, or null. */
export function shortcutFor(event: { key: string; shiftKey: boolean }): Shortcut | null {
  const key = event.key.toLowerCase();
  return SHORTCUTS.find((s) => s.key === key && s.shift === event.shiftKey) ?? null;
}
