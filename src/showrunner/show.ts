import {
  Command,
  type ChaosSlot,
  type ClosedRound,
  type DisasterId,
  type Flight,
  type GameState,
  type PlayerRecord,
  type OpenRound,
  type PublicSnapshot,
  type RecoveryAction,
  type RoundOutcome,
  CHAOS_TAKEOVER_MS,
} from '../contracts';
import { forecast, isRejected, tuningValue } from '../sim-core';
import { drawDisaster } from './chaos';
import type { Clock } from './clock';
import { buildEnding, type Ending } from './ending';
import { flightProgress } from './flight';
import { FRAME_MS, MAX_FRAME_MS } from './loop';
import { mix } from './mix';
import type { Shadow } from './shadow';
import { buildSnapshot, WORLD_PLAYER } from './snapshot';
import type { GameStore } from './store';

const MINUTES_PER_DAY = 24 * 60;

type PlayerId = string;

/** Why a command did nothing. Each is counted. */
export const IGNORED_REASONS = [
  /** Not a command at all. */
  'malformed',
  /** A wish or a card from a phone that never joined. */
  'unknownPlayer',
  /** A fourth wish, or a second chaos card, from one phone. */
  'overLimit',
  /** A remote command without the remote's key. */
  'badKey',
  /** The show is not in a phase where it applies, or the engine would not apply it. */
  'notAllowedNow',
  /** The disaster queue is full, or the show already has its most disasters. */
  'queueFull',
  /** A chaos card while a round is open or a disaster waits: someone else has the slot. */
  'slotTaken',
  /** A chaos card once the show has had its most disasters. */
  'showFull',
  /** A remote command the showrunner does not run and no one was given to run. */
  'unhandled',
] as const;
export type IgnoredReason = (typeof IGNORED_REASONS)[number];

export type Handled =
  { status: 'applied' } | { status: 'delegated' } | { status: 'ignored'; reason: IgnoredReason };

/** The remote's commands that are not the showrunner's to run: the Head Elf, sound, reset. */
type Delegated = Extract<Command['type'], 'askHeadElf' | 'approvePlan' | 'mute' | 'reset'>;
const DELEGATED: readonly Delegated[] = ['askHeadElf', 'approvePlan', 'mute', 'reset'];

export interface Show {
  /** A phone has joined, so its wishes and card count. Joining twice is one player. */
  join(player: PlayerRecord): void;
  /** Every elf who has joined, in the order they joined (those of a restored game first). */
  roster(): readonly PlayerRecord[];
  /** Checks one command from the room and acts on it. The host calls it once per command id. */
  handle(command: unknown): Handled;
  /** Plays a disaster from the stage, or the remote: it waits its turn. False when the queue is full. */
  queueDisaster(disaster: DisasterId): boolean;
  /**
   * The presenter accepts the Head Elf's plan for the open round: when the room's taps fill the meter,
   * the plan's actions are carried out, then the disaster's own fix. Returns the steps the taps will
   * carry out (a step that would undo another disaster is left out, so a missed round stays broken), or
   * null when no round is taking taps or no step is left. Accepting changes nothing by itself: a round
   * the room does not fix carries out nothing.
   */
  adoptPlan(actions: readonly RecoveryAction[]): readonly RecoveryAction[] | null;
  /** The public snapshot, built from the game now. During the flight it shows only the cities reached. */
  snapshot(): PublicSnapshot;
  /**
   * How the show ended, or null until the finale (the flight has landed). After `showDoNothing` it is
   * the do-nothing game's ending, until `rewind`. The same object while nothing in it changes.
   */
  ending(): Ending | null;
  /** The sleigh's flight once the launch has happened, the same object throughout; null before. */
  flight(): Flight | null;
  /** Whether the sleigh is still flying: the launch has happened and the last city is not yet reached. */
  flying(): boolean;
  /** Calls `listener` when the flight begins, when each city is reached, when it ends, and when the do-nothing ending starts or is rewound. */
  subscribe(listener: () => void): () => void;
  /** How many commands were ignored, by reason. */
  ignored(): Readonly<Record<IgnoredReason, number>>;
  stop(): void;
}

