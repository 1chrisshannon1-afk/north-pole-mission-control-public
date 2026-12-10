import type { DisasterId, Phase, RemoteBody } from '../../contracts';

/** One button on the remote. */
export interface Control {
  id: string;
  label: string;
  body: RemoteBody;
  /** The phases in which the show can use it. The host decides in the end; this keeps the thumb off dead buttons. */
  phases: readonly Phase[] | 'any';
  variant: 'primary' | 'secondary' | 'danger';
  /** Reset throws the show away, so it takes a second tap. */
  confirm?: boolean;
}

export interface Group {
  id: string;
  title: string;
  controls: readonly Control[];
}

const RUNNING = ['running'] as const;

/** The remote's buttons, in the order of the product spec's "Remote (the presenter's phone)". */
export const GROUPS: readonly Group[] = [
  {
    id: 'show',
    title: 'The show',
    controls: [
      {
        id: 'start',
        label: 'Start',
        body: { type: 'start', payload: {} },
        phases: ['lobby'],
        variant: 'primary',
      },
      {
        id: 'pause',
        label: 'Pause',
        body: { type: 'pause', payload: { paused: true } },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'resume',
        label: 'Resume',
        body: { type: 'pause', payload: { paused: false } },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'speed1',
        label: '1×',
        body: { type: 'setSpeed', payload: { speed: 1 } },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'speed10',
        label: '10×',
        body: { type: 'setSpeed', payload: { speed: 10 } },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'speed60',
        label: '60×',
        body: { type: 'setSpeed', payload: { speed: 60 } },
        phases: RUNNING,
        variant: 'secondary',
      },
    ],
  },
  {
    id: 'elf',
    title: 'The Head Elf',
    controls: [
      {
        id: 'ask',
        label: 'Ask the Head Elf for a plan',
        body: { type: 'askHeadElf', payload: {} },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'approve',
        label: 'Accept the plan',
        body: { type: 'approvePlan', payload: {} },
        phases: RUNNING,
        variant: 'secondary',
      },
    ],
  },
  {
    id: 'finale',
    title: 'Christmas Eve',
    controls: [
      {
        id: 'jump',
        label: 'Jump to Christmas Eve',
        body: { type: 'jumpToChristmasEve', payload: {} },
        phases: RUNNING,
        variant: 'secondary',
      },
      {
        id: 'launch',
        label: 'Launch the sleigh',
        body: { type: 'launch', payload: {} },
        phases: ['christmasEve'],
        variant: 'primary',
      },
      {
        id: 'nothing',
        label: 'Show the do-nothing ending',
        body: { type: 'showDoNothing', payload: {} },
        phases: ['finale'],
        variant: 'secondary',
      },
      {
        id: 'rewind',
        label: 'Rewind',
        body: { type: 'rewind', payload: {} },
        phases: ['finale'],
        variant: 'secondary',
      },
    ],
  },
  {
    id: 'room',
    title: 'The room',
    controls: [
      {
        id: 'mute',
        label: 'Mute',
        body: { type: 'mute', payload: { muted: true } },
        phases: 'any',
        variant: 'secondary',
      },
      {
        id: 'unmute',
        label: 'Unmute',
        body: { type: 'mute', payload: { muted: false } },
        phases: 'any',
        variant: 'secondary',
      },
      {
        id: 'reset',
        label: 'Reset the show',
        body: { type: 'reset', payload: {} },
        phases: 'any',
        variant: 'danger',
        confirm: true,
      },
    ],
  },
];

/** The body that plays one disaster. */
export const disasterBody = (disaster: DisasterId): RemoteBody => ({
  type: 'playDisaster',
  payload: { disaster },
});

/** True when the show is in a phase where the control applies. Nothing is enabled before the first snapshot. */
export function usable(control: Control, phase: Phase | null): boolean {
  if (phase === null) return false;
  return control.phases === 'any' || control.phases.includes(phase);
}
