# Deploying to your own cloud project

This takes a clone of the repository to its own cloud project. Nothing here needs a key file: you
sign in as yourself, and the service runs as its own identity ([architecture](architecture.md),
"Secrets and configuration"). The project is dedicated to this game and costs nothing at rest:
Firestore and Cloud Run bill by use, and nothing runs when no show is on.

This page covers the cloud foundation, then [deploying the service](#deploy-the-service) and its
[cold start](#cold-start).

## What you need

- A Google account that can create projects and is an administrator of a billing account.
- The [`gcloud` command line tool](https://cloud.google.com/sdk/docs/install), signed in with
  `gcloud auth login`. Do not use `gcloud auth activate-service-account` and do not set
  `GOOGLE_APPLICATION_CREDENTIALS`.
- A project id you choose. Ids are global, so pick one that is yours.
- The address the site will be served from, over https. Until the service is deployed you may not
  know it. Run the script with your best guess, then run it again with the real address; the key's
  restriction is updated, nothing else changes.

## Run it

```sh
export PROJECT_ID=<your project id>
export BILLING_ACCOUNT=<your billing account id>   # gcloud billing accounts list
export SITE_ORIGIN=https://<the site's address>
scripts/bootstrap-cloud.sh
```

These values are read from the environment and never written to a file in the repository. If you
keep them in `.env`, it is ignored by git (`.env.example` lists the names).

Optional: `REGION` (default `us-central1`; the Firestore location, while Vertex AI is called at `global`, see `VERTEX_LOCATION`), `BUDGET_AMOUNT`
(default `20USD`; use your billing account's currency).

The script is idempotent. Each step looks first, then either says `ok:` for what it found or
`created:` for what it made. Running it again after a success prints no `created:` line. A
Firestore database's location cannot be changed after it exists, so the script leaves an existing
one alone.

## What it sets up

| Step                    | Result                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| Project and billing     | The project, linked to your billing account.                                                         |
| APIs                    | Firestore, Vertex AI, Identity Toolkit (sign-in), API keys, Billing Budgets, IAM.                    |
| Firestore               | A native-mode `(default)` database.                                                                  |
| Time-to-live            | Documents in a `rooms` collection are deleted after the time in their `expiresAt` field.             |
| Anonymous sign-in       | Turned on, so a phone can join with no account.                                                      |
| Service identity        | `north-pole-service`, holding `aiplatform.user`, `datastore.viewer` and `firebaseauth.viewer` only. |
| Web API key             | `north-pole-web`, usable only from `SITE_ORIGIN` and only for sign-in and Firestore.                 |
| Budget alert            | `north-pole-budget`, with emails at 50%, 90% and 100% of the amount.                                 |

What each role is for: `aiplatform.user` lets the service call the model, `datastore.viewer` lets
it read rooms (the host's browser writes them, under the security rules), and
`firebaseauth.viewer` lets it check a sign-in token against the project's users.

A budget alert warns; it does not stop spending. The game's own call caps do that
(architecture, ground rule 11).

Time-to-live deletes a room document, not the documents under it. The room's `players`,
`commands` and `public` documents are left until a policy covers them, which needs an `expiresAt`
on each.

## Check it

- **Runs twice.** Run the script again. It exits 0 and prints no `created:`.
- **No key file.** `gcloud iam service-accounts keys list --iam-account=north-pole-service@$PROJECT_ID.iam.gserviceaccount.com --managed-by=user`
  prints nothing. The script also stops with an error if it finds a user-managed key.
- **Budget alert.** In the console, open Billing, then Budgets & alerts, and find
  `north-pole-budget`.
- **Time-to-live.** `gcloud firestore fields list --collection-group=rooms --filter='ttlConfig:*' --project=$PROJECT_ID`
  lists `expiresAt`. A new policy can take several minutes to become active.
- **API key.** `gcloud services api-keys list --project=$PROJECT_ID` shows `north-pole-web`; the
  console shows its website restriction under APIs & Services, Credentials.

To read the key string for the site's configuration:
`gcloud services api-keys get-key-string $(gcloud services api-keys list --filter='displayName=north-pole-web' --format='value(name)' --project=$PROJECT_ID) --project=$PROJECT_ID`.
It is a public identifier, restricted to your site, but still keep it out of the repository.

## Deploy the service

After the cloud foundation exists, one command builds the container in Cloud Build and rolls out the
Cloud Run service `north-pole`:

```sh
export PROJECT_ID=<your project id>
npm run deploy          # scripts/deploy.sh; REGION defaults to us-central1
```

It prints the service's deterministic address, `https://north-pole-<project number>.us-central1.run.app`,
not the older hash-style one `gcloud run services describe` reports. Open the stage, and make its QR code,
at that address. The web API key is restricted to `SITE_ORIGIN`, so that address must match: if it does
not, run `scripts/bootstrap-cloud.sh` again with `SITE_ORIGIN` set to it.

Cloud Run reserves some paths ending in `z` (`/healthz` among them) and answers them itself with a 404, so
the health route is `/api/health`.

What it does: turns on the Cloud Run, Cloud Build and Artifact Registry APIs; reads the public web
key; and deploys with the `north-pole-service` identity, no minimum instances (it scales to zero),
at most three, startup CPU boost, and open to the internet, because phones carry no account. It opens
the service with `--no-invoker-iam-check` rather than an `allUsers` grant, so it also works in an
organization whose domain-restriction policy refuses `allUsers`. The key,
`FIREBASE_AUTH_DOMAIN` and `FIREBASE_PROJECT_ID` are handed to the service as environment variables
and reach browsers only through `GET /api/config`. The built site contains no project identifier,
which a test checks.

The finale's QR code and link to the source come from `SOURCE_URL`, an https address of this repository.
Export it before `npm run deploy` and the script hands it to the service (`GET /api/config` serves it as
`sourceUrl`); leave it unset and the finale shows no link and no code. A value that is not an https address
stops the script, and the service refuses to start with one. A later deploy that does not set it removes it.
`POST_SHOW=on` works the same way, for [post-show mode](#post-show-mode).

The service serves `GET /api/health`, `GET /api/config`, `POST /api/plan` and `POST /api/explain` (below), and the site at `/stage`, `/join` and
`/director`. The container is built from the `Dockerfile` in two stages and runs as the base image's
unprivileged `node` user. To run it locally: `docker build -t north-pole . && docker run -p 8080:8080 north-pole`
(with no Firebase variables it reports `{"firebase":null}` from `/api/config`).

## Security rules

The room's security rules are `firestore.rules` ([architecture](architecture.md), "The room"). They
are tested against the Firestore emulator, and deploying them is one command, run by the operator:

```sh
export PROJECT_ID=<your project id>
npm run deploy:rules    # scripts/deploy-rules.sh; sign in first with `npx firebase login`
```

It deploys the rules and nothing else: not the service, not the data. Until it has run, the cloud
project's rules are whatever the project had, which for a new Firestore database is closed to every
browser, so a phone cannot join. Run it before the first show, and again whenever `firestore.rules`
changes.

To run the tests that need the emulators (the rules, and the Firestore adapter against the shared
contract suite), install a Java runtime (version 21 or later) and run `npm run test:emulator`. CI
runs it on every push.

## What a show costs in reads and writes

An estimate, not a measurement: the cloud room has not yet run a show. Firestore bills each document
read, write and delete. A five-minute show with 50 phones, using these assumptions:

- The host writes the snapshot at most once a second, and only when it changed (the busiest case:
  300 writes). Each write is delivered to the 50 phones and the host's own listener.
- Each phone sends one command every 25 seconds on average: 12 in five minutes (wishes, chaos
  cards), so 600 in all.
- The rules look up the room on every snapshot write (1 read), and the room and the player's record
  on every command (2 reads); a rules lookup bills as a read.

| What | Count | Writes | Reads |
|---|---|---|---|
| Open the room, then its phase changing 4 times | 5 | 5 | 0 |
| 50 phones join: read the room, read their record, write it (the rules look up the room) | 50 each | 50 | 150 |
| Snapshot writes, once a second for 300 s | 300 | 300 | 300 (rules) |
| Each snapshot delivered to 50 phones and the host | 300 × 51 | 0 | 15,300 |
| Commands written: 600 | 600 | 600 | 1,200 (rules) |
| The host reads each command and each player record once | 600 + 50 | 0 | 650 |
| Phase updates, rules lookup | 4 | 0 | 4 |
| **Total** | | **about 955** | **about 17,600** |

Firestore's free quota is 50,000 reads and 20,000 writes a day, so one show of this size fits in it
with room for two more. Check the quota and prices on the
[Firestore pricing page](https://firebase.google.com/pricing) before relying on them. The two numbers
that move the total are the phones and the snapshot rate, because each snapshot is read once per
phone: reads are about `300 × (phones + 1)`, plus about `3 × phones × commands each` for commands.
Writing the snapshot only when it changed makes the 300 writes a ceiling, since the game's clock is
what changes it. Nothing is deleted by the app. A room document expires through the time-to-live
policy above; its `players`, `commands` and `public` documents stay until a policy covers them.

## Checking two real phones

This needs the deployed stage, so the operator runs it after `npm run deploy:rules` and
`npm run deploy`:

1. Open `<service address>/stage` on a laptop. The lobby shows a room code and a QR code, and no
   "Offline" banner. A banner means `/api/config` named no project or the sign-in failed, and says
   which.
2. Open `<service address>/join?room=<code>` on two phones, on cellular rather than the stage's
   network, and give each an elf name. The stage's lobby lists both.
3. Start the show. Each phone makes a wish; the stage shows both, and each phone's tracker shows its own.
4. Record the date, the phones and the result below.

| Date | Phones | Result |
|---|---|---|
| *not yet run: needs the deployed service and rules* | | |

## The plan endpoint and its cost

`POST /api/plan` is the Head Elf's one model call. In order, it checks the `Authorization: Bearer`
sign-in token (signature, issuer and audience against `FIREBASE_PROJECT_ID`), that the token's user
is the `hostUid` of the room named in the `X-Room-Code` header (read from Firestore as the service,
with `datastore.viewer`), and the caps; only then it calls Vertex AI as the service's own identity
(`aiplatform.user`, no key) with the answer constrained to the plan schema and a 3.5-second limit.
Every refusal comes before the model call, and a check that cannot be made refuses.

| Answer | When |
|---|---|
| 200, a `Plan` with `source: "ai"` | The model's answer matched the schema |
| 400 `badRequest` | No or malformed room code, or a body that is not `{ "brief": ... }` |
| 401 `unauthorized` | No token, or one that is forged, expired or for another project |
| 403 `notHost` | The caller does not host that room, or there is no such room |
| 429 `capReached` | The room's or the day's cap is used up, or [post-show mode](#post-show-mode) is on |
| 502 `invalid` / `unreachable` | The model's answer broke the schema / the model call failed |
| 503 `unavailable` | No cloud project is configured, or Firestore or the cap counter could not be read |
| 504 `timeout` | The model took longer than 3.5 seconds |

Settings, all optional (the defaults need no change to `scripts/deploy.sh`):

| Variable | Default | Meaning |
|---|---|---|
| `PLAN_MODEL` | `gemini-3.5-flash` | The Vertex AI model. Use a model that accepts `thinkingBudget: 0` and a JSON Schema response. |
| `VERTEX_LOCATION` | `global` | Where Vertex AI is called. `global` uses the host `aiplatform.googleapis.com`; a region uses `<region>-aiplatform.googleapis.com`. |
| `PLAN_CAP_PER_ROOM` | `20` | Calls per room. |
| `PLAN_CAP_PER_DAY` | `500` | Calls per UTC day, all rooms. |
| `POST_SHOW_MODE` | unset (off) | `on` turns the model off: see [post-show mode](#post-show-mode). Any other value but `off` stops the service starting. |

The caps are counted in each instance's memory, so a restart starts them again and the real bound
is the caps times the instances (at most three). A call is counted before it is made. The prompt is
`service/prompt.ts`, versioned (`plan-v2`); every call writes one JSON log line with the outcome,
latency, model, prompt version and token counts, and never the brief, the plan, a uid or a room code.
An `unreachable` line also carries `upstreamStatus` (Vertex AI's HTTP status, null when no answer came)
and `upstreamMessage` (its error message, cut to 300 characters).

**Why `global` and `gemini-3.5-flash`:** on 2026-12-02, with the project's own credentials,
`gemini-2.5-flash` and `gemini-2.0-flash-001` answered `404 Publisher model ... was not found or your
project does not have access to it` in `us-central1`, `us-east5` and `global`, although the publisher
model list names them. `gemini-3.5-flash` in `global` answered 200 to the service's own request shape
(JSON Schema, `thinkingBudget: 0`). If the model stops answering, read `upstreamMessage` in the log first.

### Cost per call

Read the token counts from the log (`jsonPayload.inputTokens`, `outputTokens`) of a live call, and
the model's current prices from the Vertex AI pricing page. The input is the system prompt, the brief
(at most about 1,500 tokens) and the plan schema, about 2,200 tokens in all; the plan is a few hundred.
Thinking is off, so no thinking tokens are billed.

| Measured | Input tokens | Output tokens | Cost per call | Notes |
|---|---|---|---|---|
| 10 live calls, global, 2026-12-02 | 2,214 mean (2,203 to 2,233) | 284 mean (226 to 365) | about $0.006 | `gemini-3.5-flash`, prompt `plan-v2`, called directly with the service's request shape, one call after each of ten disasters. Priced at $1.50 per million input and $9.00 per million output tokens, as listed by third-party price trackers on 2026-12-02; check the Vertex AI pricing page before relying on it. |
| The longest plan seen | 2,233 | 381 | about $0.007 | A five-step plan. At the default caps (500 calls a day) a full day costs at most about $3.50. |

### The explanation call

`POST /api/explain` is the Head Elf's second model call: one line, in character, when a round opens
(what broke, what it cost, why this fix). It sits behind the same gate as `/api/plan` (sign-in
token, host check, post-show mode) and takes from the same per-room and per-day caps, so a show's
rounds and plans share the 20 calls a room has. It uses `PLAN_MODEL` and `VERTEX_LOCATION`, adds no
resource, secret or variable, and logs one line with `event: "explain"` and token counts. The request
holds only the disaster, two percentages and the fix's label; the answer is one JSON field of at most
200 characters, and the stage refuses a line that names another fix. If it does not answer within
`planTimeoutSeconds` (4 seconds), or there are no host credentials, the scripted line stands and the
badge says "scripted".

| Measured | Input tokens | Output tokens | Cost per call | Notes |
|---|---|---|---|---|
| *not yet measured live* | about 350 (prompt `explain-v1`, a short JSON message and the one-field schema) | about 50 | about $0.001 | An estimate at the plan call's prices ($1.50 and $9.00 per million tokens), not a measurement; read `inputTokens` and `outputTokens` from the first live `explain` log lines. Up to 5 rounds a show adds about $0.005; at the 500-call day cap the explanation calls add at most about $0.50. |

## Post-show mode

A public link must not be able to run up a bill once the show is over. Post-show mode is a switch on
the deployed service: with `POST_SHOW_MODE=on`, `POST /api/plan` makes no model call for anyone. It
answers `429 {"error":"capReached"}` to every request before it verifies a token or reads Firestore,
so it costs nothing and reveals nothing. The stage's Head Elf treats that refusal like any other:
it shows the **Backup playbook** badge and says the cloud could not be reached, and the game plays
on with the built-in planner. The cap is zero calls, not a smaller number, because the show is the
only time the model is wanted.

Turn it on, and off again, by redeploying. The operator runs this; nothing in this repository does:

```sh
export PROJECT_ID=<your project id>
POST_SHOW=on npm run deploy     # post-show mode: no model calls
npm run deploy                  # back to the show mode
```

`POST_SHOW` is `on`, `off` or unset; anything else stops the script before it deploys. The deploy
sets every environment variable afresh, so a deploy that does not say `POST_SHOW=on` turns the model
back on, with the caps above. A value other than `on` or `off` in `POST_SHOW_MODE` stops the service
starting, so a typo cannot leave the model running. To check it, `POST` anything to `/api/plan`
and expect 429; the log line for each refusal has `outcome: "capReached"` and `postShow: true`.

**The live site stays up, in this mode.** The stage, the phones and the director need no model, so
the public link stays up with the model off, and the build plan's "Going public" step is to switch
it to this mode before the repository's visibility changes. Cloud Run still scales to zero, so the
site costs nothing while nobody plays; each game costs only Firestore reads and writes, which the
free quota covers for a few shows a day (see above).

**Rooms expire, and the budget alert stands.** A room document is deleted by the time-to-live policy
on `expiresAt` (its `players`, `commands` and `public` documents stay until a policy covers them, so
they are not a bound on Firestore's size, only on the rooms that can be joined). The budget alert
`north-pole-budget` warns at 50%, 90% and 100% of `BUDGET_AMOUNT`; it does not stop spending, which
is why the model is switched off rather than left to the alert. Confirm both in the project before
going public with the commands under "Check it": they read the live project, which this change did
not touch, so they are the operator's.

## Cold start

The service scales to zero, so the first request after a quiet spell starts a container. Measure it
after the service has had no traffic for about fifteen minutes:

```sh
curl -s -o /dev/null -w '%{time_total}s\n' "$SERVICE_URL/api/health"    # the cold request
curl -s -o /dev/null -w '%{time_total}s\n' "$SERVICE_URL/api/health"    # a warm one, for comparison
```

| Measured | Cold first request | Warm request | Notes |
|---|---|---|---|
| Cloud Run, us-central1 | *not yet measured: the first deploy is run by the operator* | | Fill in with the date and the figures above, from a phone's network if you can. |
| Local container (`docker run`, no network) | 0.11 s from `docker run` to the first `/api/health` | | A floor for the process start only. It says nothing about Cloud Run's scheduling, image pull or network. |

If the cold request is too slow for the stage, set `--min-instances=1` in `scripts/deploy.sh` for the
day of a show. It costs a little while the instance is idle.

## Optional hardening

If your organisation allows it, forbid key creation for the whole project, so one can never be
made by mistake:

```sh
gcloud resource-manager org-policies enable-enforce iam.disableServiceAccountKeyCreation --project=$PROJECT_ID
```

## Tearing down

`gcloud projects delete $PROJECT_ID` removes everything, and stops the billing. The project can be
restored for 30 days.
