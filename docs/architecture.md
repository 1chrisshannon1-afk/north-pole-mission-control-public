# Architecture

How North Pole Mission Control is put together, and the rules its code follows. What it does is in
[product-spec.md](product-spec.md). Why each choice was made is in [decisions.md](decisions.md).

## The shape

The stage's browser tab is the **host**. It runs the simulation and is the only writer of game
state, the way a party game's shared screen is. Phones and the presenter's remote never change
state. They send **commands** into a shared room, and the host decides what each one does. The host
publishes a small **public snapshot** that the phones read. One small service serves the site and
makes the model call. Nothing ticks on a server.

```mermaid
flowchart LR
  subgraph Browsers
    P[Phones<br>/join]
    R[Remote<br>/director]
    H[Host<br>/stage<br>engine + showrunner]
  end
  F[(Firestore room)]
  S[Service<br>Cloud Run]
  V[Vertex AI]

  P -- commands --> F
  R -- commands --> F
  F -- commands --> H
  H -- public snapshot --> F
  F -- snapshot --> P
  H -- "POST /api/plan, /api/explain" --> S --> V
```

Three consequences fall out of that shape. It costs almost nothing to run. The whole show works
offline on one laptop. And a clone of this repository runs with no cloud account at all.

## Ground rules

1. **One owner of state.** The host owns the game. The room carries commands in and a snapshot out.
2. **One action pipeline.** Every change, whether from a button, the remote, a disaster card or the
   AI's plan, is an `Action` from the contracts, applied by the engine. Every surface gets the same rules.
3. **The engine is pure.** No clock, network, DOM or unseeded randomness. The same seed and actions
   give the same result, so replay, rewind and tests are exact.
4. **Modules meet only at their public interface** (`index.ts`). The build fails on a reach into
   another module's internals.
5. **Contracts are defined once**, as schemas, and every side imports that one definition.
6. **Everything outside the host sits behind a port** with a real adapter and a local one.
7. **Status is honest.** Offline mode shows a banner. A plan card says whether the AI or the
   playbook wrote it. Failures are shown, never swallowed.
