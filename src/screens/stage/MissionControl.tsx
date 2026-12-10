import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  type Action,
  type Command,
  type DisasterId,
  type HeadElfAnswer,
  type HelperTaps,
  type RecoveryAction,
  type StationId,
} from '../../contracts';
import { drawDisaster } from '../../showrunner';
import { Button, cssVars, QrCode, Ticker, Toast, ToastRegion, type Tone } from '../../ui-kit';
import {
  audienceWishes,
  calendar,
  hasWayBack,
  outcomeLine,
  storyOf,
  stripChips,
  teamRows,
  type Chip,
  type MissionControlScene,
} from './selectors';
import type { Notice } from './notices';
import { missionControlCss } from './missionControlCss';
import { moveTeam, refusalText, type Control, type Dispatch } from './recovery';
import { RecoveryPanel } from './RecoveryPanel';
import { recoveryCss } from './recoveryCss';
import type { Explainer } from '../../head-elf';
import { HeadElfPanel, type PlanAcceptance } from './HeadElfPanel';
import { describeAction } from './headElfModel';
import { headElfCss } from './headElfCss';
import { ExplanationLine } from './ExplanationLine';
import { useHeadElf } from './useHeadElf';
import { momentOf, MOMENT_MS, roundView, shortLine, topHelperOf, type Moment } from './roundModel';
import { RoundMoment, RoundPanel, useNow } from './RoundPanel';
import { roundCss } from './roundCss';
import { isTyping } from './typing';
import { useRoundExplanation } from './useRoundExplanation';

const CHIP_ICONS: Record<Chip['id'], string> = {
  woodshop: '🪵',
  electronics: '🔌',
  dollsAndPlush: '🧸',
  paintShop: '🎨',
  wrapping: '🎀',
  qualityCheck: '🔍',
  parts: '📦',
  reindeer: '🦌',
};

/** How many of the latest audience wishes the ticker carries. */
const WISHES_SHOWN = 5;

/** How long a toast stays up, in real milliseconds. */
export const NOTE_MS = 6000;

const percent = (n: number) => `${String(Math.round(n * 100))}%`;

/** Which round closed last, and how: it changes when a round closes and when one is fixed late. */
const roundKey = (history: readonly { id: string; outcome: string }[]): string => {
  const last = history[history.length - 1];
  return last === undefined ? '' : `${last.id}:${last.outcome}`;
};

/**
 * The stage's main screen, laid out as in the product spec's "Stage (the projector)": one sentence
 * and one number the room reads at a glance, and a strip where the station in trouble grows.
 */
