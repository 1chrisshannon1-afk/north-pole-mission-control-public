import type { Content, GameState, Outcome } from '../contracts';
import { tuningValue } from './create';

/**
 * How the show ends at this Readiness: saved at `savedReadinessPercent` or more, saved just at
 * `justSavedReadinessPercent` or more (delivered, but some gifts late), cancelled below that.
 */
export function outcomeFor(content: Content, readiness: number): Outcome {
  if (readiness >= tuningValue(content, 'savedReadinessPercent')) return 'saved';
  return readiness >= tuningValue(content, 'justSavedReadinessPercent') ? 'justSaved' : 'cancelled';
}

const list = (names: string[]): string =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;

/**
 * The one line that says why the show ended as it did, from what happened: the reindeer that did not
 * come home, the fog, or gifts not wrapped in time. `state` is the game after the launch.
 */
export function endingReason(state: GameState, outcome: Outcome): string {
  const missing = state.reindeer
    .filter((r) => r.status === 'missing')
    .map((r) => state.content.reindeer.find((c) => c.id === r.id)?.name ?? r.id);
  if (missing.length > 0) {
    const who = list(missing);
    const lack = `${who} never came home, so the sleigh flew light`;
    if (outcome === 'saved') return `${who} never came home, but the sleigh still carried enough.`;
    return outcome === 'justSaved' ? `${lack}, and some gifts arrived late.` : `${lack}.`;
  }
  if (state.fogThreat) {
    if (outcome === 'saved') return 'Fog rolled in, but the sleigh found its way.';
    return outcome === 'justSaved'
      ? 'The fog slowed the sleigh, so some gifts arrived late.'
      : 'The fog closed the route and no reindeer could guide the sleigh through.';
  }
  if (outcome === 'saved')
    return 'Every gift was wrapped and ready, and the sleigh carried them all.';
  return outcome === 'justSaved'
    ? 'Some gifts were not wrapped in time, so they arrived late.'
    : 'Too many gifts were not wrapped in time.';
}
