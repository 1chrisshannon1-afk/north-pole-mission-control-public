# Build journal

One entry per milestone: what was asked for, what the AI got wrong, and what changed because of it.

## Before the first line of code (2 December 2026)

**Asked for:** a plan, not an app. Three passes with an AI agent, in this order: how it behaves,
how it is built, and the order to build it in.

**What changed along the way:**

- The first design ticked the simulation on a server. Asking "what happens when the venue's Wi-Fi
  dies?" moved the game into the stage's browser, which also removed most of the cost.
- "It must always succeed, but fail if nobody acts" could have been stage magic. It became two
  tests and a second planner that every AI plan has to beat.
- "What if nobody scans the code?" produced the Grinch and the world's wishes: the show runs alone.
- Letting players type their names was dropped once the question became "on a projector, in front
  of a room?"

**Result:** the documents in `docs/`, and the issues this repository is built from.

## M0 Foundations (2 December 2026)

**Asked for:** every gate in place before the first feature: a typecheck, lint, a module-boundary
check, tests, a build, a secret scan and commit hooks that run them, so a phone can load a page from
the cloud and nothing later can break the rules unnoticed.

**What the AI got wrong, and what changed:**

- The boundary check was green and blind. It read compiled imports only, so `import type` from
  another module's internals passed, and no test had a type-only case. The review found it by trying
  it. The check now reads type imports, with a fixture for each rule.
- The purity lint for the engine banned a list of names (`Date`, `Math.random`, `fetch`) and called
  that purity. `process`, `Intl`, `setImmediate`, `queueMicrotask`, `Atomics` and a dynamic
  `import()` all passed. They are banned now, with a case each.
- A speed test took one wall-clock sample, so a busy machine failed the commit hook. It now takes
  the best of five, as its two neighbours already did.
- A forecast tie-break used `localeCompare`, which reads the host's locale and would break "the same
  seed gives the same result" on another machine. It compares by code unit.

**Result:** the gates now refuse what the rules say they refuse, and each has a test that fails
without it.

## M1 Engine (2 December 2026)

**Asked for:** the whole game headless (create, step, apply, forecast, the sleigh) and a playbook
planner, with "always winnable, never free" proved by tests rather than claimed.

**What the AI got wrong, and what changed:**

- With the first content numbers, the workshop opened at 19% Readiness, not the spec's 61%: 500 of
  each part ran out within days. Raising the stock alone left five parts short at once, more
  reorders than a five-step plan can hold. The parts lists were rebalanced so plastic is the one
  scarce part, and the workshop now opens at about 61% for one reason a plan can fix.
- The first planner trusted the forecast's shortfalls. A wish waits for the first part it lacks and
  at the first station that cannot keep up, so the forecast hides the gap behind each gap, and plans
  stalled at 60%. The planner now audits stock and station capacity itself, and takes its
  structural fixes (parts, search parties, repairs) before forecasting again for the rest.
- The tuning made the season busier, and the forecast broke its own 5 ms budget. The engine was
  made faster without changing a single result: the same outputs, compared byte for byte over
  sixty seeds of play, before and after.
- One show in a few hundred lost to an early cookie-oven disaster, which left every team too tired
  for five actions to rest. Its energy loss went from 0.4 to 0.3.

**Result:** two guarantee suites over 200 seeds and disaster orders. Doing nothing is cancelled in
every one; the playbook's plan after each disaster recovers in every one; the scripted golden path
ends at 100%. The planner returns in about 20 ms on the busiest morning of the season.

## M2 Stage (2 December 2026)

**Asked for:** Mission Control on a projector, driven by the live game, so the solo golden path
plays on a laptop with no network: a disaster, manual fixes, Readiness back to 100%.

**What the AI got wrong, and what changed:**

- The stage never started the showrunner. The game ran past 24 December and the launch could not be
  reached, yet a test called "to 100%" was green, because it read the forecast and never the
  outcome. The stage now runs the showrunner, holds the clock at Christmas Eve, offers the launch and
  shows how the show ended, and the test ends on a `saved` outcome at 100%.
- The CHAOS button sent disasters straight to the engine, so two presses landed two disasters at one
  instant. It now goes through the show's queue.
- Three failures were documented as "the screen says so" and no screen read them: a save discarded
  at start, a save that cannot be written, and time dropped by a background tab. Each has a banner.
- The show's own world wishes appeared in the gold list of the audience's wishes. The screens now
  leave them out and count them with the world's.
- Readiness moved up to a second after a fix, a "Head Elf" button looked live and did nothing, and
  the Reindeer panel was empty. Readiness now follows an action at once, the button says "not yet",
  and the herd is listed by name.

**Result:** the stage plays the whole story offline, and each of these has a test that fails without
its fix.

## The rework and the finishing pass (3 to 9 December 2026)

**Asked for:** after the owner played it live: "it looks like there is always a problem", "do I always
have to click fix it", "not intuitive". Then: "if absolutely nobody participates, then it should
fail", and "I don't like that the presenter can step in to save Christmas."

**What the AI got wrong, and what changed:**

- The game opened failing on purpose, so the stage was red from the first second and only the
  presenter could fix it. It became rounds: a healthy start, one disaster at a time, and every phone
  a HELP FIX IT button.
- Driving the live site in a browser found what the unit tests could not: round times with a
  fraction of a millisecond that the contract refused, a clock that mixed two time sources, and a
  database rule that refused every new field the phones needed. That happened twice, so a test now
  checks the rule against the contract.
- A save made by an older build crashed the newer one on load, and a finished show reopened on its
  finale. Both are handled now, and Shift+R starts a new show.
- "Nobody plays" was measured, not assumed: across 12 seeds, 3 still ended "saved, just", and the
  presenter alone could save every show. An agent's first fix made every disaster several times
  stronger, which left a room that fixed everything 0.1 points above the line. The kept fix moves the
  ending lines from the measured ranges and takes every fix away from the presenter.

**Result:** five pathway tests over 30 seeds: nobody playing is always cancelled, the presenter alone
is always cancelled, and a room that fixes every round always saves Christmas.
