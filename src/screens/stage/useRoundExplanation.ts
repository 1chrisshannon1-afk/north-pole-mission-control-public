import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../contracts';
import { explainRound, scriptedLine, type Explainer, type RoundExplanation } from '../../head-elf';

/** What the explanation line shows: the line, and whether the AI is still being waited for. */
export interface ExplanationView extends RoundExplanation {
  asking: boolean;
}

/**
 * The Head Elf's line for the open round. The scripted line is there the moment the round opens; if
 * the AI answers in time its line replaces it. `before` is the readiness last seen while no round was
 * open, so the line can say what the disaster cost. Null while no round is open.
 */
export function useRoundExplanation(
  state: GameState,
  readiness: number | null,
  explainer: Explainer | undefined,
): ExplanationView | null {
  const [view, setView] = useState<{ id: string; view: ExplanationView } | null>(null);
  const calm = useRef<number | null>(null);
  const latest = useRef({ state, readiness, explainer });
  const round = state.round;
  useEffect(() => {
    latest.current = { state, readiness, explainer };
    if (round === null && readiness !== null) calm.current = readiness;
  });
  const roundId = round?.id ?? null;
  const disaster = round?.disaster ?? null;

  useEffect(() => {
    if (roundId === null || disaster === null) return undefined;
    const { state: game, readiness: now, explainer: ask } = latest.current;
    const open = (next: ExplanationView) => {
      setView({ id: roundId, view: next });
    };
    open({
      line: scriptedLine(game, disaster),
      source: 'scripted',
      fallback: ask === undefined ? 'noCredentials' : null,
      asking: ask !== undefined,
    });
    if (ask === undefined) return undefined;
    let current = true;
    const after = now ?? calm.current ?? 1;
    void explainRound(game, disaster, calm.current ?? after, after, ask).then((answer) => {
      if (current) open({ ...answer, asking: false });
    });
    return () => {
      current = false;
    };
  }, [roundId, disaster]);

  return round !== null && view?.id === round.id ? view.view : null;
}
