# Decisions

The choices that shaped this project, each with what it was chosen over and what it costs.
New decisions are added at the bottom as they are made.

## 1. The stage's browser runs the game

**Chosen over** a server that ticks the simulation and streams it to every screen.

A show has one shared screen and lasts a few minutes. Making that screen the single writer removes
the always-on server, the socket fan-out and the cost, and it makes offline mode the same code path
with different adapters. **Cost:** the game lives and dies with one browser tab, so it checkpoints
every second and restores on refresh.

## 2. One action pipeline for people and the AI

**Chosen over** letting the model edit state, or giving it its own set of tools.

A button, the remote, a disaster card and the Head Elf's plan all become the same `Action` values,
applied by the same engine function. The AI cannot do anything a person cannot, and every rule is
written once. **Cost:** every new capability has to be modelled as an action first.

## 3. A pure, deterministic engine

**Chosen over** simulation logic spread through components and timers.

No clock, no network, no hidden randomness. That is what makes the forecast, the shadow timeline,
rewind, the playbook planner and fast tests possible: each is just the engine run on a copy of the
state. **Cost:** the engine must be handed time and randomness explicitly.

## 4. The model proposes, the engine verifies

**Chosen over** trusting the model's plan, or scripting the Head Elf's answers.

Every plan is replayed on a copy of the game before anyone sees it, and must do at least as well
as a deterministic playbook planner would. A plan that falls short is replaced, and the card says
so. The demo cannot be broken by a bad answer, and the audience is never told the AI wrote
something it did not. **Cost:** a second planner to build and keep honest.

## 5. Ports and adapters at every edge

**Chosen over** calling Firestore and the model directly from screens.

The room and the planner are interfaces with a cloud adapter and a local one. Tests, offline mode
and a fresh clone all use the local pair. **Cost:** two implementations of each edge.

## 6. TypeScript everywhere, service included

**Chosen over** a Python service beside a TypeScript client.

The contracts are schemas that both sides import. A second language would need a generated copy
and a check that the copy had not drifted. **Cost:** none that matters at this size.

## 7. No long-lived secrets

**Chosen over** API keys kept out of the repository by discipline.

The service reaches the model as its own cloud identity, browsers sign in anonymously, and deploys
use the operator's own sign-in. A public repository cannot leak a key that does not exist. Any
secret that later becomes unavoidable goes in Secret Manager. **Cost:** the deployment is tied to
a cloud that offers workload identity.

## 8. No free text

**Chosen over** typed names with a filter.

A projector in front of a live audience is the worst place to moderate text. Elf names and cities
come from lists, so there is nothing to moderate and no personal data to hold. **Cost:** players
cannot use their own names.

## 9. One service for the site and the API

**Chosen over** a separate static host.

One container and one deploy command. **Cost:** static files are served from a region, not a
global edge, which a single-room show never notices.

## 10. The room fixes each disaster: a round-based show

**Chosen over** a show where the presenter or the Head Elf does all the fixing.

The owner played the show live on 2026-12-03 and said it was "always a problem", "always red",
"do I always have to click fix it", "not intuitive" and "very surface level" (issue #108). The
workshop started behind, so a disaster was never news, and a fix was a button the presenter pressed
alone. After the rework the workshop starts healthy, disasters come one at a time as rounds, each
has one named fix, and the whole room taps to land it, with the presenter's F key and the Head Elf
as the backstop. The stage keeps one colour rule. The AI explains each round; the game's rules
pick the fix. **Cost:** a longer show (five to six minutes), a new state machine in the
showrunner, and phone traffic the host must batch and check. Contracts for the rework are in R1
(issue #109); the rules, rounds, room, screens and sleigh are R2 to R9.
