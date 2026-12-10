import { Badge } from '../../ui-kit';
import { shortLine } from './roundModel';
import type { ExplanationView } from './useRoundExplanation';

const NOTE: Record<NonNullable<ExplanationView['fallback']>, string> = {
  noCredentials: 'No host sign-in, so this line is scripted.',
  timeout: 'The AI took too long, so this line is scripted.',
  unreachable: 'The AI could not be reached, so this line is scripted.',
  refused: 'The AI’s line was refused, so this line is scripted.',
};

/**
 * The Head Elf's one line for the open round: one short sentence on one line, with a badge that says who
 * wrote it. Why a line is scripted is in the badge's words and kept for screen readers.
 */
export function ExplanationLine({ view }: { view: ExplanationView }) {
  const { shown, rest } = shortLine(view.line);
  return (
    <p className="np-explain" role="status" aria-live="polite" data-source={view.source}>
      <span aria-hidden="true">🧝</span>
      <span className="np-explain__line" title={view.line}>
        {shown}
        {rest === '' ? null : <span className="np-mc__sr">{rest}</span>}
      </span>
      <Badge tone={view.source === 'ai' ? 'info' : 'warn'}>
        {view.source === 'ai' ? 'AI' : 'scripted'}
      </Badge>
      {view.fallback === null ? null : <span className="np-mc__sr"> {NOTE[view.fallback]}</span>}
    </p>
  );
}
