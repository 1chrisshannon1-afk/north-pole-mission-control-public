import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { AudioEnv } from '../../audio';
import { content } from '../../content';
import {
  directorLink,
  type Action,
  type Command,
  type PlayerRecord,
  type RemoteBody,
} from '../../contracts';
import { playbookPlanner, type Explainer, type Planner } from '../../head-elf';
import { newCommandId, type RoomService } from '../../room';
import { isRejected, sleighRoute } from '../../sim-core';
import {
  browserClock,
  clearSaves,
  createShow,
  drawDisaster,
  startHost,
  useSlice,
  type Clock,
  type Host,
  type Show,
} from '../../showrunner';
import {
  FxLayer,
  type DescribeTakeover,
  type PaletteSource,
  type RenderMascot,
  type Subscribe,
  type WalkerScene,
} from '../../fx';
import { KitTheme, Mascot, v } from '../../ui-kit';
import {
  auditedAsk,
  auditedExplainer,
  auditReport,
  createAuditLog,
  openAuditReport,
  recordAccepted,
  type AuditLog,
} from './audit';
import { createCommandFeed, type CommandFeed } from './feed';
import { ChristmasEve } from './ChristmasEve';
import { Finale } from './Finale';
import { cityLabels, cityWishLines, takeoverEnd, type MapStyle } from './christmasEveModel';
import { joinUrl } from './lobbyModel';
import { Lobby } from './Lobby';
import { MissionControl } from './MissionControl';
import { useHostNotices, type Notice } from './notices';
import { RemotePair } from './RemotePair';
import { PAIR_KEY, shortcutFor } from './shortcuts';
import { SoundToggle } from './SoundToggle';
import { isTyping } from './typing';
import { browserAudioEnv, useStageAudio } from './useStageAudio';
import { useLiveScene } from './useLiveScene';
import { stationSpots, walkerWishes } from './walkerWishes';
import { useStageRoom } from './useStageRoom';

export { joinUrl } from './lobbyModel';

/**
 * The seed of a new show: a fresh one each time, so no two shows start from the same workshop (the
 * world's orders, its wishes and every chaos draw follow from it). A `?seed=` in the address fixes it,
 * so a test or a rehearsal can replay one show exactly. A restored show keeps the seed it began with.
 */
export function showSeed(search: string, fresh: () => number): number {
  const asked = Number(new URLSearchParams(search).get('seed') ?? NaN);
  return Number.isSafeInteger(asked) && asked > 0 ? asked : fresh();
}