interface Waiting {
  disaster: DisasterId;
  /** The player whose card it is; null for the stage, the remote and the Grinch. */
  by: PlayerId | null;
}

/**
 * Runs the show on top of the store. Phases: the remote's `start` takes the lobby to running, the
 * clock reaching Christmas Eve (or the remote's jump) takes running to Christmas Eve, and the launch
 * takes that to the finale. Phones are limited per phone (three wishes, one chaos card) and the remote
 * by its key; anything else is ignored and counted. Disasters wait in a queue and land one at a
 * time; the Grinch queues one once the chaos slot has stood open for `grinchQuietSeconds` with nobody playing it.
 * A landed disaster opens a round (see `openRound`): the game clock stops while it is open, the room's
 * `helpFix` taps fill its meter, and it closes fixed by the room, fixed by the Head Elf, or missed.
 * Rounds are `roundCalmSeconds` apart, and at most `roundMaxDisasters` open in one show. World wishes arrive every `worldWishSeconds`, chosen from the
 * game's seed. All of this counts real time on the injected clock, and only while the show runs and
 * is not paused.
 *
 * The engine delivers every gift at the launch, but the show does not tell the phones so at once: the
 * flight takes `flightSecondsPerCity` a city, and a phone's gift shows as delivered (and the phase as
 * the finale) only when the sleigh reaches its city.
 *
 * In the finale the remote can play the do-nothing ending: the snapshot and `ending()` then show the
 * shadow game's end instead of the show's, until `rewind`. The real game is never touched, so rewind
 * gives back exactly the state it had (the saved copy is the game itself).
 */
