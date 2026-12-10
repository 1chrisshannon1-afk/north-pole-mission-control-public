import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { GameState } from '../../contracts';
import { planGain } from '../../head-elf';
import { Badge, Button } from '../../ui-kit';
import {
  actionIcon,
  CHIPS,
  DECLINE_LABEL,
  describeAction,
  PROMPT_MAX,
  sourceBadge,
  sourceNote,
} from './headElfModel';
import type { HeadElf } from './useHeadElf';
import { useVoice } from './voice';

/**
 * The H key that opens the panel lands in the box it has just focused; a key press this soon after the
 * panel opened is the opener's, not typing.
 */
const OPENING_KEY_MS = 400;

const percent = (n: number | null): string =>
  n === null ? '—' : `${String(Math.round(n * 100))}%`;

/**
 * The Head Elf: a prompt box with quick chips, a thinking state, and the plan card (its actions with a
 * reason each, a badge for its true source, and Not now). The Head Elf is an advisor: nothing on the card
 * is applied to the game, and its button says the room has to do it. Once there is a plan the card fills
 * the stage and the prompt steps aside. Native controls throughout; Escape closes the panel.
 */
export function HeadElfPanel({
  elf,
  state,
  readiness,
  canAsk,
  acceptance = 'unavailable',
  onAccept,
  onClose,
}: {
  elf: HeadElf;
  state: GameState;
  /** Readiness now, 0 to 1, or null with no forecast. */
  readiness: number | null;
  /** The plan comes only while the show is running. */
  canAsk: boolean;
  /** Whether the plan can be accepted now, so the room's taps carry it out. */
  acceptance?: PlanAcceptance;
  onAccept?: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const { view } = elf;
  const [openedAt] = useState(() => Date.now());
  const busy = view.status === 'thinking';
  const planning = view.status === 'plan';
  // The transcript lands in the prompt box, where it can be read and changed before Ask sends it.
  const voice = useVoice((text) => {
    if (box.current === null) return;
    box.current.value = text.slice(0, PROMPT_MAX);
    box.current.focus();
  });

  // Focus moves into the panel when it opens; the screen puts it back when it closes.
  // While the card is up, the prompt is not drawn: focus goes to the card, and back to the box after.
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (planning) {
      section.current
        ?.querySelector<HTMLElement>('.np-head__actions button:not(:disabled)')
        ?.focus();
      if (!section.current?.contains(document.activeElement)) section.current?.focus();
    } else {
      box.current?.focus();
    }
  }, [planning]);

  // Escape closes the panel from wherever focus is.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = box.current?.value ?? '';
    if (box.current !== null) box.current.value = '';
    elf.question(text);
  };

  return (
    <section
      ref={section}
      className="np-head"
      data-view={planning ? 'plan' : 'ask'}
      role="dialog"
      aria-label="Ask the Head Elf"
      tabIndex={-1}
    >
      <header className="np-head__top">
        <h2 className="np-head__title">🧝 HEAD ELF</h2>
        <Button variant="quiet" onClick={onClose}>
          Close (Esc)
        </Button>
      </header>
      {planning ? null : (
        <>
          <form className="np-head__ask" aria-label="Ask" onSubmit={submit}>
            <input
              ref={box}
              className="np-head__box"
              name="prompt"
              type="text"
              aria-label="Ask the Head Elf"
              placeholder="Fix it, or ask for the biggest risk"
              maxLength={PROMPT_MAX}
              onKeyDown={(event) => {
                // The H that asked for the panel must not type an "h" into the box it just focused.
                if (event.key.toLowerCase() === 'h' && Date.now() - openedAt < OPENING_KEY_MS) {
                  event.preventDefault();
                }
              }}
              autoComplete="off"
              disabled={busy}
            />
            {voice !== null ? (
              <Button variant="secondary" disabled={busy} onClick={voice.toggle}>
                {voice.status === 'listening' ? '⏹ Stop' : '🎤 Speak'}
              </Button>
            ) : null}
            <Button variant="secondary" type="submit" disabled={busy}>
              Ask
            </Button>
          </form>
          {voice?.status === 'listening' ? (
            <p className="np-head__hint" role="status">
              Listening… say “fix it”, then press Ask.
            </p>
          ) : null}
          {voice?.error != null ? (
            <p className="np-head__note" role="alert" data-tone="bad">
              {voice.error}
            </p>
          ) : null}
          <div className="np-head__chips">
            {CHIPS.map((chip) => (
              <Button
                key={chip.intent}
                variant="secondary"
                disabled={busy || (chip.intent === 'fix' && !canAsk)}
                onClick={() => {
                  elf.question(chip.label);
                }}
              >
                {chip.label}
              </Button>
            ))}
          </div>
          {!canAsk ? (
            <p className="np-head__hint">The Head Elf plans only while the show is running.</p>
          ) : null}
        </>
      )}

      {view.status === 'thinking' ? (
        <p className="np-head__thinking" role="status">
          <span className="np-head__dots" aria-hidden="true">
            ❄ ❄ ❄
          </span>{' '}
          The Head Elf is thinking…
        </p>
      ) : null}

      {view.status === 'note' ? (
        <p className="np-head__note" role="status">
          {view.text}
        </p>
      ) : null}

      {view.status === 'failed' ? (
        <p className="np-head__note" role="alert" data-tone="bad">
          {view.text}
        </p>
      ) : null}

      {view.status === 'plan' ? (
        <PlanCard
          elf={elf}
          state={state}
          readiness={readiness}
          acceptance={acceptance}
          onAccept={onAccept}
        />
      ) : null}
    </section>
  );
}

