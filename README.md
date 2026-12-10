# North Pole Mission Control

Santa's Workshop is in chaos, and only the room can save Christmas.

A live, multiplayer party game on a projector. The audience joins from their phones by scanning a
code. They send in wishes, play chaos cards that break the workshop, and tap together to fix it
before the sleigh launches. The presenter runs the show but cannot fix anything: if nobody plays,
Christmas is cancelled.

Built for the XI Holiday Vibe Coding Competition, 10 December 2026.

## How a show goes

1. **Join.** The stage shows a QR code. Every phone gets an elf name (keep it or type your own), three wishes and
   one face-down chaos card.
2. **Wishes.** A wish ("a drone for Denver") walks through the workshop's stations on the big screen,
   carried by the elf who sent it, and rides the sleigh on Christmas Eve.
3. **Chaos.** A card breaks something real in the simulation: the paint runs out, the conveyor jams,
   Blitzen goes missing. If the room plays no card, the Grinch plays one for them.
4. **Fix it together.** Every phone becomes one big **HELP FIX IT** button with a 20-second window.
   Fill the meter and the room fixes it, with the top helper named on the screen. Miss it and it stays
   broken.
5. **The Head Elf** is an AI planner (Gemini). During a disaster it reads the workshop and proposes a
   plan, with a reason for each step. The presenter can accept it, but accepting does nothing by itself:
   when the room's taps fill the meter, the plan is carried out on the workshop (parts reordered, teams
   on overtime, a toy moved up) along with the disaster's own fix. A plan never undoes a disaster the
   room missed, and if nobody taps, nothing happens.
6. **Christmas Eve.** The sleigh leaves the North Pole, flies the room's wishes round the globe and
   comes home. The finale says whether Christmas was saved, why, and who helped and who caused chaos.

Nobody playing always ends in **Christmas cancelled**, and a room that fixes every disaster always
saves it. Tests over 30 seeds pin both (`src/pathways.test.ts`).

## How AI was used

- **To build it.** Every line was written by AI agents (Claude Code). A coordinating session
  turned the spec into GitHub issues (78 in all) and ran each one in its own headless session, often five
  at once. Each session wrote the tests first, passed every gate (types, lint, module boundaries,
  tests, build, secret scan, browser end-to-end tests) and opened its own pull request (85 merged). The
  coordinator then played the live game in a browser, found what was wrong and filed the next round.
  [BUILD_JOURNAL.md](BUILD_JOURNAL.md) records what the AI got wrong at each step and what changed.
- **In the game.** The Head Elf's plans and the one-line explanation of each disaster come from
  Gemini on Vertex AI. Every AI plan is checked against the game's own simulation. When the model is
  slow or down, a built-in playbook stands in, and the screen says so.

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