export function createShow(options: {
  store: GameStore;
  shadow: Shadow;
  clock: Clock;
  /** The remote's key; a remote command that does not carry it is ignored. */
  remoteKey: string;
  /** Takes the remote's commands that are not the showrunner's. */
  delegate?: (command: Command) => void;
  /** The elves of a restored game, who joined before the show was built. */
  roster?: readonly PlayerRecord[];
}): Show {
  const { store, shadow, clock, remoteKey, delegate, roster = [] } = options;
  const players = new Map<PlayerId, PlayerRecord>(roster.map((player) => [player.uid, player]));
  const cardsPlayed = new Map<PlayerId, number>();
  const chaos = new Map<PlayerId, number>();
  const counts = Object.fromEntries(IGNORED_REASONS.map((reason) => [reason, 0])) as Record<
    IgnoredReason,
    number
  >;
  let waiting: Waiting[] = [];
  let finalReadiness: number | null = null;
  let flight: Flight | null = null;
  /** True when the show began before the finale, so a finale with no flight yet is a launch under way. */
  const launchPending = store.getState().phase !== 'finale';
  /** The cities the launch visited, collected from its events until the outcome closes the route. */
  let visited: string[] = [];
  /** Cities whose ping has sounded. */
  let reached = 0;
  /** True while the do-nothing ending is on show. */
  let doNothing = false;
  let lastEnding: Ending | null = null;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const flying = (): boolean => flight !== null && reached < flight.route.length;

  const tuning = (name: string): number => tuningValue(store.getState().content, name);
  /** The Head Elf's plan the presenter accepted for the open round, carried out when the room fixes it. */
  let adopted: { roundId: string; actions: readonly RecoveryAction[] } | null = null;

  const ignore = (reason: IgnoredReason): Handled => {
    counts[reason] += 1;
    return { status: 'ignored', reason };
  };

  /** Why a phone's chaos card may or may not be played now. */
  const chaosSlot = (): ChaosSlot => {
    const { round, roundHistory } = store.getState();
    if (
      roundHistory.length + (round === null ? 0 : 1) + waiting.length >=
      tuning('roundMaxDisasters')
    ) {
      return round === null && waiting.length === 0 ? 'noneLeft' : 'roundOn';
    }
    if (round !== null) return 'roundOn';
    if (waiting.length > 0) return 'slotTaken';
    return sinceClose < tuning('roundCalmSeconds') * 1000 ? 'calm' : 'open';
  };
  let lastSlot: ChaosSlot | null = null;
  /** The calm passing, or a round ending, changes what a phone may do: tell the stage to publish. */
  const announceSlot = (): void => {
    const slot = chaosSlot();
    if (slot === lastSlot) return;
    lastSlot = slot;
    notify();
  };

  const snapshotNow = (): PublicSnapshot => {
    const everyone = [...players.values()];
    if (doNothing) {
      const game = shadow.getState();
      return buildSnapshot({
        state: game,
        shadow: game,
        players: everyone,
        chaos,
        final: shadow.finalReadiness(),
      });
    }
    const snapshot: PublicSnapshot = {
      ...buildSnapshot({
        state: store.getState(),
        shadow: shadow.getState(),
        players: everyone,
        chaos,
        final: finalReadiness,
      }),
      chaosSlot: chaosSlot(),
    };
    // The state turns to the finale before the launch's events reach us, so a snapshot taken in
    // between is already in the flight, with no city reached yet.
    const launching = flight === null && launchPending && snapshot.phase === 'finale';
    if (!launching && (flight === null || !flying())) return snapshot;
    const visitedSoFar = new Set(flight?.route.slice(0, reached));
    return {
      ...snapshot,
      phase: 'christmasEve',
      wishes: snapshot.wishes.map((wish) =>
        wish.stage === 'delivered' && !visitedSoFar.has(wish.cityId)
          ? { ...wish, stage: 'wrapped' }
          : wish,
      ),
    };
  };

  // --- Disasters ---------------------------------------------------------------------------
  /** Real milliseconds since the last round closed (or the show began) while no round is open, and since a disaster was last queued or landed. */
  let sinceClose = 0;
  let quiet = 0;
  let sinceWorldWish = 0;

  const mirrorQueue = (): void => {
    store.setDisasterQueue(waiting.map((entry) => entry.disaster));
  };

  /** How many rounds have opened in this show, counted from the game so a restored show agrees. */
  const opened = (): number => {
    const { roundHistory, round } = store.getState();
    return roundHistory.length + (round === null ? 0 : 1);
  };
  const showFull = (): boolean => opened() + waiting.length >= tuning('roundMaxDisasters');

  const enqueue = (disaster: DisasterId, by: PlayerId | null): boolean => {
    if (waiting.length >= tuning('disasterQueueLimit') || showFull()) return false;
    waiting.push({ disaster, by });
    quiet = 0;
    mirrorQueue();
    return true;
  };

  /** Lands a disaster and opens its round. False when the engine refuses it. */
  const openRound = (disaster: DisasterId, by: PlayerId | null): boolean => {
    const before = forecast(store.getState()).readiness;
    const result = store.dispatch(
      by === null
        ? { type: 'playDisaster', disaster }
        : { type: 'playDisaster', disaster, playerId: by },
    );
    sinceClose = 0;
    quiet = 0;
    if (isRejected(result)) return false;
    if (by !== null) {
      const lost = Math.max(0, Math.round(before - forecast(result.state).readiness));
      chaos.set(by, (chaos.get(by) ?? 0) + lost);
    }
    const state = store.getState();
    const now = Math.round(clock.now());
    const round: OpenRound = {
      id: `round-${String(opened() + 1)}`,
      disaster,
      ...(by === null ? {} : { playerId: by }),
      openedAt: now,
      taps: 0,
      tapTarget: Math.max(tuning('roundTapTarget'), players.size * tuning('roundTapsPerPhone')),
      deadline: now + CHAOS_TAKEOVER_MS + tuning('roundSeconds') * 1000,
      phase: 'helping',
    };
    store.setRounds({ round, roundHistory: state.roundHistory, helperTaps: state.helperTaps });
    return true;
  };

  const land = (): void => {
    const next = waiting.shift();
    if (next === undefined) return;
    openRound(next.disaster, next.by);
    mirrorQueue();
  };

  /**
   * Applies the open round's fix through the normal action pipeline: the accepted Head Elf plan's actions
   * first, if there is one for this round, then the disaster's own fix. An action the engine refuses
   * (the plan already did it, say) is skipped.
   */
  const applyFix = (round: Pick<OpenRound, 'id' | 'disaster'>): void => {
    const card = store.getState().content.disasters.find((d) => d.id === round.disaster);
    const plan = adopted?.roundId === round.id ? adopted.actions : [];
    for (const action of [...plan, ...(card?.fix.actions ?? [])]) store.dispatch(action);
  };

  /**
   * The steps of a plan the room's taps may carry out in this round. A plan speeds the workshop up, but
   * it never undoes a disaster the room missed: that round stays broken. So a step that is the fix of a
   * missed round's disaster, and not this round's own, is left out.
   */
  const usableSteps = (
    disaster: DisasterId,
    actions: readonly RecoveryAction[],
  ): RecoveryAction[] => {
    const { content, roundHistory } = store.getState();
    const fixOf = (id: DisasterId) => content.disasters.find((d) => d.id === id)?.fix.actions ?? [];
    const same = (a: RecoveryAction, b: RecoveryAction): boolean =>
      JSON.stringify(a) === JSON.stringify(b);
    const own = fixOf(disaster);
    const missedFixes = roundHistory
      .filter((round) => round.outcome === 'missed')
      .flatMap((round) => fixOf(round.disaster))
      .filter((action) => !own.some((mine) => same(mine, action)));
    return actions.filter((action) => !missedFixes.some((fix) => same(fix, action)));
  };

  const closeRound = (
    round: OpenRound,
    outcome: RoundOutcome,
    helperTaps = store.getState().helperTaps,
  ): void => {
    adopted = null;
    const closed: ClosedRound = {
      id: round.id,
      disaster: round.disaster,
      ...(round.playerId === undefined ? {} : { playerId: round.playerId }),
      openedAt: round.openedAt,
      closedAt: Math.round(clock.now()),
      taps: round.taps,
      tapTarget: round.tapTarget,
      outcome,
    };
    store.setRounds({
      round: null,
      roundHistory: [...store.getState().roundHistory, closed],
      helperTaps,
    });
    sinceClose = 0;
    quiet = 0;
  };

  /** The room's deadline passes into "too slow", and that one into "missed". */
  const runRoundDeadline = (): void => {
    const { round } = store.getState();
    if (round === null) return;
    const now = Math.round(clock.now());
    if (now < round.deadline) return;
    if (round.phase === 'helping') {
      const state = store.getState();
      store.setRounds({
        round: { ...round, phase: 'tooSlow', deadline: now + tuning('roundTooSlowSeconds') * 1000 },
        roundHistory: state.roundHistory,
        helperTaps: state.helperTaps,
      });
    } else {
      closeRound(round, 'missed');
    }
  };

  // --- World wishes ------------------------------------------------------------------------
  const worldWish = (): void => {
    const state = store.getState();
    const { toys, cities } = state.content;
    const index = state.audienceWishes.filter((wish) => wish.playerId === WORLD_PLAYER).length;
    const toy = toys[mix(state.seed, index, 1) % Math.max(1, toys.length)];
    const city = cities[mix(state.seed, index, 2) % Math.max(1, cities.length)];
    if (toy === undefined || city === undefined) return;
    store.dispatch({ type: 'addWish', playerId: WORLD_PLAYER, toyId: toy.id, cityId: city.id });
  };

  // --- Phases ------------------------------------------------------------------------------
  const eveMinute = (state: GameState): number =>
    (tuningValue(state.content, 'christmasEveDay') - tuningValue(state.content, 'firstDay')) *
    MINUTES_PER_DAY;

  const toChristmasEve = (): void => {
    store.setPhase('christmasEve');
    const { round } = store.getState();
    if (round !== null) closeRound(round, 'missed');
    waiting = [];
    mirrorQueue();
  };

  const stopWatchingClock = store.subscribe(() => {
    const state = store.getState();
    if (state.phase === 'running' && state.minute >= eveMinute(state)) toChristmasEve();
  });
  const stopWatchingEvents = store.onEvent((event) => {
    if (event.type === 'cityDelivered') visited.push(event.cityId);
    if (event.type !== 'christmasOutcome') return;
    finalReadiness = event.readiness;
    flight = {
      route: visited,
      startedAt: clock.now(),
      msPerCity: tuning('flightSecondsPerCity') * 1000,
    };
    visited = [];
    reached = 0;
    notify();
  });

  // --- The clock ---------------------------------------------------------------------------
  let last = clock.now();
  const stopTicking = clock.every(FRAME_MS, () => {
    const now = clock.now();
    const elapsed = Math.min(Math.max(0, now - last), MAX_FRAME_MS);
    last = now;
    if (flight !== null && flying()) {
      const { reached: seen } = flightProgress(flight, now);
      if (seen > reached) {
        reached = seen;
        notify();
      }
    }
    if (store.getState().phase !== 'running') return;
    runRoundDeadline();
    announceSlot();
    if (store.getState().paused) return;
    sinceWorldWish += elapsed;

    const wishMs = tuning('worldWishSeconds') * 1000;
    while (sinceWorldWish >= wishMs) {
      sinceWorldWish -= wishMs;
      worldWish();
    }
    // Wishes go on while a round is open; the calm and the Grinch's quiet do not count.
    if (store.getState().round !== null) return;
    sinceClose += elapsed;
    // The Grinch's quiet is the time the slot has stood open: the calm does not count, so a phone
    // always has the whole quiet time to play before the Grinch may.
    const slotOpenMs = sinceClose - tuning('roundCalmSeconds') * 1000;
    if (slotOpenMs > 0 && waiting.length === 0) quiet += Math.min(elapsed, slotOpenMs);
    else quiet = 0;
    announceSlot();
    if (waiting.length === 0 && quiet >= tuning('grinchQuietSeconds') * 1000) {
      const pick = drawDisaster(store.getState());
      if (pick !== null) enqueue(pick, null);
      quiet = 0;
    }
    if (waiting.length > 0 && sinceClose >= tuning('roundCalmSeconds') * 1000) land();
  });

  // --- Commands ----------------------------------------------------------------------------
  const dispatched = (action: Parameters<GameStore['dispatch']>[0]): Handled => {
    const result = store.dispatch(action);
    return isRejected(result) ? ignore('notAllowedNow') : { status: 'applied' };
  };

  const handlePhone = (
    command: Extract<Command, { type: 'makeWish' | 'playChaosCard' }>,
  ): Handled => {
    if (!players.has(command.uid)) return ignore('unknownPlayer');
    if (command.type === 'makeWish') {
      const made = store.getState().audienceWishes.filter((w) => w.playerId === command.uid);
      if (made.length >= tuning('wishesPerPhone')) return ignore('overLimit');
      return dispatched({
        type: 'addWish',
        playerId: command.uid,
        toyId: command.payload.toyId,
        cityId: command.payload.cityId,
      });
    }
    if ((cardsPlayed.get(command.uid) ?? 0) >= tuning('chaosCardsPerPhone')) {
      return ignore('overLimit');
    }
    if (command.payload.card >= tuning('chaosCardChoices')) return ignore('malformed');
    const state = store.getState();
    if (state.phase !== 'running') return ignore('notAllowedNow');
    if (opened() + waiting.length >= tuning('roundMaxDisasters')) return ignore('showFull');
    if (state.round !== null || waiting.length > 0) return ignore('slotTaken');
    // The slot is open only once the calm has passed; the first card played wins it.
    if (sinceClose < tuning('roundCalmSeconds') * 1000) return ignore('notAllowedNow');
    const disaster = drawDisaster(state, command.payload.card);
    if (disaster === null) return ignore('notAllowedNow');
    if (!openRound(disaster, command.uid)) return ignore('notAllowedNow');
    cardsPlayed.set(command.uid, (cardsPlayed.get(command.uid) ?? 0) + 1);
    return { status: 'applied' };
  };

  const handleRemote = (command: Extract<Command, { key: string }>): Handled => {
    if (command.key !== remoteKey) return ignore('badKey');
    const state = store.getState();
    switch (command.type) {
      case 'start':
        if (state.phase !== 'lobby') return ignore('notAllowedNow');
        store.setPhase('running');
        return { status: 'applied' };
      case 'pause':
        return dispatched({ type: 'pause', paused: command.payload.paused });
      case 'setSpeed':
        return dispatched({ type: 'setSpeed', speed: command.payload.speed });
      case 'playDisaster':
        if (state.phase !== 'running') return ignore('notAllowedNow');
        return enqueue(command.payload.disaster, null)
          ? { status: 'applied' }
          : ignore('queueFull');
      case 'jumpToChristmasEve':
        if (state.phase !== 'running') return ignore('notAllowedNow');
        store.advance(Math.max(0, eveMinute(state) - state.minute));
        if (store.getState().phase === 'running') toChristmasEve();
        return { status: 'applied' };
      case 'launch':
        return dispatched({ type: 'launch' });
      case 'showDoNothing':
        // Only once the show has ended and the sleigh has landed; a second press changes nothing.
        if (state.phase !== 'finale' || flying() || doNothing) return ignore('notAllowedNow');
        if (shadow.getState().phase !== 'finale' || shadow.finalReadiness() === null) {
          return ignore('notAllowedNow');
        }
        doNothing = true;
        notify();
        return { status: 'applied' };
      case 'rewind':
        if (!doNothing) return ignore('notAllowedNow');
        doNothing = false;
        notify();
        return { status: 'applied' };
      case 'fixRound':
        // Only the room fixes a round: the presenter has no key that does.
        return ignore('notAllowedNow');
      default:
        if (delegate === undefined || !DELEGATED.includes(command.type)) return ignore('unhandled');
        delegate(command);
        return { status: 'delegated' };
    }
  };

  const handleHelpFix = (command: Extract<Command, { type: 'helpFix' }>): Handled => {
    if (!players.has(command.uid)) return ignore('unknownPlayer');
    const state = store.getState();
    const { round } = state;
    if (round === null || round.id !== command.payload.roundId || round.phase !== 'helping') {
      return ignore('notAllowedNow');
    }
    const taps = round.taps + command.payload.taps;
    const helperTaps = {
      ...state.helperTaps,
      [command.uid]: (state.helperTaps[command.uid] ?? 0) + command.payload.taps,
    };
    const next = { ...round, taps };
    if (taps >= round.tapTarget) {
      applyFix(round);
      closeRound(next, 'fixedByRoom', helperTaps);
    } else {
      store.setRounds({ round: next, roundHistory: state.roundHistory, helperTaps });
    }
    return { status: 'applied' };
  };

  return {
    join(player) {
      players.set(player.uid, player);
    },
    roster: () => [...players.values()],
    handle(raw) {
      const parsed = Command.safeParse(raw);
      if (!parsed.success) return ignore('malformed');
      const command = parsed.data;
      if (command.type === 'helpFix') return handleHelpFix(command);
      return command.type === 'makeWish' || command.type === 'playChaosCard'
        ? handlePhone(command)
        : handleRemote(command);
    },
    queueDisaster(disaster) {
      return store.getState().phase === 'running' && enqueue(disaster, null);
    },
    adoptPlan(actions) {
      const { round } = store.getState();
      if (round === null || round.phase !== 'helping') return null;
      const steps = usableSteps(round.disaster, actions);
      if (steps.length === 0) return null;
      adopted = { roundId: round.id, actions: steps };
      return steps;
    },
    snapshot: snapshotNow,
    ending() {
      const snapshot = snapshotNow();
      if (snapshot.phase !== 'finale') return null;
      const next = buildEnding({
        snapshot,
        game: doNothing ? shadow.getState() : store.getState(),
        doNothing,
      });
      if (lastEnding === null || JSON.stringify(lastEnding) !== JSON.stringify(next)) {
        lastEnding = next;
      }
      return lastEnding;
    },
    flight: () => flight,
    flying,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ignored: () => ({ ...counts }),
    stop() {
      stopTicking();
      stopWatchingClock();
      stopWatchingEvents();
    },
  };
}
