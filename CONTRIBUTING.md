# Contributing

A broken rule should fail before it reaches the history. Three layers stand between a change and
`main`: your editor, the commit hooks, and CI. All of them run the same checks.

Start with [CLAUDE.md](CLAUDE.md) and the **Ground rules** in
[docs/architecture.md](docs/architecture.md). The checks below are those rules, made executable.

## Set up

```sh
npm install
brew install gitleaks   # or any install from https://github.com/gitleaks/gitleaks#installing
npx playwright install chromium   # the golden path's browser, for `npm run e2e` and the push hook
```

`npm install` points git at the committed hooks in `.githooks/`. If `gitleaks` is missing, the
commit is refused rather than the scan skipped.

## The gate

`npm run check` runs every gate, in this order, and stops at the first failure:

| Step | Command | What it refuses |
|---|---|---|
| Typecheck | `npm run typecheck` | Type errors, in the app, the tooling and the service |
| Lint | `npm run lint` | ESLint findings (strict, type-aware, no `any`), badly formatted code, anything in `sim-core` that touches a clock, randomness, the network or the DOM, and a colour or size literal outside the tokens file |
| Boundaries | `npm run boundaries` | An import the module table in the architecture document does not allow, or one that reaches past a module's `index.ts` |
| Tests | `npm test` | A failing test, including the tests of the checks themselves (`tools/`) |
| Build | `npm run build` | A production build that does not complete |

`npm run secrets` scans the whole history for keys and tokens with [gitleaks](https://github.com/gitleaks/gitleaks).

### The module boundaries

[`.dependency-cruiser.cjs`](.dependency-cruiser.cjs) holds the module table from
[docs/architecture.md](docs/architecture.md) as data. Change the table and the document together.
Two rules apply to every module: it imports only the modules the table lists for it, and it is
imported only through its `index.ts`.

### The engine stays pure

[`eslint.purity.js`](eslint.purity.js) bans, inside `src/sim-core`, the clock (`Date`, `performance`,
timers), `Math.random`, the network (`fetch`, `XMLHttpRequest`, `WebSocket`), the DOM (`window`,
`document`, storage) and imports that reach them. Seeded randomness comes from the state, not from
the environment.

### One visual language

[`eslint.tokens.js`](eslint.tokens.js) bans, anywhere in `src` except
[`src/ui-kit/tokens.ts`](src/ui-kit/tokens.ts) and test files, a colour literal (hex, `rgb()`, `hsl()`,
a named colour on a colour property) and a size literal (a number with `px`, `rem`, `vh`, `ms` and so
on, or a number in an inline style). Components name a token (`v.colour.panel`) instead. Run `npm run
dev` and open `/kit` to see every component in every state; the route exists only in development.
Open `/preview/mission-control?state=normal` (or `bottleneck`, `disaster`) to see Mission Control
drawn from the frozen game in `src/screens/stage/fixtures.ts`, the fixture its tests use; that route
is development-only too. The screenshots in [docs/design/mission-control](docs/design/mission-control)
are of it at 1920x1080, 1280x720 and 1024x768 (4:3).

## Hooks

| Hook | Runs |
|---|---|
| `pre-commit` | The secret scan on what is staged, then typecheck, lint, boundaries and tests |
| `commit-msg` | The conventional-commit check on the first line of the message |
| `pre-push` | The golden path (`npm run e2e`): the whole show on a stage page and a phone page |

A message looks like `feat(sim-core): add the forecast`. The types are `feat`, `fix`, `docs`,
`style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` and `revert`; the scope is optional.

Do not skip a hook (`--no-verify`) and do not weaken a check to make it pass. A hook that is wrong
is fixed in its own commit.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request: the
secret scan over the full history, then `npm run check`, the emulator tests and the golden path. It must be green before a change merges.

## Commits

Small, single-purpose, and with the tests and any document the change makes untrue in the same
commit.
