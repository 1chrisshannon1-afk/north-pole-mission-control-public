import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CHAOS_TAKEOVER_MS,
  playerNameProblem,
  tidyName,
  type OpenRound,
  type PhoneAlert,
  type PlayerRecord,
} from '../../contracts';
import {
  browserEnv,
  createAlertTracker,
  createFeedback,
  type Feedback,
  type Unlocked,
} from '../../feedback';
import { newCommandId, type RoomService } from '../../room';
import { Badge, Button, Card, KitTheme, Meter } from '../../ui-kit';
import {
  alertNotes,
  causedDisaster,
  chaosButton,
  chaosChoices,
  audiencePlaces,
  myWishes,
  PENDING_MS,
  helpView,
  phoneFinale,
  wishPhaseNote,
  roundEnd,
  type RoundEnd,
  rollElfName,
  trackWish,
  sendStatus,
  wishesLeft,
  wishLimit,
  type Pending,
  type PhoneContent,
} from './model';
import { ChaosTakeover } from './ChaosTakeover';
import { FinaleCard } from './FinaleCard';
import { HelpFixScreen } from './HelpFixScreen';
import { phoneCss } from './phoneCss';
import {
  loadCard,
  loadFired,
  loadPlayer,
  loadSound,
  newPlayerId,
  saveCard,
  saveFired,
  savePlayer,
  saveSound,
  type PhoneStorage,
} from './session';
import { stageOutOfReach, useHelpFix } from './useHelpFix';
import { usePhoneRoom, type Link } from './usePhoneRoom';

export interface PhoneScreenProps {
  content: PhoneContent;
  service: RoomService;
  /** The room the link named, or null when the link named none. */
  roomId: string | null;
  storage: PhoneStorage;
  /** Randomness for the elf name, so a test can fix it. */
  random?: () => number;
  /** The time in milliseconds, so a test can fix it. */
  clock?: () => number;
  /** The alerts' vibration, sound, flash and wake lock, so a test can hand in fakes. Defaults to this browser's. */
  feedback?: Feedback;
  /** The link to the source the finale card shows; null, or none, shows no link. */
  sourceUrl?: string | null;
}

/** The step the phone is on: home, or one step of a wish, or the chaos cards. */
type View = 'home' | 'toys' | 'places' | 'send' | 'chaos';

/** How long the flash stays up if the player does not tap it away. */
export const FLASH_MS = 3000;

/** How long the takeover holds before HELP FIX IT, when a round opens: as long as the stage's, so the 20 seconds start together. */
export const ROUND_TAKEOVER_MS = CHAOS_TAKEOVER_MS;

/** HELP FIX IT ignores taps this long after the takeover leaves, so a tap meant for the takeover never counts. */
export const HELP_TAP_GUARD_MS = 500;

/** After a round closes the result card ignores every tap this long, so a mashing hand cannot dismiss it. */
export const ENDED_GUARD_MS = 1500;

/** After the result card closes, the whole phone ignores taps this long, so a tap meant for HELP FIX IT opens nothing. */
export const ENDED_SETTLE_MS = 700;

const LINK_TEXT: Record<Link, string> = {
  connecting: 'Connecting to the stage…',
  waiting: 'Joined. Waiting for the stage…',
  live: 'Live with the stage',
  offline: 'No connection. Showing the last update.',
  failed: 'Cannot reach the stage.',
  refused: 'The stage did not accept this phone.',
};

/** From the QR code to a wish on the big screen, then a live card for each wish. */
export function PhoneScreen(props: PhoneScreenProps) {
  const { roomId } = props;
  return (
    <KitTheme>
      <style>{phoneCss()}</style>
      <main className="np-phone">
        <h1 className="np-phone__brand">🎄 North Pole Mission Control</h1>
        {roomId === null ? (
          <p className="np-phone__note">
            This link has no room in it. Scan the code on the big screen to join.
          </p>
        ) : (
          <Room {...props} roomId={roomId} />
        )}
      </main>
    </KitTheme>
  );
}

/** Confetti pieces in the flash. Their places and colours are in the stylesheet. */
const CONFETTI = 12;

const defaultRandom = (): number => Math.random();
const defaultClock = (): number => Date.now();

