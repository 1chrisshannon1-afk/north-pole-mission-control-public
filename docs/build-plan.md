# Build plan

The order North Pole Mission Control gets built in, and the method. The work is tracked as issues
grouped under seven milestones. Show day is Thursday 10 December 2026; the code freezes at noon the
day before.

## Method

This project is built with an AI coding agent, deliberately and in the open. The method exists to
get senior-quality code out of that, without rework.

1. **Design before code.** The [spec](product-spec.md), the [architecture](architecture.md) and the
   [decisions](decisions.md) were written first. Code follows them, or they are changed first.
2. **One issue, one fresh session.** Each issue is small enough to build in a single sitting with a
   small context: the agent guide, the issue, the contracts and the module it touches. Sessions do
   not carry history into each other; the repository is the memory. Each issue's `model:` label
   names the model to build it with: the faster model for well-specified work, the stronger one
   only where the issue calls for judgement (the engine, its guarantees, the design pass and the
   Head Elf's verification).
3. **Contract, then tests, then code.** A module's shapes land in `contracts` before anything uses
   them. Tests are written from the spec and assert intended behaviour.
4. **The engine's guarantees are tests.** "Doing nothing fails" and "acting succeeds" are executable,
   so tuning is a matter of making them pass, not of opinion.
5. **Every commit passes the gate**: typecheck, lint, the module-boundary check, tests and a secret
   scan. Commits are small, single-purpose and written as conventional commits.
6. **One independent review per milestone**, by a reviewer that did not write the code. Findings are
   fixed in one batch.
7. **A build journal entry per milestone** ([BUILD_JOURNAL.md](../BUILD_JOURNAL.md)): what was asked
   for, what the agent got wrong, what changed because of it.

## Milestones

| Milestone | Day | Outcome |
|---|---|---|
| **M0 Foundations** | Thu 3 Dec | A phone scans a QR code and loads a page from the cloud. Every gate is in place before the first feature. |
| **M1 Engine** | Thu 3 Dec | The whole game runs headless and passes its guarantee tests. |
| **M2 Stage** | Fri 4 Dec | The solo golden path plays on a laptop with no network. |
| **M3 Room and phones** | Mon 7 Dec | Real phones join, wish, cause chaos and get both alerts. |
| **M4 Head Elf** | Mon–Tue 7–8 Dec | "Fix it" returns a verified plan in under four seconds; without a network, the labelled backup. |
| **M5 Christmas Eve** | Tue 8 Dec | The full golden path runs end to end from the remote. |
| **M6 Rehearsal and release** | Wed–Thu 9–10 Dec | Three clean timed run-throughs; the repository goes public. |

The weekend of 5–6 December is slack.

## Order

`contracts` comes first and alone. After it, the engine and the UI kit can be built side by side,
because neither imports the other. Stage screens need the engine. Phone screens need the room. The
Head Elf needs only the engine, so it can start any time after M1. No more than two issues are in
flight at once.

## If time runs short

Cut in this order:

1. Voice input (the Fix it button stays)
2. The globe, replaced by a flat map
3. The do-nothing ending and rewind (the ghost line stays)
4. Stage music (sound effects stay)
5. The phone remote (keyboard shortcuts stay)

Never cut: the engine, chaos cards, the Head Elf's verified plan, QR wishes, Readiness.

## Done means

- The issue's acceptance list is met, and shown by a test or a named manual check.
- The gate passes.
- Documents that the change makes untrue are corrected in the same commit.
- Nothing temporary is left behind.

## Going public

Before the repository's visibility changes: a secret scan over the full history, a licence check of
every dependency and asset, a README that takes a stranger from clone to playing in a minute, and
the live site switched to its capped post-show mode.