8. **The host never trusts a phone.** Limits and the remote's key are checked by the host.
9. **No personal data.** The only free text is a player's own name, which they may type or replace with a generated elf name. It goes through the `PlayerName` schema (a length cap and a small built-in profanity filter), and the room checks it again on join. Cities come from the list.
10. **No long-lived secrets.** See [Secrets and configuration](#secrets-and-configuration).
11. **Spending is bounded.** Model calls are capped per room and per day, and the caps fail closed.

## Modules

| Module | Its one job | May import |
|---|---|---|
| `contracts` | The shared shapes: GameState, Action, GameEvent, Command, PublicSnapshot, Plan, Content | nothing |
| `content` | Data only: toys and parts lists, stations, teams, reindeer, cities, the disaster deck (each card with its one fix), elf names, tuning numbers (the round numbers included) | contracts |
| `sim-core` | The engine: create, step, apply, forecast, and the playbook planner | contracts |
| `showrunner` | Runs the show: phases, the host loop, world wishes, the Grinch, the disaster rounds (one open at a time, the meter, the deadline, the cap and the calm between), chaos slots, per-phone limits, the shadow timeline, rewind, checkpoints | contracts, sim-core |
| `head-elf` | Builds the brief, asks a Planner, checks the plan against the engine, falls back to the playbook | contracts, sim-core |
| `room` | Commands in and snapshot out, as a port with Firestore and Local adapters; carries the phones' `helpFix` taps in, batched | contracts |
| `feedback` | Phone alerts: vibrate, jingle, flash, wake lock, each behind a capability check | contracts |
| `audio` | Stage sound: the synthesized loop and effects | contracts |
| `fx` | Stage effects driven by events: snow, confetti, walkers (the room's own wishes), flashes, the full-screen disaster takeover | contracts |
| `ui-kit` | Theme tokens and shared components (including the Mascot drawing) | nothing |
| `screens/stage` | Lobby, Mission Control, Christmas Eve, finale | the modules above, through their interfaces |
| `screens/phone` | Join, wish, track, chaos card | contracts, room, feedback, ui-kit |
| `screens/remote` | The presenter's remote | contracts, room, ui-kit |
| `service` | `POST /api/plan`, `POST /api/explain`, runtime config, static files | contracts |

## The engine

```ts
createGame(content, seed): GameState
step(state, simMinutes):   { state, events }
apply(state, action):      { state, events } | Rejected
forecast(state):           { readiness, shortfalls }   // runs a copy forward to Christmas Eve
planPlaybook(state):       Plan                        // deterministic greedy search over actions
```

- **Wishes.** World demand is held as counts per toy and region. The audience's wishes are tracked
  individually. The showrunner's own stream of world wishes (one every `worldWishSeconds`) enters the
  engine as wishes from the `world` player, so the engine tracks them one by one too; the screens and
  the public snapshot leave them out of the audience's list and count them with the world's.
- **Forecast.** `forecast` steps a copy of the game to Christmas Eve with no further actions and
  reads Readiness off the end: the share of all wishes that are built, wrapped and carried. The
  sleigh carries the share of wishes that the strength on duty is of the whole team's, and nothing
  in fog without a reindeer that guides through it. `shortfalls` lists, largest first, the stations
  where wishes are still waiting, the parts that block building, and the reindeer that cut the
  sleigh; together they account for every wish that misses it.
- **Launch.** On Christmas Eve `launch` loads the sleigh with what it can carry (the same capacity
  `forecast` uses; wishes board in the order they were made, the world's stream of wishes among
  them, and the counted world demand after them), flies the cities east to west
  from the date line, and ends the show: a `giftDelivered` per audience wish, a `cityDelivered` per
  city, then one `christmasOutcome`, saved when the delivered share reaches `savedReadinessPercent`,
  saved just (delivered, some gifts late) from `justSavedReadinessPercent`, and cancelled below that;
  the stage finale, the phone finale and the sound all read the same three tiers. The phase becomes the finale, so a second launch is rejected.
- **The flight.** The engine settles the launch at once; the show then plays it out. The showrunner
  makes a `Flight` (the route, when it began on the host's clock, `flightSecondsPerCity` a leg) from
  the launch's `cityDelivered` events. The stage takes the screen over with a globe drawn on a canvas
  (d3-geo, with Natural Earth land bundled in the build, so it needs no network), or a flat map when
  the address says `/stage?map=flat`. The sleigh reaches city `i` at `startedAt + (i + 1) * msPerCity`:
  that is the city's ping, and it is also the moment the showrunner's snapshot shows that city's gifts
  as delivered and, at the last city, the finale. Until then the snapshot holds the phase at Christmas
  Eve and shows the gifts as wrapped, so a phone says "delivered" when the stage pings its city, within
  one 100 ms tick plus the room's one-second snapshot interval. The counter climbs with the flight and
  ends on the true number; it is paced by distance flown, not by a count per city.
  The sleigh's path on the stage starts at the North Pole, visits the route's cities in order and
  flies one more leg back to the North Pole (the Pole is not a city and is not counted). The phones
  are told the finale at the last city; the stage keeps the takeover for the leg home and one leg's
  rest at the Pole (`takeoverEnd`), captioned "Leaving the North Pole" and "Home to the North Pole".
  At a city where a player in the room had a wish delivered, the caption names one of them and the
  toy.
- **Idle stations.** A station with nothing it can work on banks no work, and a stretch of minutes
  in which nothing can happen is crossed in one move, so a forecast takes a few milliseconds.
- **Recovery actions**, available to people and the AI alike: `assignTeam`, `cocoaBreak`,
  `reorder`, `searchParty`, `overtime`, `prioritize`, `repair`, and two for the round-based show,
  `nurseTeam` (brings back the elves an elf flu took out) and `clearFog` (ends a fog threat). The
  contracts carry the two new shapes; until the engine implements them they are refused like any
  unknown action, and the Head Elf's brief does not offer them.
- **Show actions**, available to the showrunner only: `addWish`, `playDisaster`, `setSpeed`,
  `pause`, `launch`.
- **Events** are the engine's only output besides state: a toy built, a wish wrapped, a disaster
  struck, stock running low, a reindeer found, a gift delivered, a city delivered, the Christmas outcome. The alert feed, effects, sound and
  phone alerts all subscribe to events. None of them reads another's state.
- **The shadow timeline** is a second game that receives the same wishes and disasters but no
  recovery actions. It draws the ghost line and plays the do-nothing ending.
- **State is plain data.** A checkpoint in the browser's local storage survives an accidental
  refresh.
- **The endings.** In the finale the stage shows how the show ended: saved or cancelled, final
  Readiness, the show's numbers, the Top Chaos Agent leaderboard, and a QR code and link to the
  source (`sourceUrl` in `GET /api/config`, set from `SOURCE_URL`; with none set, the link and the
  code are left out). The remote's *Do nothing* plays the shadow timeline's ending, and *Rewind*
  puts the show's own ending back. The do-nothing ending is drawn from a copy (the shadow game), so
  the real state is never touched and rewind returns exactly the state it had; the phones see the
  do-nothing ending in the snapshot until rewind.

## Rounds

The show is a run of disaster **rounds** (the rules are in the product spec). Who owns what:

| Part | Owner | How |
|---|---|---|
| Opening, closing and timing a round; one open at a time; the cap of disasters; the calm between; chaos slots; the Grinch's timing; refusing the presenter's fix | `showrunner` | It holds the clock, so it stamps `openedAt` and `deadline` in the host's milliseconds; the engine never reads a clock. It stops the game clock while a round is open. |
| The fix of each disaster | `content` and `sim-core` | A card's `fix` is data (a label and the recovery actions). `sim-core`'s `apply` applies those actions, so a fix is an ordinary action that any surface could send. |
| The taps | `room` | A phone sends `helpFix` { roundId, taps }, with a small batch limit so a phone can send several taps at once. The host checks the round id and adds the taps; a phone never decides the outcome. The presenter's F key is the `fixRound` remote command. |
| The one-line explanation | `head-elf` and `service` | The service asks the model for the line; `head-elf` shows a scripted line if the model is slow, and says which one it is. The model never picks the fix. |

Round state is plain data in the `GameState`: the open round (its id, the disaster, the phone that
played it if a phone did, when it opened, the taps so far, the tap target, the deadline and its
phase, `helping` or `tooSlow`), the history of closed rounds with each outcome (`fixedByRoom`,
`fixedByHeadElf`, `missed`), and each player's helper taps for Top Helper. The public snapshot
carries the open round so a phone can show HELP FIX IT. The round numbers (tap target, round
seconds, too-slow seconds, calm seconds, the most disasters) are tuning keys.

## The Head Elf

1. The host builds a compact brief: a summary of the state, the forecast's shortfalls, the playbook
   planner's plan and the Readiness it reaches as the baseline to match or beat, and the allowed
   actions as a JSON Schema generated from the contracts.
2. A `Planner` returns a `Plan`: one to five actions, each of which raises the forecast, a reason for each, a short narration.
3. The host checks the plan: it matches the schema, every action applies cleanly, and its forecast
   gain reaches the bar set by the playbook planner. A plan that passes is shown as the **AI plan**.
   One that fails, times out after eight seconds, or cannot be fetched is replaced by the playbook's
   plan and shown as the **Backup playbook**.
4. On approval, the actions go through the same pipeline as any button, one at a time, so the stage
   shows each landing and Readiness before and after. A dismissed plan changes nothing. The stage's
   route picks the Planner: the cloud's when `GET /api/config` names a cloud project, the playbook
   otherwise, and the plan card's badge always shows the plan's own `source`.

The question can be spoken: where the browser has the Web Speech API (Chrome) the panel shows a
microphone, and the transcript lands in the prompt box to be read before Ask sends it. It is matched
like typed text and never sent or kept; a browser without the API shows no microphone.

The model proposes; the engine verifies. The model never writes a number.

## The room

One room per show. Reset creates a new room, so nothing carries over from a rehearsal.

```
rooms/{room}                   host writes     { hostUid, phase, createdAt, expiresAt }
rooms/{room}/public/snapshot   host writes     phase, date, readiness, ghost, last disaster,
                                               audience wishes' status, player count, leaderboard,
                                               the open round
rooms/{room}/players/{uid}     player writes   { uid, elfName }, once; the key is the sign-in uid
rooms/{room}/commands/{id}     player/remote   { type, uid, payload, ts }, read by the host
```

- Browsers sign in anonymously. Whoever creates a room is its host. Security rules (`firestore.rules`)
  let only the host write the snapshot, and let a player write only their own player record and
  commands of the allowed shapes. The record's `uid` is the name the player goes by in the game, and
  a player's commands must carry it, so one player cannot act as another. Rooms are read by code and
  cannot be listed. The rules are tested against the emulator (`npm run test:emulator`).
- The host records every command id it has applied. A command delivered twice runs once.
- The port is `Room` and `RoomService` in `src/room`. The Local adapter runs the same port over a
  `BroadcastChannel` named for the room code, so a stage tab and a phone tab on one machine play
  together with no network. A guest that subscribes asks the host for the latest snapshot. Every
  adapter must pass the contract suite in `src/room/testing.ts`. The Firestore adapter
  (`src/room/firestore.ts`) passes it against the Auth and Firestore emulators. The stage and phone
  routes choose the adapter at run time from `GET /api/config` (`src/roomChoice.ts`): the Firestore
  room when the deployment has a cloud project and sign-in works, otherwise the Local room with a
  banner saying the room is on this machine only.
- The snapshot is written at most once a second, and only when it changed
  (`src/room/snapshotWriter.ts`). Changes inside the second collapse into one write of the newest.
- Rooms expire through a time-to-live policy.

## The service

A TypeScript service on Cloud Run that imports the contracts directly.

- `POST /api/plan` verifies the caller's sign-in token, confirms the caller is the room's host,
  applies the call caps, calls Vertex AI with structured output, and returns a `Plan`. The room is named
  in the `X-Room-Code` header; [deploy.md](deploy.md) lists the answers and settings.
- `GET /api/config` returns the deployment's public configuration (the Firebase web values and the
  link to the source), so the built site contains no project identifiers and one build runs anywhere.
- It serves the built site. One container, one deploy. It scales to zero.

## The front end

One Vite + React + TypeScript app with three lazily loaded routes: `/stage`, `/join` and
`/director`. The phone route carries no globe and no effects, so it loads fast on cellular.
Everything `/join` downloads is held under 150 KB gzipped, and `npm run bundle:phone` (part of
`npm run check`) fails the build past that. The phone module may not import `content`, so the route's
wiring (`src/phoneRoute.ts`) hands it the content, the room service and the room code from the link
(`/join?room=CODE`). Host
state lives in one store. Screens read through selectors and dispatch actions, and never mutate
state. Theme tokens live in one file.

## Secrets and configuration

This repository is public, so the design removes secrets instead of hiding them.

- **Model access is keyless.** The service calls Vertex AI as its own Cloud Run identity. There is
  no model API key to leak.
- **Browsers hold no secret.** They sign in anonymously, and the Firebase web configuration they
  receive is a public identifier, restricted to this site's address.
- **Deploys are keyless.** They run from a signed-in operator's machine. No service-account key
  file exists.
- **Any secret that does become necessary lives in Secret Manager** and is mounted into the service
  at deploy time. It never goes in the repository, a build artifact or a browser.
- **Configuration is not committed.** Deployment values come from the environment; `.env.example`
  lists the names with placeholders.
- **A secret scanner runs before every commit and in CI**, over the full history.

## Runs anywhere

- `npm install && npm run dev` starts the whole game with the Local room and the playbook planner.
  No accounts, no cloud, no keys.
- The Firebase emulator adds real phones on a local network.
- [deploy.md](deploy.md) takes a clone to its own Cloud Run and Vertex AI project.

## Tests

| Layer | What it proves |
|---|---|
| Engine | The same seed and actions give the same state. Parts used equal toys built × their parts lists. Stock never goes negative. |
| Engine guarantees | **Doing nothing is saved until a disaster hits** (a healthy start, across many seeds), and **a disaster left unfixed costs readiness, any two end below saved**. **Acting succeeds**: each disaster's fix wins back at least 80% of what it cost, and the golden path ends at the percentage the stage forecast at launch. |
| Showrunner | Per-phone limits; the disaster queue and rounds; the Grinch's timer; a repeated command runs once. All on a fake clock. |
| Head Elf | A weak, malformed or late plan is replaced by the playbook and labelled so. |
| Room | The Firestore adapter and the security rules, against the emulator. |
| End to end | The golden path in a real browser at 60× speed, a stage tab and a phone tab, on the local adapters. |
| By hand | Real iPhone and Android phones, projector sizes, the offline drill. |

## Third-party material

Everything shipped is original or permissively licensed, and listed in `CREDITS.md`: fonts under
the Open Font License, map data from Natural Earth, and a public-domain melody synthesized in the browser.
