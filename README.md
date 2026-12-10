# North Pole Mission Control

Santa's Workshop is in chaos, and only the room can save Christmas.

A live, multiplayer party game on a projector. The audience joins from their phones by scanning a
code. They send in wishes, play chaos cards that break the workshop, and tap together to fix it
before the sleigh launches. The presenter runs the show but cannot fix anything: if nobody plays,
Christmas is cancelled.

Built for the XI Holiday Vibe Coding Competition, 10 December 2026.

**Watch a full show, analysed and narrated by AI:** https://youtu.be/eNdudsCSiAw. Each show's replay is
posted to [this playlist](https://www.youtube.com/playlist?list=PLHsSlYl0R1ks), which the finale links
to.

## How a show goes

1. **Join.** The stage shows a QR code. Every phone gets an elf name (keep it or type your own), three wishes and
   one face-down chaos card.
2. **Wishes.** A wish ("a drone for Denver") walks through the workshop's stations on the big screen,
   carried by the elf who sent it, and rides the sleigh on Christmas Eve. Wishes also start a craze:
   each of the room's first 20 wishes orders ten more of that toy, so a busy room puts the elves
   behind (up to about 6 points of Readiness).
3. **Chaos.** A card breaks something real in the simulation: the paint runs out, the conveyor jams,
   Blitzen goes missing. If the room plays no card, the Grinch plays one for them.
4. **Fix it together.** Every phone becomes one big **HELP FIX IT** button with a 20-second window.
   Fill the meter and the room fixes it, with the top helper named on the screen. Miss it and it stays
   broken.
5. **The Head Elf** is an AI planner (Gemini). During a disaster the presenter asks it (H) and it
   proposes a plan, with a reason for each step. The presenter can accept it (A), but accepting does
   nothing by itself: when the room's taps fill the meter, the plan is carried out on the workshop
   (teams on overtime, a cocoa break, parts reordered, a toy moved up) along with the disaster's own
   fix. That is how the room catches up on the work its wishes added. A plan never undoes a disaster
   the room missed, and if nobody taps, nothing happens. How the AI works is below.
6. **Christmas Eve.** The sleigh leaves the North Pole, flies the room's wishes round the globe and
   comes home. The finale says whether Christmas was saved, why, and who helped and who caused chaos.

Nobody playing always ends in **Christmas cancelled**. A room that fixes every disaster saves it, and
a room of 30 that wishes, fixes every disaster and takes the Head Elf's plans saves it every time.
Tests over 30 seeds pin these (`src/pathways.test.ts`).

## The AI in the game, plainly

Two things on the stage are written by Gemini (`gemini-3.5-flash` on Vertex AI). Each has a badge that
says whether the AI wrote it, and a built-in version that stands in when it did not.

**1. The Head Elf's plan** (card badge: 🤖 AI plan, or 📖 Backup playbook).

- **What it is sent** ([`src/head-elf/brief.ts`](src/head-elf/brief.ts)): the workshop right now, as
  text. The date and hours to Christmas Eve; the Readiness forecast; what is losing wishes ("Blitzen:
  366 wishes"); every station's speed and downtime; every team's station, energy, share out sick, and
  overtime or break; parts in stock and on order; missing reindeer and fog. It also gets the list of
  allowed actions as a strict schema, and the plan the game's own rule-based planner (the playbook)
  would make.
- **What it can put in a plan:** only the nine actions a person could take (repair a station, move a
  team, cocoa break, overtime, reorder parts, search party, put a toy first, nurse a sick team, clear
  the fog), with the real names of teams, stations and parts. One to five steps, each with a reason,
  and a cheerful line for the audience.
- **How it decides** ([`service/prompt.ts`](service/prompt.ts)): it starts from the playbook's plan and
  changes, adds or drops a step only where it judges that wins back more. That is the judgement the AI
  adds: which teams to put on overtime or rest, how much to reorder, what to try first.
- **How the game decides whether to use it** ([`src/head-elf/headElf.ts`](src/head-elf/headElf.ts)):
  every AI plan is tested on a copy of the game before anyone sees it. The playbook's plan stands in,
  and the card says why, if the AI takes more than 8 seconds, cannot be reached, answers in the wrong
  shape, uses an action the game refuses, or would win back less than the playbook. So the AI proposes
  and the simulation checks: it can never make Christmas worse than the built-in rules would.
- **What it changes:** an accepted plan is carried out by the room's taps, so its steps (overtime,
  cocoa breaks, reorders) really speed the workshop up. Over 30 seeds, a room of 30 that wishes and
  fixes everything is saved 23 times without the plans and 30 times with them.

**2. The line under the headline when a disaster lands** (badge: AI, or scripted). Gemini is told the
disaster, how far Readiness fell, and the fix the rules chose, and writes one in-character line of at
most 200 characters about why it matters. The game refuses a line that names any other fix
([`src/head-elf/explain.ts`](src/head-elf/explain.ts)), so the AI explains the choice but never makes
it.

The AI is kept on a short leash on purpose: a live show cannot afford a plan that quietly wrecks the
workshop, so the AI advises, the simulation verifies, and the room does the work.

**Proof, after every show.** The finale links to an audit page
([`src/screens/stage/audit.ts`](src/screens/stage/audit.ts)): every wish from the room, every disaster
and how it ended, and for each AI call the exact text sent to Gemini, its raw answer and how long it
took, the Readiness the AI's plan and the rule book's plan each reach on a copy of the workshop, and
what the game chose. Every show also starts from a fresh random seed, so no two workshops, chaos draws
or plans are the same.

## How AI built it

- Every line was written by AI agents (Claude Code). A coordinating session
  turned the spec into GitHub issues (78 in all) and ran each one in its own headless session, often five
  at once. Each session wrote the tests first, passed every gate (types, lint, module boundaries,
  tests, build, secret scan, browser end-to-end tests) and opened its own pull request (86 merged). The
  coordinator then played the live game in a browser, found what was wrong and filed the next round.
  [BUILD_JOURNAL.md](BUILD_JOURNAL.md) records what the AI got wrong at each step and what changed.
- When a play-test felt wrong, the owner changed the rules in plain words (only the room can save
  Christmas; nobody playing must fail; the AI's plan must change the game) and the agents rebuilt it,
  with tests that pin each rule.

## Run it

With Node 20.19+ or 22.12+, and no accounts and no keys:

```sh
npm install
npm run dev
```

Then open the address it prints at `/stage` (the projector), `/join` (a phone) or `/director` (the
presenter's remote; press K on the stage for its link). Without a cloud project the room runs on one
machine, and the stage says so. [The runbook](docs/runbook.md) has the show script and every key.

## Read the design

- [Product spec](docs/product-spec.md): what it does
- [Architecture](docs/architecture.md): how it is built, and the rules the code follows
- [Decisions](docs/decisions.md): why, and what each choice cost
- [Build plan](docs/build-plan.md): the order and the method

## Licence

[MIT](LICENSE). Take it, run it, change it.