/** What the card's one button says: the plan is advice, and only the room can act on it. */
export const ROOM_ONLY_LABEL = 'Only the room can fix this: watch for the next disaster';

/**
 * Whether the plan can be accepted: there is no way to (`unavailable`), not now because no disaster it
 * was asked about is taking taps (`noRound`), now (`ready`), accepted and waiting on the room's taps
 * (`accepted`), or carried out by them (`done`).
 */
export type PlanAcceptance = 'unavailable' | 'noRound' | 'ready' | 'accepted' | 'done';

/** The card's main button, by whether the plan can be accepted. */
export const ACCEPT_LABELS: Record<PlanAcceptance, string> = {
  unavailable: ROOM_ONLY_LABEL,
  noRound: 'Ask during a disaster to accept a plan: the room’s taps carry it out',
  ready: 'Accept the plan (A): the room’s taps carry it out',
  accepted: '✓ Accepted: tap HELP FIX IT to carry it out',
  done: '✓ Carried out by the room',
};

function PlanCard({
  elf,
  state,
  readiness,
  acceptance,
  onAccept,
}: {
  elf: HeadElf;
  state: GameState;
  readiness: number | null;
  acceptance: PlanAcceptance;
  onAccept: (() => void) | undefined;
}) {
  const { view } = elf;
  if (view.status !== 'plan') return null;
  const { plan, fallback } = view.answer;
  const badge = sourceBadge(plan.source);
  const note = sourceNote(plan.source, fallback);
  // The card shows what the plan is forecast to win: Readiness now, then after its steps.
  const gain = planGain(state, plan.steps);
  const forecastAfter =
    gain === null || readiness === null ? null : Math.min(1, Math.max(0, readiness + gain / 100));
  return (
    <article
      className="np-head__card"
      aria-label="Plan card"
      data-source={plan.source}
      data-status={view.status}
    >
      <header className="np-head__card-head">
        <span className="np-head__elf" aria-hidden="true">
          🧝
        </span>
        <div className="np-head__card-heading">
          <h3 className="np-head__card-title">Head Elf’s plan</h3>
          <p className="np-head__narration">{plan.narration}</p>
        </div>
        <span className="np-head__badge" data-testid="source-badge">
          <Badge tone={badge.tone} solid>
            {badge.text}
          </Badge>
        </span>
      </header>
      {note !== null ? (
        <p className="np-head__source-note" role="status">
          {note}
        </p>
      ) : null}
      <ol className="np-head__steps">
        {plan.steps.map((step, i) => (
          <li
            key={i}
            className="np-head__step"
            data-step={acceptance === 'done' ? 'done' : 'waiting'}
          >
            <span className="np-head__mark" aria-hidden="true">
              {acceptance === 'done' ? '✅' : actionIcon(step.action)}
            </span>
            <span className="np-head__what">
              <strong>{describeAction(state, step.action)}</strong>
              <small>{step.reason}</small>
            </span>
          </li>
        ))}
      </ol>
      <div className="np-head__bottom">
        <p className="np-head__readiness" data-phase={view.status}>
          Readiness <strong className="np-head__before">{percent(readiness)}</strong> →{' '}
          <span className="np-head__ahead">
            <strong className="np-head__after" data-testid="forecast-after">
              {percent(forecastAfter)}
            </strong>{' '}
            <span className="np-head__forecast">if the room did all of it</span>
          </span>
        </p>
        <footer className="np-head__actions">
          <Button
            variant="primary"
            disabled={acceptance !== 'ready' || onAccept === undefined}
            onClick={() => onAccept?.()}
          >
            {ACCEPT_LABELS[acceptance]}
          </Button>
          <Button variant="quiet" onClick={elf.dismiss}>
            {DECLINE_LABEL}
          </Button>
        </footer>
      </div>
    </article>
  );
}
