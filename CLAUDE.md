# Agent guide

Read this, then the issue you were given. Open other documents only when the issue points at them.

## Before writing code

- The rules are the **Ground rules** in [docs/architecture.md](docs/architecture.md). They are not
  restated here. A change that breaks one is wrong even if the tests pass.
- The module table in that file says what each module may import. Import a module only through its
  `index.ts`.
- Shapes that cross a module boundary live in `src/contracts` and nowhere else.

## Working an issue

1. Build exactly what the issue's **Done when** list asks for. Anything else you notice goes in a
   new issue, not in this change.
2. Contract first, then tests that assert the intended behaviour, then the code.
3. Keep `sim-core` pure: no `Date`, no `Math.random`, no network, no DOM.
4. Run the gate before every commit. Never skip a hook, and never weaken a check to pass it.
5. Commit small, single-purpose changes as conventional commits (`feat(sim-core): ...`), with the
   tests and any document the change makes untrue in the same commit.
6. If the spec and the issue disagree, stop and say so. Do not pick one silently.

## Never

- A secret, key, project id, real name or email address in any file.
- Free-text input from a player other than their name. A name is typed, goes through the `PlayerName` schema in `src/contracts` (length cap, light profanity filter), and nothing else a player types is accepted.
- A silent fallback: if something degrades, the screen says so.
- A dependency without a permissive licence.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with the three routes: `/stage`, `/join`, `/director` |
| `npm run build` | Production build into `dist/` |
| `npm run build:service` | Bundles the Cloud Run service into `dist-server/server.js`; `npm start` runs it, serving `dist/` |
| `npm run deploy` | Deploys the service to Cloud Run (`PROJECT_ID` from the environment; the operator runs it, see [docs/deploy.md](docs/deploy.md)) |
| `npm test` | Vitest, once |
| `npm run lint` | ESLint, then Prettier's check (`npx prettier --write .` fixes formatting) |
| `npm run typecheck` | `tsc` over the app, the tooling config (with `scripts/`) and the service |
| `npm run boundaries` | dependency-cruiser over the module table: allowed imports only, only through `index.ts` |
| `npm run secrets` | gitleaks over the full history (`tools/secret-scan.sh --staged` scans what is staged) |
| `npm run e2e` | Builds, then runs the golden path in Playwright: a stage page and a phone page on the Local room (needs `npx playwright install chromium` once). The pre-push hook and CI run it |
| `npm run check` | Every gate: typecheck, lint, boundaries, test, build. Run it before every commit |

The commit hooks in `.githooks/` run the secret scan, typecheck, lint, boundaries and tests, and
refuse a message that is not a conventional commit; the push hook runs the golden path. [CONTRIBUTING.md](CONTRIBUTING.md) describes them.
