// The Head Elf panel's words, as data: the chips, what a typed question means, what an action says,
// and the plan card's badge. Pure; the panel draws what it is given.
import type {
  GameState,
  Plan,
  PlanFallbackReason,
  RecoveryAction,
  Shortfall,
} from '../../contracts';
import type { Tone } from '../../ui-kit';
import { PART_NAMES } from './recovery';

export type Intent = 'fix' | 'risk';

/** The quick questions under the prompt box. */
export const CHIPS: readonly { intent: Intent; label: string }[] = [
  { intent: 'fix', label: 'Fix it' },
  { intent: 'risk', label: 'What is our biggest risk?' },
];

/** The longest question the prompt box takes; it is matched here and never stored or sent. */
export const PROMPT_MAX = 60;

/**
 * What a typed question means, or null. The box only picks one of the chips' questions: its text is
 * never sent to the model or kept (there is no free text anywhere, ground rule 9).
 */
export function intentOf(text: string): Intent | null {
  const words = text.toLowerCase();
  if (/\bfix\b|\bhelp\b|\brecover\b|\bsave\b/.test(words)) return 'fix';
  if (/\brisk\b|\bworst\b|\bbiggest\b|\bproblem\b/.test(words)) return 'risk';
  return null;
}

export const UNKNOWN_QUESTION =
  'The Head Elf answers two questions: "Fix it" and "What is our biggest risk?"';

/** The forecast's largest shortfall in words, read from the game and never from the model. */
export function riskAnswer(state: GameState, shortfalls: readonly Shortfall[]): string {
  const top = shortfalls[0];
  if (top === undefined) return 'No risk: Readiness reaches 100% if nobody acts.';
  const lost = `${top.wishes.toLocaleString('en-US')} wishes will miss the sleigh`;
  const { stations, reindeer } = state.content;
  switch (top.kind) {
    case 'station':
      return `Biggest risk: the ${stations.find((s) => s.id === top.station)?.name ?? top.station}. ${lost}.`;
    case 'part':
      return `Biggest risk: ${PART_NAMES[top.part]} runs short. ${lost}.`;
    case 'reindeer':
      return `Biggest risk: ${reindeer.find((r) => r.id === top.reindeerId)?.name ?? top.reindeerId} is not on duty. ${lost}.`;
  }
}

/** One action as a short instruction, with the content's names. */
export function describeAction(state: GameState, action: RecoveryAction): string {
  const { teams, stations, toys, reindeer } = state.content;
  const team = (id: string) => teams.find((t) => t.id === id)?.name ?? id;
  const station = (id: string) => stations.find((s) => s.id === id)?.name ?? id;
  switch (action.type) {
    case 'assignTeam':
      return `Move ${team(action.teamId)} to ${station(action.station)}`;
    case 'cocoaBreak':
      return `Send ${team(action.teamId)} for cocoa`;
    case 'overtime':
      return `${team(action.teamId)} works late`;
    case 'reorder':
      return `Order ${String(action.quantity)} ${PART_NAMES[action.part]}`;
    case 'repair':
      return `Repair ${station(action.station)}`;
    case 'searchParty':
      return `Send a search party for ${reindeer.find((r) => r.id === action.reindeerId)?.name ?? action.reindeerId}`;
    case 'prioritize':
      return `Build ${toys.find((t) => t.id === action.toyId)?.name ?? action.toyId} first`;
    case 'nurseTeam':
      return `Hot soup for ${team(action.teamId)}`;
    case 'clearFog':
      return "Change Rudolph's bulb";
  }
}

/** The label on the plan card's decline button: it drops the plan and applies nothing. */
export const DECLINE_LABEL = 'Not now';

/** The picture beside an action on the plan card, by what the action does. */
export function actionIcon(action: RecoveryAction): string {
  switch (action.type) {
    case 'assignTeam':
      return '🔁';
    case 'cocoaBreak':
      return '☕';
    case 'overtime':
      return '⏰';
    case 'reorder':
      return '🧱';
    case 'repair':
      return '🔧';
    case 'searchParty':
      return '🔦';
    case 'prioritize':
      return '🎁';
    case 'nurseTeam':
      return '🍲';
    case 'clearFog':
      return '💡';
  }
}

/** The badge for a plan's true source: what its `source` says, nothing else. */
export function sourceBadge(source: Plan['source']): { tone: Tone; text: string } {
  return source === 'ai'
    ? { tone: 'info', text: '🤖 AI plan' }
    : { tone: 'warn', text: '📖 Backup playbook' };
}

const FALLBACK_TEXT: Record<PlanFallbackReason, string> = {
  invalid: 'The AI wrote a plan that did not match the rules.',
  actionRejected: 'One of the AI’s actions would not apply to the workshop.',
  weak: 'The AI’s plan would not recover as much as the playbook’s.',
  timeout: 'The AI took too long to answer.',
  unreachable: 'The AI could not be reached.',
};

/** Why the card shows the playbook; a plan the AI wrote needs no reason. */
export function sourceNote(
  source: Plan['source'],
  fallback: PlanFallbackReason | null,
): string | null {
  if (source === 'ai') return null;
  return fallback === null
    ? 'Written by the built-in playbook, with no AI involved.'
    : `${FALLBACK_TEXT[fallback]} The playbook wrote this plan instead.`;
}