export function MissionControl({
  scene,
  joinUrl,
  dispatch,
  queueDisaster,
  askHeadElf,
  explainer,
  remote,
  notices = [],
  nameOf = (id) => id,
  presenterCanFix = false,
  adoptPlan,
}: {
  scene: MissionControlScene;
  joinUrl: string;
  /** Where the controls send their actions. Without it the screen only shows the game. */
  dispatch?: Dispatch;
  /** Where CHAOS goes: the show's queue, so disasters land one at a time. False when it is full. */
  queueDisaster?: (disaster: DisasterId) => boolean;
  /** Asks the Head Elf for a plan. Without it the Head Elf button is off. */
  askHeadElf?: () => Promise<HeadElfAnswer>;
  /** Asks the service for the AI's line when a round opens; without it the scripted line stands. */
  explainer?: Explainer | undefined;
  /** The remote's commands for the Head Elf (ask, approve), from a phone or a key. */
  remote?: { subscribe: (handler: (command: Command) => void) => () => void };
  /** What is not normal about the game itself (a lost save, a save that fails, time skipped). */
  notices?: readonly Notice[];
  /** A player's elf name, for the round's top helper. */
  nameOf?: (id: string) => string;
  /** Lets the presenter move teams and fix by hand (Shift+F). Off on the stage: only the room decides Christmas. */
  presenterCanFix?: boolean;
  /**
   * Accepts the Head Elf's plan for the open round: the room's taps then carry it out. Returns the steps
   * they will carry out (none that undo a missed disaster), or null when there is nothing to carry out
   * now. Without it the plan is advice only.
   */
  adoptPlan?: (actions: readonly RecoveryAction[]) => readonly RecoveryAction[] | null;
}) {
  const { state, readiness, ghost, shortfalls, outcome = null } = scene;
  const [recovering, setRecovering] = useState(false);
  const [asking, setAsking] = useState(false);
  const elf = useHeadElf({ state, readiness, shortfalls, askHeadElf });
  // The round the Head Elf was asked in (a plan is for the disaster it was asked about), and the plan the
  // presenter accepted for a round, which the room's taps carry out.
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<{
    roundId: string;
    actions: readonly RecoveryAction[];
    done: boolean;
  } | null>(null);
  // A new question starts: note the round it is about, and drop the plan accepted before it.
  const thinking = elf.view.status === 'thinking';
  const [wasThinking, setWasThinking] = useState(thinking);
  if (thinking !== wasThinking) {
    setWasThinking(thinking);
    if (thinking) {
      setAskedFor(state.round?.id ?? null);
      setAccepted(null);
    }
  }
  const explanation = useRoundExplanation(state, readiness, explainer);
  const elfOpener = useRef<HTMLSpanElement>(null);
  const elfWasOpen = useRef(false);
  const [note, setNote] = useState<{ tone: Tone; text: string } | null>(null);
  const [dropOver, setDropOver] = useState<StationId | null>(null);
  const roundOpen = state.round !== null;
  const now = useNow(roundOpen);
  // The FIXED moment: when a round closes, say how, for a few seconds; the elves cheer if it was fixed.
  const [moment, setMoment] = useState<Moment | null>(null);
  const seenRounds = useRef(state.roundHistory.length);
  const lastKey = useRef(roundKey(state.roundHistory));
  const tapsAtOpen = useRef<HelperTaps>(state.helperTaps);
  const openId = useRef<string | null>(state.round?.id ?? null);
  useEffect(() => {
    if (state.round !== null && openId.current !== state.round.id) {
      openId.current = state.round.id;
      tapsAtOpen.current = state.helperTaps;
    }
    // A round that closes, or one the Head Elf fixes late (same length, a new outcome), has its moment.
    const key = roundKey(state.roundHistory);
    if (state.roundHistory.length > seenRounds.current || key !== lastKey.current) {
      const closed = state.roundHistory[state.roundHistory.length - 1];
      seenRounds.current = state.roundHistory.length;
      lastKey.current = key;
      if (closed !== undefined) {
        const top = topHelperOf(tapsAtOpen.current, state.helperTaps);
        const helper = top === null ? null : nameOf(top.id);
        const base = momentOf({ round: closed, state, helper });
        const carried =
          closed.outcome === 'fixedByRoom' && accepted !== null && accepted.roundId === closed.id;
        setMoment(
          carried
            ? {
                ...base,
                detail: `Carried out the Head Elf’s plan: ${planLine(state, accepted.actions)}${helper === null ? '' : `. Top helper: ${helper}`}`,
              }
            : base,
        );
        if (carried) setAccepted({ ...accepted, done: true });
        // The round is over: the Head Elf's panel steps aside so the room sees the workshop.
        setAsking(false);
      }
    }
  }, [state, nameOf, accepted]);
  useEffect(() => {
    if (moment === null) return undefined;
    const timer = setTimeout(() => {
      setMoment(null);
    }, MOMENT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [moment]);
  /** The Head Elf button opens the advisor panel; only the room fixes a round. */
  const fix = (): void => {
    setRecovering(false);
    setAsking((open) => !open);
  };
  // F opens the Head Elf panel (it fixes nothing); Shift+F opens the by-hand form only where it is allowed.
  const phaseNow = useRef(state.phase);
  const fixByHand = useRef(false);
  useEffect(() => {
    phaseNow.current = state.phase;
    fixByHand.current = dispatch !== undefined && presenterCanFix;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || isTyping(event) || event.key.toLowerCase() !== 'f') return;
      if (phaseNow.current !== 'running') return;
      // Shift+F used to open the by-hand form: the presenter fixes nothing now.
      if (event.shiftKey) {
        if (!fixByHand.current) return;
        event.preventDefault();
        setAsking(false);
        setRecovering((open) => !open);
      } else if (askHeadElf !== undefined) {
        event.preventDefault();
        setRecovering(false);
        setAsking((open) => !open);
      }
    };
    // On the document, not the window: the stage's own key listener on the window must not be churned.
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [dispatch, askHeadElf]);
  // A Head Elf that could not answer says so for a moment, then steps aside: it never sits over the workshop.
  const elfFailed = elf.view.status === 'failed';
  useEffect(() => {
    if (!elfFailed) return undefined;
    const timer = setTimeout(() => {
      setAsking(false);
    }, NOTE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [elfFailed]);
  // A toast is a passing remark: it clears itself, so it never sits over a button for long.
  useEffect(() => {
    if (note === null) return undefined;
    const timer = setTimeout(() => {
      setNote(null);
    }, NOTE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [note]);
  const wasOpen = useRef(false);

  // The remote's Head Elf commands do what the buttons do, and say so when they cannot.
  const latest = useRef({ elf, state, canAsk: askHeadElf !== undefined });
  /** The presenter accepts the Head Elf's plan: the room's taps will carry it out. */
  const accept = (): void => {
    if (adoptPlan === undefined) return;
    const { view } = elf;
    if (view.status !== 'plan') {
      setNote({ tone: 'bad', text: 'Nothing to accept: ask the Head Elf (H) first.' });
      return;
    }
    const round = state.round;
    if (round?.phase !== 'helping' || askedFor !== round.id) {
      setNote({
        tone: 'bad',
        text: 'Accept a plan during a disaster: ask the Head Elf (H) once it lands.',
      });
      return;
    }
    const actions = adoptPlan(view.answer.plan.steps.map((step) => step.action));
    if (actions === null) {
      setNote({
        tone: 'bad',
        text: 'Nothing in this plan can be carried out now: a missed disaster stays broken.',
      });
      return;
    }
    setAccepted({ roundId: round.id, actions, done: false });
    setAsking(false);
    setNote({ tone: 'good', text: 'Plan accepted: tap HELP FIX IT to carry it out!' });
  };
  const acceptance: PlanAcceptance =
    adoptPlan === undefined
      ? 'unavailable'
      : accepted?.done === true
        ? 'done'
        : accepted !== null && state.round?.id === accepted.roundId
          ? 'accepted'
          : state.round?.phase === 'helping' && askedFor === state.round.id
            ? 'ready'
            : 'noRound';
  const acceptRef = useRef(accept);
  useEffect(() => {
    latest.current = { elf, state, canAsk: askHeadElf !== undefined };
    acceptRef.current = accept;
  });
  useEffect(() => {
    if (remote === undefined) return;
    return remote.subscribe((command) => {
      const { elf: current, state: game, canAsk } = latest.current;
      if (command.type === 'askHeadElf') {
        if (!canAsk || game.phase !== 'running') {
          setNote({ tone: 'bad', text: 'Ask the Head Elf refused: the show is not running.' });
          return;
        }
        setRecovering(false);
        setAsking(true);
        current.ask();
      } else if (command.type === 'approvePlan') {
        acceptRef.current();
      }
    });
  }, [remote]);

  // Closing the panel puts focus back on the button that opened it.
  useEffect(() => {
    if (wasOpen.current && !recovering) {
      elfOpener.current?.querySelector<HTMLElement>('button')?.focus();
    }
    wasOpen.current = recovering;
  }, [recovering]);
  useEffect(() => {
    if (elfWasOpen.current && !asking) {
      elfOpener.current?.querySelector<HTMLElement>('button')?.focus();
    }
    elfWasOpen.current = asking;
  }, [asking]);

  /** Sends an action, and says what came of it: done, or the reason it was refused. */
  const send = (what: string, type: Control['type'] | 'launch', action: Action): void => {
    if (dispatch === undefined) return;
    const refused = dispatch(action);
    setNote(
      refused === null
        ? { tone: 'good', text: `${what}: done.` }
        : { tone: 'bad', text: refusalText(what, type, refused) },
    );
  };
  const runControl = (control: Control, action: Action): void => {
    send(control.title, control.type, action);
  };
  const causeChaos = (): void => {
    if (queueDisaster === undefined) return;
    if (state.phase !== 'running') {
      setNote({ tone: 'bad', text: 'CHAOS refused: the show is not running.' });
      return;
    }
    const disaster = drawDisaster(state);
    if (disaster === null) {
      setNote({ tone: 'bad', text: 'CHAOS refused: the deck has no disaster cards.' });
      return;
    }
    const what = `CHAOS (${state.content.disasters.find((d) => d.id === disaster)?.name ?? disaster})`;
    setNote(
      queueDisaster(disaster)
        ? { tone: 'good', text: `${what}: queued.` }
        : { tone: 'bad', text: `${what} refused: too many disasters are already waiting.` },
    );
  };
  const launch = (): void => {
    send('Launch', 'launch', { type: 'launch' });
  };
  const dropTeam = (station: StationId) => (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDropOver(null);
    const teamId = event.dataTransfer.getData('text/plain');
    const team = state.content.teams.find((t) => t.id === teamId);
    if (team !== undefined) send(`Move ${team.name}`, 'assignTeam', moveTeam(teamId, station));
  };
  const canAct = dispatch !== undefined;
  // Only the audience decides Christmas: on the stage the presenter starts, launches and plays chaos,
  // but moves no team and fixes nothing by hand. (The by-hand controls stay for their own tests.)
  const canFix = canAct && presenterCanFix;
  const { day, daysLeft, time } = calendar(state);
  // Red needs a way back: the playbook is asked again only when the game moves on by a few hours.
  const needsWay = state.round === null && state.roundHistory.some((r) => r.outcome === 'missed');
  const wayKey = `${String(state.log.length)}:${String(Math.floor(state.minute / 360))}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `wayKey` stands for the parts of `state` it reads
  const way = useMemo(() => !needsWay || hasWayBack(state), [needsWay, wayKey]);
  const chips = stripChips(state, shortfalls, readiness);
  const story = storyOf(state, readiness, shortfalls, way);
  const teams = teamRows(state);
  const toys = new Map(state.content.toys.map((t) => [t.id, t]));
  const cities = new Map(state.content.cities.map((c) => [c.id, c.name]));
  const wishes = audienceWishes(state).slice(-WISHES_SHOWN).reverse();
  const ending = outcome === null ? null : outcomeLine(outcome);
  const readinessTone = story.tone;
  // After a missed round the one thing to say beside the headline is what to do; the strip below
  // already shows which station is red. The presenter's key is the way out.
  const detail =
    story.tone === 'bad' &&
    state.round === null &&
    state.phase === 'running' &&
    askHeadElf !== undefined
      ? 'Only the room can fix this: watch for the next disaster.'
      : story.detail;
  const view = roundView({ state, readiness, nameOf: (id) => nameOf(id), now });
  const isStation = (id: Chip['id']): id is StationId => id !== 'parts' && id !== 'reindeer';

  return (
    <div
      className="np-mc"
      data-tone={story.tone}
      data-disaster={state.lastDisaster !== null ? 'true' : 'false'}
      data-asking={asking && askHeadElf !== undefined ? 'true' : 'false'}
      data-phase={state.phase}
      data-round={view === null ? 'none' : view.tooSlow ? 'tooSlow' : 'helping'}
      data-cheer={moment !== null && moment.outcome !== 'missed' ? 'true' : undefined}
    >
      <style>{missionControlCss() + recoveryCss() + headElfCss() + roundCss()}</style>

      <header className="np-mc__top">
        <div className="np-mc__wishes">
          <span aria-hidden="true">📱</span>
          <Ticker
            label="Audience wishes"
            items={wishes.map((wish) => {
              const toy = toys.get(wish.toyId);
              return {
                id: wish.id,
                text: `${toy?.emoji ?? '🎁'} ${toy?.name ?? wish.toyId} for ${cities.get(wish.cityId) ?? wish.cityId}`,
              };
            })}
            empty="Scan the code and make a wish!"
          />
        </div>
        <div className="np-mc__host">
          <span ref={elfOpener}>
            <Button variant="secondary" disabled={askHeadElf === undefined} onClick={fix}>
              🧝{' '}
              <span className="np-mc__host-label">
                Ask the Head Elf (F)
                {askHeadElf === undefined ? <small> (not yet)</small> : null}
              </span>
            </Button>
          </span>
          <Button
            variant="danger"
            disabled={!canAct || queueDisaster === undefined}
            onClick={causeChaos}
          >
            💥 <span className="np-mc__host-label">CHAOS</span>
          </Button>
          {state.phase === 'christmasEve' ? (
            <Button variant="primary" disabled={!canAct} onClick={launch}>
              🛷{' '}
              <span className="np-mc__host-label" data-keep="true">
                LAUNCH THE SLEIGH
              </span>
            </Button>
          ) : null}
        </div>
        <figure className="np-mc__qr">
          <QrCode value={joinUrl} label={`QR code to join: ${joinUrl}`} />
          <figcaption>SCAN TO JOIN</figcaption>
        </figure>
      </header>

      <div className="np-mc__meta">
        <h1 className="np-mc__title">
          <span aria-hidden="true">❄</span> NORTH POLE MISSION CONTROL
        </h1>
        <span className="np-mc__date">
          Dec {day} · <strong>{daysLeft} days to launch</strong>
        </span>
        <span className="np-mc__time">{time}</span>
        <span className="np-mc__speeds" aria-label={`Speed ${String(state.speed)}x`}>
          <span aria-hidden="true">{state.paused ? '⏸' : '▶'}</span>
          <span className="np-mc__speed">{state.speed}x</span>
        </span>
      </div>

      <div className="np-mc__banners">
        {explanation === null ? null : <ExplanationLine view={explanation} />}
        {notices.length > 0 ? (
          <ul className="np-mc__notices">
            {notices.map((notice) => (
              <li key={notice.id} className="np-mc__notice" data-notice={notice.id} role="alert">
                <NoticeText text={notice.text} />
              </li>
            ))}
          </ul>
        ) : null}
        {ending !== null ? (
          <div
            className="np-mc__outcome"
            role="status"
            data-outcome={outcome?.outcome}
            data-tone={ending.tone}
          >
            <strong>{ending.headline}</strong>
            <span>{ending.detail}</span>
          </div>
        ) : state.phase === 'finale' ? (
          <div className="np-mc__outcome" role="status" data-tone="neutral">
            <strong>The sleigh has flown</strong>
            <span>{state.delivered.toLocaleString('en-US')} wishes delivered</span>
          </div>
        ) : null}
        {moment !== null ? <RoundMoment moment={moment} /> : null}
      </div>

      <div className="np-mc__main">
        {view !== null ? (
          <RoundPanel
            view={view}
            plan={
              accepted !== null && accepted.roundId === state.round?.id
                ? planLine(state, accepted.actions)
                : undefined
            }
          />
        ) : null}
        <section
          className="np-mc__story"
          data-tone={story.tone}
          aria-label="What is happening"
          hidden={view !== null}
        >
          <span className="np-mc__tag">{story.tag}</span>
          <h2 className="np-mc__headline">
            {story.lead} <em>{story.emphasis}</em>
          </h2>
          <p className="np-mc__detail">{detail}</p>
        </section>

        <div className="np-mc__gauge">
          <span className="np-mc__ready-label">CHRISTMAS READINESS</span>
          <div
            className="np-mc__ring"
            data-tone={readinessTone}
            data-state={readiness === null ? 'no-reading' : 'reading'}
            role="meter"
            aria-label="Christmas Readiness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={readiness === null ? undefined : Math.round(readiness * 100)}
            aria-valuetext={readiness === null ? 'no forecast' : percent(readiness)}
            style={cssVars({ '--np-fill': readiness ?? 0, '--np-ghost': ghost ?? 0 })}
          >
            <div className="np-mc__arc" />
            {ghost !== null ? <div className="np-mc__ghost" /> : null}
            <span
              className="np-mc__ready-value"
              data-wide={readiness !== null && percent(readiness).length > 3 ? 'true' : undefined}
            >
              {readiness === null ? '—' : percent(readiness)}
            </span>
          </div>
        </div>

        {/* The floor lane: the walkers' own row, between the story and the strip, so they never cross the headline or the ring. */}
      </div>

      <div className="np-mc__floor" aria-hidden="true" />

      <ul className="np-mc__strip" aria-label="The workshop">
        {chips.map((chip) => {
          const station = isStation(chip.id) ? chip.id : null;
          const crew = teams.filter((t) => t.stationId === station);
          return (
            <li
              key={chip.id}
              className={station === null ? 'np-mc__chip' : 'np-mc__chip np-mc__station'}
              data-chip={chip.id}
              data-tone={chip.tone}
              data-focus={story.focus === chip.id ? 'true' : undefined}
              data-drop={station !== null && dropOver === station ? 'true' : undefined}
              onDragOver={
                canFix && station !== null
                  ? (event) => {
                      event.preventDefault();
                      setDropOver(station);
                    }
                  : undefined
              }
              onDragLeave={
                canFix && station !== null
                  ? () => {
                      setDropOver(null);
                    }
                  : undefined
              }
              onDrop={canFix && station !== null ? dropTeam(station) : undefined}
            >
              <span className="np-mc__chip-top">
                <span aria-hidden="true">{CHIP_ICONS[chip.id]}</span>
                {crew.length > 0 ? (
                  <span className="np-mc__teams">
                    {crew.map((team) => (
                      <span
                        key={team.id}
                        className="np-mc__team"
                        data-tired={team.energy < 0.3 ? 'true' : undefined}
                        draggable={canFix}
                        title={team.name}
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', team.id);
                        }}
                      >
                        <span aria-hidden="true">{team.onBreak ? '☕' : '🧝'}</span>
                        <span className="np-mc__sr">{team.name}</span>
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>
              <span className="np-mc__chip-name">{chip.name}</span>
              <span className="np-mc__chip-status">{chip.status}</span>
            </li>
          );
        })}
      </ul>

      {recovering && canFix ? (
        <RecoveryPanel
          state={state}
          onRun={runControl}
          onClose={() => {
            setRecovering(false);
          }}
        />
      ) : null}
      {asking && askHeadElf !== undefined ? (
        <HeadElfPanel
          elf={elf}
          state={state}
          readiness={readiness}
          canAsk={state.phase === 'running'}
          acceptance={acceptance}
          onAccept={accept}
          onClose={() => {
            setAsking(false);
          }}
        />
      ) : null}
      {note !== null ? (
        <ToastRegion>
          <Toast
            tone={note.tone}
            onDismiss={() => {
              setNote(null);
            }}
          >
            {note.text}
          </Toast>
        </ToastRegion>
      ) : null}
    </div>
  );
}

/**
 * A notice as the room reads it: what is wrong, in one sentence on one line. The reason that follows is
 * kept for screen readers, so no word is lost.
 */
function NoticeText({ text }: { text: string }) {
  const { shown, rest } = shortLine(text);
  return (
    <>
      ⚠ {shown}
      {rest === '' ? null : <span className="np-mc__sr">{rest}</span>}
    </>
  );
}

/** The accepted plan's actions in a line, as the plan card names them. */
function planLine(state: Parameters<typeof describeAction>[0], actions: readonly RecoveryAction[]) {
  return actions.map((action) => describeAction(state, action)).join(' · ');
}
