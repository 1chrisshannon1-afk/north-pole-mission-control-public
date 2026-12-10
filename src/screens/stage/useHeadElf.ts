import { useEffect, useRef, useState } from 'react';
import type { GameState, HeadElfAnswer, Shortfall } from '../../contracts';
import { intentOf, riskAnswer, UNKNOWN_QUESTION } from './headElfModel';

/** What the Head Elf panel shows. */
export type HeadElfView =
  | { status: 'idle' }
  | { status: 'thinking' }
  | { status: 'note'; text: string }
  | { status: 'plan'; answer: HeadElfAnswer }
  | { status: 'failed'; text: string };

export interface HeadElf {
  view: HeadElfView;
  /** Asks the Head Elf for a plan. Reads the game and changes nothing. */
  ask: () => void;
  /** Answers a chip or a typed question; a typed one that is no chip's says what can be asked. */
  question: (text: string) => void;
  /** Throws the answer away. Nothing was applied, so the game is as it was. */
  dismiss: () => void;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The Head Elf panel's state: an advisor. `ask` fetches a plan and keeps it until it is dismissed;
 * nothing it holds is ever applied to the game, because only the room fixes a disaster.
 */
export function useHeadElf(input: {
  state: GameState;
  readiness: number | null;
  shortfalls: readonly Shortfall[];
  askHeadElf: (() => Promise<HeadElfAnswer>) | undefined;
}): HeadElf {
  const [view, setView] = useState<HeadElfView>({ status: 'idle' });
  const latest = useRef(input);
  const generation = useRef(0);
  useEffect(() => {
    latest.current = input;
  });
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  const stop = (): number => {
    generation.current += 1;
    return generation.current;
  };

  const ask = (): void => {
    const { askHeadElf } = latest.current;
    if (askHeadElf === undefined || view.status === 'thinking') return;
    const mine = stop();
    setView({ status: 'thinking' });
    askHeadElf().then(
      (answer) => {
        if (mine === generation.current) setView({ status: 'plan', answer });
      },
      (error: unknown) => {
        if (mine === generation.current) {
          setView({ status: 'failed', text: `The Head Elf could not answer: ${reason(error)}` });
        }
      },
    );
  };

  const question = (text: string): void => {
    if (view.status === 'thinking') return;
    const intent = intentOf(text);
    if (intent === 'fix') ask();
    else {
      stop();
      setView({
        status: 'note',
        text:
          intent === 'risk'
            ? riskAnswer(latest.current.state, latest.current.shortfalls)
            : UNKNOWN_QUESTION,
      });
    }
  };

  const dismiss = (): void => {
    stop();
    setView({ status: 'idle' });
  };

  return { view, ask, question, dismiss };
}