const freshSeed = (): number =>
  ((crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 2147483646) + 1;

/** The running show: the host (state, loop, save) and the showrunner that rules its phases. */
interface Session {
  host: Host;
  show: Show;
  /** The key the remote's commands carry. The keyboard starts the show with it. */
  remoteKey: string;
  /** The remote's commands the showrunner hands to the screen, from the room or the keyboard. */
  feed: CommandFeed;
  /** The clock the host and the showrunner run on, which the flight is timed by. */
  clock: Clock;
  /** Every AI exchange and accepted plan of this show, for the audit page the finale links to. */
  audit: AuditLog;
}

const selectPhase = (state: { phase: string }): string => state.phase;

/** What the stage says when the remote asks for something this build does not have yet. */
const NOT_BUILT: Partial<Record<Command['type'], string>> = {};

/** How the stage starts over: the page reloads with no save, so a new show and a new room open. A test swaps it. */
export const stagePage = {
  reload: (): void => {
    window.location.reload();
  },
};

/** How long the "not built" notice stays up, in real milliseconds. */
const NOT_BUILT_MS = 8000;

/** The stage's keys: each sends the command the remote's button sends, and K shows the remote's link.
 * M, the sound's own key, is the sound control's (`useStageAudio`). */
function useShortcuts(input: { session: Session; togglePairing: () => void }): void {
  const { session, togglePairing } = input;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || isTyping(event)) return;
      if (event.key.toLowerCase() === PAIR_KEY && !event.shiftKey) {
        event.preventDefault();
        togglePairing();
        return;
      }
      const shortcut = shortcutFor(event);
      if (shortcut === null) return;
      const state = session.host.store.getState();
      const body: RemoteBody | null = shortcut.body({
        phase: state.phase,
        paused: state.paused,
        disaster: state.phase === 'running' ? drawDisaster(state) : null,
        roundOpen: state.round !== null,
      });
      if (body === null) return;
      event.preventDefault();
      session.show.handle({
        ...body,
        id: newCommandId(),
        uid: 'stage',
        ts: Date.now(),
        key: session.remoteKey,
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [session, togglePairing]);
}

/** The lobby while the show waits to start, Mission Control from then on; one room throughout. */
function Live({
  session,
  service,
  planner,
  explainer,
  map,
  audioEnv,
  sourceUrl,
}: {
  session: Session;
  service: RoomService;
  planner: Planner;
  explainer: Explainer | undefined;
  map: MapStyle;
  audioEnv: () => AudioEnv;
  sourceUrl: string | null;
}) {
  const { host, show, feed, remoteKey } = session;
  const sound = useStageAudio(host.store, audioEnv);
  const phase = useSlice(host.store, selectPhase);
  const [pairing, setPairing] = useState(false);
  const [notBuilt, setNotBuilt] = useState<string | null>(null);
  const { room, players, problem } = useStageRoom({
    service,
    show,
    store: host.store,
    remember: host.remember,
  });
  const link = joinUrl(window.location.origin, room.status === 'open' ? room.roomId : null);
  const hostNotices = useHostNotices(host);
  const notices: Notice[] = [...hostNotices];
  if (room.status === 'failed' || problem !== null) {
    notices.push({
      id: 'room-failed',
      text:
        room.status === 'failed'
          ? `The room could not be opened, so no phone can join. ${room.problem}`
          : (problem ?? ''),
    });
  }
  if (notBuilt !== null) notices.push({ id: 'not-built', text: notBuilt });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = feed.subscribe((command) => {
      if (command.type === 'mute') {
        sound.audio.setMuted(command.payload.muted);
        return;
      }
      if (command.type === 'reset') {
        // Reset is a new show: stop this one, forget its save, and open the stage again (a new room code).
        show.stop();
        host.stop();
        clearSaves(window.localStorage);
        stagePage.reload();
        return;
      }
      const text = NOT_BUILT[command.type];
      if (text === undefined) return;
      setNotBuilt(text);
      clearTimeout(timer);
      timer = setTimeout(() => {
        setNotBuilt(null);
      }, NOT_BUILT_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [feed, sound.audio, show, host]);
  // Stable, so the key listener is not taken off and put back by the re-render the first key press causes
  // (it unlocks the sound): a listener removed while its event is being dispatched never hears that event.
  const togglePairing = useCallback(() => {
    setPairing((on) => !on);
  }, []);
  useShortcuts({ session, togglePairing });

  const pair = pairing ? (
    <RemotePair
      link={
        room.status === 'open' ? directorLink(window.location.origin, room.roomId, remoteKey) : null
      }
    />
  ) : null;
  return (
    <>
      {phase === 'lobby' ? (
        <Lobby joinUrl={link} room={room} players={players} problem={problem ?? notBuilt} />
      ) : (
        <Running
          session={session}
          joinUrl={link}
          notices={notices}
          planner={planner}
          explainer={explainer}
          players={players}
          map={map}
          sourceUrl={sourceUrl}
        />
      )}
      <SoundToggle view={sound.view} toggle={sound.toggleMute} />
      {pair}
    </>
  );
}

/** The effects' colours, named as theme tokens; the layer resolves them when it draws. */
const FX_PALETTE: PaletteSource = {
  snow: v.colour.text,
  flash: v.colour.bad,
  tag: v.colour.panel,
  tagText: v.colour.text,
  confetti: [v.colour.good, v.colour.warn, v.colour.bad, v.colour.info, v.colour.accent],
};

/** The little helper the takeover draws: running in a panic, with small ones scattering behind it. */
const renderMascot: RenderMascot = (variant, running) => (
  <Mascot
    variant={variant}
    running={running}
    {...(variant === 'panic' ? { label: 'An elf running in a panic' } : {})}
  />
);

function Running({
  session,
  joinUrl: link,
  notices,
  planner,
  explainer,
  players,
  map,
  sourceUrl,
}: {
  session: Session;
  joinUrl: string;
  notices: Notice[];
  planner: Planner;
  explainer: Explainer | undefined;
  players: readonly PlayerRecord[];
  map: MapStyle;
  sourceUrl: string | null;
}) {
  const { host, show, clock, feed, audit } = session;
  const scene = useLiveScene(host.store, host.shadow);
  // The AI's line for each disaster, written down for the audit as it is asked for.
  const recordedExplainer = useMemo(
    () =>
      explainer === undefined
        ? undefined
        : auditedExplainer(
            audit,
            explainer,
            () => host.store.getState(),
            () => clock.now(),
          ),
    [audit, explainer, host, clock],
  );
  const launched = useSyncExternalStore(
    (listener) => show.subscribe(listener),
    () => show.flight(),
  );
  // The phones hear the finale at the last city; the stage flies on, home to the North Pole.
  const [, homeward] = useState(0);
  const homeAt = launched === null ? null : takeoverEnd(launched);
  useEffect(() => {
    if (homeAt === null) return undefined;
    const wait = homeAt - clock.now();
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => {
      homeward((n) => n + 1);
    }, wait);
    return () => {
      clearTimeout(timer);
    };
  }, [homeAt, clock]);
  const flight = launched !== null && homeAt !== null && clock.now() < homeAt ? launched : null;
  const ending = useSyncExternalStore(
    (listener) => show.subscribe(listener),
    () => show.ending(),
  );
  const subscribe = useMemo<Subscribe>(() => (listener) => host.store.onEvent(listener), [host]);
  /** The takeover's words: the card's name and what happened, and the elf who played it, if one did. */
  const describeTakeover: DescribeTakeover = (disaster, by) => {
    const card = scene.state.content.disasters.find((d) => d.id === disaster);
    return {
      headline: `${card?.name ?? disaster}!`,
      line: card?.line ?? '',
      by: by === null ? null : (players.find((p) => p.uid === by)?.elfName ?? 'a player'),
    };
  };
  const readWalkers = useCallback((): WalkerScene | null => {
    const spots = stationSpots(document, window.innerWidth, window.innerHeight);
    if (spots === null) return null;
    const wishes = walkerWishes(
      host.store.getState(),
      (id) => players.find((p) => p.uid === id)?.elfName ?? 'a player',
    );
    return { wishes, spots };
  }, [host, players]);
  const dispatch = (action: Action) => {
    const result = host.store.dispatch(action);
    return isRejected(result) ? result : null;
  };
  if (flight !== null) {
    const { audienceWishes, content: game } = scene.state;
    const route = sleighRoute(game.cities);
    return (
      <ChristmasEve
        flight={flight}
        cities={route}
        now={() => clock.now()}
        delivered={scene.outcome?.delivered ?? scene.state.delivered}
        labels={cityLabels(audienceWishes, players)}
        wishLines={cityWishLines(audienceWishes, players, game.toys)}
        flat={map === 'flat'}
      />
    );
  }
  if (ending !== null) {
    return (
      <Finale
        ending={ending}
        sourceUrl={sourceUrl}
        onAudit={() => {
          openAuditReport(
            auditReport({
              log: audit,
              state: host.store.getState(),
              players,
              ending,
              now: new Date(),
            }),
          );
        }}
      />
    );
  }
  return (
    <FxLayer
      subscribe={subscribe}
      palette={FX_PALETTE}
      describeTakeover={describeTakeover}
      mascot={renderMascot}
      walkers={readWalkers}
    >
      <MissionControl
        scene={scene}
        joinUrl={link}
        dispatch={dispatch}
        queueDisaster={(disaster) => show.queueDisaster(disaster)}
        adoptPlan={(actions) => {
          const steps = show.adoptPlan(actions);
          recordAccepted(audit, host.store.getState(), steps);
          return steps;
        }}
        askHeadElf={() => auditedAsk(audit, host.store.getState(), planner, () => clock.now())}
        explainer={recordedExplainer}
        remote={feed}
        notices={notices}
        nameOf={(id) => players.find((p) => p.uid === id)?.elfName ?? 'a player'}
      />
    </FxLayer>
  );
}

/**
 * The one running host, started when the first screen subscribes and stopped when the last leaves,
 * so a screen that mounts twice (React's strict mode) never leaves a second loop running.
 */
const running: { session: Session | null; listeners: Set<() => void> } = {
  session: null,
  listeners: new Set(),
};

function subscribeToHost(listener: () => void): () => void {
  running.listeners.add(listener);
  if (running.session === null) {
    const clock = browserClock();
    const host = startHost({
      content,
      seed: showSeed(window.location.search, freshSeed),
      storage: window.localStorage,
      clock,
      phase: 'lobby',
    });
    // The showrunner holds the clock at Christmas Eve and runs the world's wishes and the disasters.
    // The remote's key is made here, new each time the stage opens. The stage's own keyboard carries it,
    // and the presenter's phone gets it from the link the K key shows.
    const remoteKey = crypto.randomUUID();
    const feed = createCommandFeed();
    const show = createShow({
      store: host.store,
      shadow: host.shadow,
      clock,
      remoteKey,
      roster: host.roster,
      delegate: (command) => {
        feed.emit(command);
      },
    });
    running.session = { host, show, remoteKey, clock, feed, audit: createAuditLog() };
    listener();
  }
  return () => {
    running.listeners.delete(listener);
    if (running.listeners.size === 0) {
      running.session?.show.stop();
      running.session?.host.stop();
      running.session = null;
    }
  };
}

const currentSession = (): Session | null => running.session;

/**
 * The stage: starts the host and the showrunner, opens the room, and draws the lobby until the show
 * starts (from the remote, or Space or Enter; every shortcut is in `shortcuts.ts`) and Mission Control after. The clock runs to Christmas
 * Eve and waits there for the launch. The room comes from the route, which picks the adapter.
 * Sound starts at the first click or key press, and the M key or the button mutes it.
 */
export function StageScreen({
  service,
  planner = playbookPlanner,
  explainer,
  map = 'globe',
  audioEnv = browserAudioEnv,
  sourceUrl = null,
}: {
  service: RoomService;
  /** Who writes the Head Elf's plans; the built-in playbook unless the route hands in the cloud's. */
  planner?: Planner;
  /** Who writes the Head Elf's one-line explanation of a round; without it the scripted line stands. */
  explainer?: Explainer;
  /** The Christmas Eve map: the globe, or the flat one when the page address asks for it. */
  map?: MapStyle;
  /** The browser's audio, storage and timers; a test hands in fakes. */
  audioEnv?: () => AudioEnv;
  /** The link to the source the finale shows with a QR code; null, the default, shows none. */
  sourceUrl?: string | null;
}) {
  const session = useSyncExternalStore(subscribeToHost, currentSession);

  if (session === null) {
    return (
      <KitTheme>
        <main>
          <h1>Starting the workshop…</h1>
        </main>
      </KitTheme>
    );
  }
  return (
    <KitTheme>
      <Live
        session={session}
        service={service}
        planner={planner}
        explainer={explainer}
        map={map}
        audioEnv={audioEnv}
        sourceUrl={sourceUrl}
      />
    </KitTheme>
  );
}
