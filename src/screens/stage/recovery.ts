// The hands-on recovery controls, as data: one control per recovery action, built from the game's
// own content, and the words for a refusal. Pure; the panel draws what it is given.
import {
  RecoveryAction,
  type Action,
  type GameState,
  type PartId,
  type Rejected,
  type StationId,
} from '../../contracts';
import { tuningValue } from '../../sim-core';

/** Sends one action to the game; null when it applied, or why it did not. */
export type Dispatch = (action: Action) => Rejected | null;

export interface Option {
  value: string;
  label: string;
}

export interface Field {
  name: string;
  label: string;
  options: Option[];
}

export interface Control {
  type: RecoveryAction['type'];
  title: string;
  /** What the button says. */
  submit: string;
  fields: Field[];
  /** The action for the chosen values, or null when they do not make one. */
  build(values: Record<string, string>): RecoveryAction | null;
}

export const PART_NAMES: Record<PartId, string> = {
  wood: 'Wood',
  plastic: 'Plastic',
  electronics: 'Electronics',
  fabric: 'Fabric',
  paint: 'Paint',
  wrapping: 'Wrapping',
};

/** The quantities a reorder offers: a fifth of the limit, half of it, and all of it. */
export function reorderQuantities(state: GameState): number[] {
  const max = tuningValue(state.content, 'reorderMaxQuantity');
  return [...new Set([Math.ceil(max / 5), Math.ceil(max / 2), max])];
}

const named = (list: readonly { id: string; name: string }[]): Option[] =>
  list.map((item) => ({ value: item.id, label: item.name }));

function make(
  type: RecoveryAction['type'],
  title: string,
  submit: string,
  fields: Field[],
  shape: (values: Record<string, string>) => unknown,
): Control {
  return {
    type,
    title,
    submit,
    fields,
    build(values) {
      const parsed = RecoveryAction.safeParse(shape(values));
      return parsed.success ? parsed.data : null;
    },
  };
}

/** Every recovery action, as a control. Reorder, cocoa break and the rest take the content's names. */
export function recoveryControls(state: GameState): Control[] {
  const { teams, stations, toys, reindeer } = state.content;
  const team: Field = { name: 'team', label: 'Team', options: named(teams) };
  const station: Field = { name: 'station', label: 'Station', options: named(stations) };
  const parts = (Object.keys(state.inventory) as PartId[]).map((part) => ({
    value: part,
    label: PART_NAMES[part],
  }));
  const quantity: Field = {
    name: 'quantity',
    label: 'How many',
    options: reorderQuantities(state).map((n) => ({ value: String(n), label: String(n) })),
  };
  return [
    make('assignTeam', 'Move a team', 'Move', [team, { ...station, label: 'To station' }], (v) => ({
      type: 'assignTeam',
      teamId: v['team'],
      station: v['station'],
    })),
    make('cocoaBreak', 'Cocoa break', 'Send for cocoa', [team], (v) => ({
      type: 'cocoaBreak',
      teamId: v['team'],
    })),
    make('overtime', 'Overtime', 'Work late', [team], (v) => ({
      type: 'overtime',
      teamId: v['team'],
    })),
    make(
      'reorder',
      'Reorder parts',
      'Order',
      [{ name: 'part', label: 'Part', options: parts }, quantity],
      (v) => ({ type: 'reorder', part: v['part'], quantity: Number(v['quantity']) }),
    ),
    make('repair', 'Repair a station', 'Repair', [station], (v) => ({
      type: 'repair',
      station: v['station'],
    })),
    make(
      'searchParty',
      'Search party',
      'Send out',
      [{ name: 'reindeer', label: 'Reindeer', options: named(reindeer) }],
      (v) => ({ type: 'searchParty', reindeerId: v['reindeer'] }),
    ),
    make('nurseTeam', 'Nurse a team', 'Nurse', [team], (v) => ({
      type: 'nurseTeam',
      teamId: v['team'],
    })),
    make('clearFog', "Change Rudolph's bulb", 'Change bulb', [], () => ({ type: 'clearFog' })),
    make(
      'prioritize',
      'Toy first',
      'Prioritize',
      [{ name: 'toy', label: 'Toy', options: named(toys) }],
      (v) => ({ type: 'prioritize', toyId: v['toy'] }),
    ),
  ];
}

/** The action for dragging a team onto a station. */
export function moveTeam(teamId: string, station: StationId): RecoveryAction {
  return { type: 'assignTeam', teamId, station };
}

const GENERIC: Record<Rejected['reason'], string> = {
  unknownTarget: 'the workshop has no such thing',
  notAllowedNow: 'that is not allowed right now',
  nothingToDo: 'it would change nothing',
  limitReached: 'that is over the limit',
};

/** The reason for one action's refusal that says what is wrong, where there is one to say. */
const SPECIFIC: Partial<
  Record<
    RecoveryAction['type'] | 'playDisaster' | 'launch',
    Partial<Record<Rejected['reason'], string>>
  >
> = {
  assignTeam: { nothingToDo: 'that team already works there' },
  cocoaBreak: { nothingToDo: 'that team is already resting, or is at full energy' },
  overtime: {
    notAllowedNow: 'a team on a cocoa break cannot work late',
    nothingToDo: 'that team is already on overtime',
  },
  reorder: { limitReached: 'that is more than one order can bring' },
  searchParty: { nothingToDo: 'that reindeer is not missing' },
  prioritize: { nothingToDo: 'that toy already comes first' },
  repair: { nothingToDo: 'that station is not broken' },
  nurseTeam: { nothingToDo: 'no elves of that team are out sick' },
  clearFog: { nothingToDo: 'there is no fog to clear' },
  playDisaster: { notAllowedNow: 'the show is not running' },
  launch: { notAllowedNow: 'the sleigh flies on Christmas Eve, and only once' },
};

/** "Repair a station refused: that station is not broken." */
export function refusalText(
  what: string,
  type: RecoveryAction['type'] | 'playDisaster' | 'launch',
  rejected: Rejected,
): string {
  return `${what} refused: ${SPECIFIC[type]?.[rejected.reason] ?? GENERIC[rejected.reason]}.`;
}