function Room({
  content,
  service,
  roomId,
  storage,
  random = defaultRandom,
  clock = defaultClock,
  feedback: given,
  sourceUrl,
}: PhoneScreenProps & { roomId: string }) {
  const [player, setPlayer] = useState<PlayerRecord | null>(() => loadPlayer(storage, roomId));
  const [draft, setDraft] = useState(() => rollElfName(content, random));
  const [toyId, setToyId] = useState<string | null>(null);
  // Where the home screen's two buttons have taken the player: the toys, the places, the Send wish step, or the cards.
  const [view, setView] = useState<View>('home');
  const [cityId, setCityId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [now, setNow] = useState(clock);
  const [card, setCard] = useState<number | null>(() => loadCard(storage, roomId));
  const [feedback] = useState(() => given ?? createFeedback(browserEnv()));
  const [tracker] = useState(() => createAlertTracker(loadFired(storage, roomId)));
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const [flash, setFlash] = useState<PhoneAlert | null>(null);
  // The takeover for this phone's card: the disaster that stood when it was played, or null while none had.
  const [takeover, setTakeover] = useState<
    { before: string | null } | { name: string; mine: boolean } | null
  >(null);
  const [soundOn, setSoundOn] = useState(() => loadSound(storage));
  // The round this phone last saw open, the taps it put into it, and the card that says how it ended.
  const lastRound = useRef<OpenRound | null>(null);
  const [myTaps, setMyTaps] = useState<{ id: string; n: number }>({ id: '', n: 0 });
  const [ended, setEnded] = useState<RoundEnd | null>(null);
  // The result card takes no tap until its guard has passed; a shield then takes the taps that follow its close.
  const [endedLive, setEndedLive] = useState(false);
  const [settling, setSettling] = useState(false);
  const [tick, setTick] = useState(clock);
  const { link, snapshot, problem, send } = usePhoneRoom({ service, roomId, player });
  const uid = player?.uid ?? null;

  const helpFix = useHelpFix({ send, uid: player?.uid ?? '', link, clock });

  const closeTakeover = useCallback(() => {
    setTakeover(null);
  }, []);

  const openRound = snapshot?.round ?? null;
  const openId = openRound?.id ?? null;
  const lastClosed = snapshot?.lastRound;

  // A round opens: the chaos takeover first, then HELP FIX IT. It closes: say how it ended.
  // A layout effect, so the card is up before the first paint of the screen under the button.
  useLayoutEffect(() => {
    const seen = lastRound.current;
    if (seen !== null && seen.id !== openId) {
      setEnded(roundEnd(seen, lastClosed, myTaps.id === seen.id ? myTaps.n : 0));
      setEndedLive(false);
      lastRound.current = null;
    }
    if (openRound !== null && lastRound.current === null) {
      setEnded(null);
      setTakeover({
        name: helpView(content, openRound, 0).broke,
        mine: openRound.playerId === uid,
      });
    }
    if (openRound !== null) lastRound.current = openRound;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of round id is an event
  }, [openId]);

  // HELP FIX IT counts nothing until HELP_TAP_GUARD_MS after the takeover has left the screen.
  const takeoverUp = takeover !== null;
  const tapsFrom = useRef(Infinity);
  useEffect(() => {
    tapsFrom.current = openId === null || takeoverUp ? Infinity : clock() + HELP_TAP_GUARD_MS;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clock is read once, at the moment
  }, [openId, takeoverUp]);

  useEffect(() => {
    if (openId === null) return;
    const timer = setInterval(() => {
      setTick(clock());
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, [openId, clock]);

  const closeEnded = useCallback(() => {
    setEnded(null);
    setEndedLive(false);
    setSettling(true);
  }, []);

  useEffect(() => {
    if (ended === null) return;
    const live = setTimeout(() => {
      setEndedLive(true);
    }, ENDED_GUARD_MS);
    const timer = setTimeout(closeEnded, 6000);
    return () => {
      clearTimeout(live);
      clearTimeout(timer);
    };
  }, [ended, closeEnded]);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => {
      setSettling(false);
    }, ENDED_SETTLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [settling]);

  const turnOnAlerts = () => {
    void feedback.unlock().then(setUnlocked);
  };

  // The flash is drawn here; the feedback module only says when.
  useEffect(() => {
    const stop = feedback.onFlash(setFlash);
    return () => {
      stop();
      feedback.release();
    };
  }, [feedback]);

  useEffect(() => {
    if (flash === null) return;
    const timer = setTimeout(() => {
      setFlash(null);
    }, FLASH_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [flash]);

  // Each snapshot may earn this phone's wishes an alert; the tracker lets each of the two fire once.
  useEffect(() => {
    if (snapshot === null || uid === null) return;
    const alerts = tracker.observe(snapshot, uid);
    if (alerts.length === 0) return;
    saveFired(storage, roomId, tracker.given());
    for (const alert of alerts) feedback.alert(alert, { silent: !soundOn });
  }, [snapshot, uid, tracker, feedback, storage, roomId, soundOn]);

  // Let a just-sent wish's hold on the count lapse, so the host's snapshot becomes the truth again.
  useEffect(() => {
    if (pending === null) return;
    const timer = setTimeout(() => {
      setNow(clock());
    }, PENDING_MS + 1);
    return () => {
      clearTimeout(timer);
    };
  }, [pending, clock]);

  if (player === null) {
    const typed = tidyName(draft);
    const nameProblem = playerNameProblem(typed);
    return (
      <>
        <div className="np-phone__hero" aria-hidden="true">
          🧝
        </div>
        <h2>Your elf name</h2>
        <label className="np-phone__field">
          Keep this one or type your own
          <input
            className="np-phone__input"
            type="text"
            value={draft}
            autoComplete="off"
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
        </label>
        {tried && nameProblem !== null ? (
          <p className="np-phone__problem" role="alert">
            {nameProblem}
          </p>
        ) : null}
        <div className="np-phone__row">
          <Button
            variant="secondary"
            onClick={() => {
              setDraft(rollElfName(content, random));
              setTried(false);
            }}
          >
            New name
          </Button>
          <Button
            size="lg"
            onClick={() => {
              setTried(true);
              if (nameProblem !== null) return;
              const joined = { uid: newPlayerId(), elfName: typed };
              savePlayer(storage, roomId, joined);
              setPlayer(joined);
              turnOnAlerts(); // The Join tap is the gesture that lets the page make sound.
            }}
          >
            Join
          </Button>
        </div>
      </>
    );
  }

  const mine = myWishes(snapshot, player.uid);
  const left = wishesLeft({ limit: wishLimit(content), inSnapshot: mine.length });
  const sending = sendStatus({ pending, inSnapshot: mine.length, now });
  const over = snapshot?.phase === 'finale';
  const finale = phoneFinale(content, snapshot);
  const limit = wishLimit(content);
  const chosenToy = content.toys.find((toy) => toy.id === toyId);
  const chosenCity = content.cities.find((city) => city.id === cityId);
  const backHome = () => {
    setToyId(null);
    setCityId(null);
    setView('home');
  };
  const joinedStage = link !== 'failed' && link !== 'refused';
  // The host only takes a wish once the show runs, so until then the phone holds the button and says why.
  const canWish = left > 0 && snapshot?.phase === 'running' && joinedStage && sending !== 'waiting';
  const chaos = chaosButton({ snapshot, card, joined: joinedStage });
  const canPlayCard = chaos.open;
  const round = openRound;
  const notes = alertNotes(feedback.capabilities, unlocked);
  const flashed = flash === null ? null : snapshot?.wishes.find((w) => w.id === flash.wishId);

  const playCard = async (pick: number) => {
    if (!canPlayCard) return;
    const sent = await send({
      id: newCommandId(),
      uid: player.uid,
      ts: clock(),
      type: 'playChaosCard',
      payload: { card: pick as 0 | 1 | 2 },
    });
    if (!sent) return;
    saveCard(storage, roomId, pick);
    setCard(pick);
    setView('home');
    setTakeover({ before: snapshot?.lastDisaster ?? null });
  };

  const sendWish = async () => {
    if (toyId === null || cityId === null || !canWish) return;
    const sent = await send({
      id: newCommandId(),
      uid: player.uid,
      ts: clock(),
      type: 'makeWish',
      payload: { toyId, cityId },
    });
    if (!sent) return;
    setToyId(null);
    setCityId(null);
    setView('home');
    const at = clock();
    setNow(at);
    setPending({ expected: mine.length + 1, at });
  };

  return (
    <>
      <div className="np-phone__who" data-compact={view !== 'home' || over}>
        <p className="np-phone__name">
          You are <strong>{player.elfName}</strong>
        </p>
        <p className="np-phone__status" role="status" data-link={link}>
          {LINK_TEXT[link]}
        </p>
      </div>
      {problem === null ? null : (
        <p className="np-phone__problem" role="alert">
          {problem}
        </p>
      )}
      {helpFix.lost > 0 ? (
        <p className="np-phone__problem" role="alert">
          {stageOutOfReach(link)
            ? 'Lost the stage while helping.'
            : 'The stage did not get your taps.'}{' '}
          {String(helpFix.lost)} {helpFix.lost === 1 ? 'tap was' : 'taps were'} not counted.
        </p>
      ) : null}
      {round === null ? null : (
        <HelpFixScreen
          view={helpView(content, round, tick)}
          mine={myTaps.id === round.id ? myTaps.n : 0}
          onTap={() => {
            if (clock() < tapsFrom.current) return;
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')
              navigator.vibrate(10);
            setMyTaps((m) => ({ id: round.id, n: (m.id === round.id ? m.n : 0) + 1 }));
            helpFix.tap(round.id);
          }}
        />
      )}
      {ended === null || round !== null ? null : (
        <button
          type="button"
          className="np-end"
          data-tone={ended.tone}
          data-live={endedLive}
          aria-disabled={!endedLive}
          onClick={() => {
            if (endedLive) closeEnded();
          }}
        >
          {ended.tone === 'good' ? (
            <span className="np-flash__confetti" aria-hidden="true">
              {Array.from({ length: CONFETTI }, (_, i) => (
                <span key={i} className="np-flash__bit" />
              ))}
            </span>
          ) : null}
          <span className="np-end__emoji" aria-hidden="true">
            {ended.tone === 'good' ? '🎉' : ended.tone === 'warn' ? '🧝' : '🥶'}
          </span>
          <strong className="np-end__headline">{ended.headline}</strong>
          <span className="np-end__helped">{ended.helped}</span>
          <span className="np-end__close">Tap to close</span>
        </button>
      )}
      {settling ? <div className="np-shield" aria-hidden="true" /> : null}
      {sending === 'refused' ? (
        <p className="np-phone__problem" role="alert">
          The stage did not accept your last wish, so it was not counted. Try it again.
        </p>
      ) : null}
      {takeover === null ? null : (
        <ChaosTakeover
          name={
            'name' in takeover
              ? takeover.name
              : causedDisaster(content, takeover.before, snapshot?.lastDisaster ?? null)
          }
          others={'name' in takeover && !takeover.mine}
          {...('name' in takeover ? { ms: ROUND_TAKEOVER_MS } : {})}
          onClose={closeTakeover}
        />
      )}
      {flash === null ? null : (
        <button
          type="button"
          className="np-flash"
          data-kind={flash.kind}
          onClick={() => {
            setFlash(null);
          }}
        >
          <span className="np-flash__confetti" aria-hidden="true">
            {Array.from({ length: CONFETTI }, (_, i) => (
              <span key={i} className="np-flash__bit" />
            ))}
          </span>
          <span role="alert" className="np-flash__text">
            {flashed === undefined || flashed === null
              ? flash.kind === 'wrapped'
                ? 'Wrapped!'
                : 'Delivered!'
              : trackWish(content, flashed).line}
          </span>
          <span className="np-flash__close">Tap to close</span>
        </button>
      )}

      {finale === null ? null : (
        <FinaleCard finale={finale} uid={player.uid} sourceUrl={sourceUrl} />
      )}

      {view === 'home' ? (
        <>
          <div className="np-phone__home">
            <Button
              size="lg"
              disabled={!canWish}
              onClick={() => {
                setView('toys');
              }}
            >
              <span className="np-phone__big">🎁 Make a wish</span>{' '}
              <span className="np-phone__count">
                {wishPhaseNote(snapshot) ??
                  (sending === 'waiting' ? 'Sending…' : `${String(left)} of ${String(limit)} left`)}
              </span>
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={!canPlayCard}
              onClick={() => {
                setView('chaos');
              }}
            >
              <span className="np-phone__big">🎭 Cause chaos</span>{' '}
              <span className="np-phone__count">{chaos.note}</span>
            </Button>
          </div>
          {card !== null ? (
            <p className="np-phone__left" aria-live="polite">
              Your card is played. Watch the big screen.
            </p>
          ) : null}
        </>
      ) : null}

      {view === 'toys' ? (
        <section className="np-phone__step" aria-labelledby="np-wish-title">
          <h2 id="np-wish-title">Make a wish</h2>
          <p className="np-phone__left" aria-live="polite">
            <strong>{left}</strong> of {limit} left. Pick a toy.
          </p>
          <div className="np-phone__picks">
            {content.toys.map((toy) => (
              <button
                key={toy.id}
                type="button"
                className="np-pick"
                disabled={!canWish}
                onClick={() => {
                  setToyId(toy.id);
                  setView('places');
                }}
              >
                <span className="np-pick__emoji" aria-hidden="true">
                  {toy.emoji}
                </span>
                {toy.name}
              </button>
            ))}
          </div>
          <Button variant="quiet" onClick={backHome}>
            Back
          </Button>
        </section>
      ) : null}

      {view === 'places' ? (
        <section className="np-phone__step" aria-labelledby="np-wish-title">
          <h2 id="np-wish-title">Make a wish</h2>
          <p className="np-phone__left" aria-live="polite">
            {chosenToy === undefined ? '' : `${chosenToy.emoji} ${chosenToy.name} → `}pick a place
          </p>
          <div className="np-phone__picks">
            {audiencePlaces(content).map((city) => (
              <button
                key={city.id}
                type="button"
                className="np-pick"
                disabled={!canWish}
                onClick={() => {
                  setCityId(city.id);
                  setView('send');
                }}
              >
                {city.name}
              </button>
            ))}
          </div>
          <Button
            variant="quiet"
            onClick={() => {
              setView('toys');
            }}
          >
            Back
          </Button>
        </section>
      ) : null}

      {view === 'send' ? (
        <section className="np-phone__step" aria-labelledby="np-wish-title">
          <h2 id="np-wish-title">Make a wish</h2>
          <p className="np-phone__summary" aria-live="polite">
            {chosenToy === undefined ? '' : `${chosenToy.emoji} ${chosenToy.name}`} for{' '}
            {chosenCity?.name ?? ''}
          </p>
          <div className="np-phone__row">
            <Button
              variant="quiet"
              onClick={() => {
                setView('places');
              }}
            >
              Back
            </Button>
            <Button size="lg" disabled={!canWish} onClick={() => void sendWish()}>
              Send wish
            </Button>
          </div>
        </section>
      ) : null}

      {view === 'chaos' ? (
        <section className="np-phone__step" aria-labelledby="np-chaos-title">
          <h2 id="np-chaos-title">Cause chaos</h2>
          <p className="np-phone__left" aria-live="polite">
            {card !== null
              ? 'Your card is played. Watch the big screen.'
              : snapshot?.phase === 'running'
                ? 'Tap a face-down card. It is sent at once, and you only get one.'
                : 'Chaos cards open when the show is running.'}
          </p>
          <div className="np-phone__cards">
            {Array.from({ length: chaosChoices(content) }, (_, i) => (
              <button
                key={i}
                type="button"
                className="np-pick np-pick--card"
                aria-label={`Face-down chaos card ${String(i + 1)}`}
                aria-pressed={card === i}
                disabled={!canPlayCard}
                onClick={() => void playCard(i)}
              >
                <span className="np-pick__emoji" aria-hidden="true">
                  {card === i ? '💥' : '🃏'}
                </span>
                {card === i ? 'Played' : String(i + 1)}
              </button>
            ))}
          </div>
          <Button variant="quiet" onClick={backHome}>
            Back
          </Button>
        </section>
      ) : null}

      {view === 'home' ? (
        <>
          <div className="np-phone__row np-phone__toggles">
            <Button
              variant="quiet"
              onClick={() => {
                saveSound(storage, !soundOn);
                setSoundOn(!soundOn);
              }}
            >
              {soundOn ? '🔊 Sound on' : '🔇 Sound off'}
            </Button>
            {unlocked === null ? (
              <Button variant="quiet" onClick={turnOnAlerts}>
                🔔 Turn on alerts
              </Button>
            ) : null}
          </div>
          {notes.map((note) => (
            <p key={note} className="np-phone__note">
              {note}
            </p>
          ))}
        </>
      ) : null}
      <section className="np-phone__step" aria-labelledby="np-track-title">
        <h2 id="np-track-title">Your wishes</h2>
        {mine.length === 0 ? (
          <p className="np-phone__left">Nothing yet. Tap Make a wish.</p>
        ) : (
          <ul className="np-phone__tracking">
            {mine.map((wishEntry) => {
              const card = trackWish(content, wishEntry);
              return (
                <li key={card.id}>
                  <Card
                    title={`${card.emoji} ${card.title}`}
                    tone={card.tone}
                    badge={<Badge tone={card.tone}>{card.stage}</Badge>}
                  >
                    <p className="np-phone__line">{card.line}</p>
                    <Meter
                      label="Progress"
                      value={card.percent}
                      tone={card.tone}
                      format={(n) => `${String(n)}%`}
                    />
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
