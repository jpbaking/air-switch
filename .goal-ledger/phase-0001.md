# phase-0001 — Configure Vitest agent-test coverage and baseline plan

- Status: done
- Owner: planner
- Depends on: none
- Goal: Install `@vitest/coverage-v8`, add an agent-tests-only Vitest config (`vitest.agentic.config.ts`), verify 0% baseline coverage, and create `agentic-test-plan.md` listing all 60 runtime TS/TSX files in `omega-web/src/`.
- Done when: `omega-web/vitest.agentic.config.ts` runs agent tests only with V8 coverage writing to `omega-web/tmp/coverage/`, `agentic-test-plan.md` exists at repo root with all 60 source files marked `pending`, and existing user tests + `tsc --noEmit` still pass.
- Pattern to follow: `omega-web/vitest.config.ts:1-12` (jsdom environment, globals, `setupFiles: ['./src/test/setup.ts']`)

## Context
The user approved installing `@vitest/coverage-v8@^3.2.7` as a devDependency in `omega-web` (allowed as test config under `agentic-unit-test`). Coverage output goes to `./tmp/coverage` (already ignored by `omega-web/.gitignore`) so test artifacts never pollute `git status`. `omega-web/vitest.config.ts` stays untouched so `npm test` continues running user tests cleanly.

## Scope
- In: `omega-web/package.json`, `omega-web/vitest.agentic.config.ts`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/` (production code and user tests), `omega-pac/`, `omega-target/`, `omega-target-chromium-extension/`, `omega-web/vitest.config.ts`

## Sub-tasks
1. [done] Install `@vitest/coverage-v8@^3.2.7` in `omega-web` as a devDependency — done when: `omega-web/package.json` lists `@vitest/coverage-v8` under `devDependencies` and `omega-web/node_modules/@vitest/coverage-v8` exists.
2. [done] Create `omega-web/vitest.agentic.config.ts` matching `src/test/**/*.agentic.spec.{ts,tsx}` with V8 coverage over `src/**/*.{ts,tsx}` (excluding `src/test/**` and `src/lib/types.ts`), `all: true`, `reportsDirectory: './tmp/coverage'`, `reporter: ['text', 'json-summary']`, and `passWithNoTests: true` — done when: `cd omega-web && npx vitest run --config vitest.agentic.config.ts --coverage` exits 0 and creates `omega-web/tmp/coverage/coverage-summary.json`.
3. [done] Create `agentic-test-plan.md` at the repo root with the goal (`lines >= 90%, branches >= 90%, functions >= 100% (overall)`), baseline coverage %, and one `- [ ] <path> — pending` line for each of the 60 runtime TS/TSX source files in `omega-web/src/` — done when: `agentic-test-plan.md` lists all 60 files and matches the `agentic-unit-test` format.

## Verify
```sh
cd omega-web && npm run typecheck && npm test && npx vitest run --config vitest.agentic.config.ts --coverage && test -f tmp/coverage/coverage-summary.json && test -f ../agentic-test-plan.md
```

## Escalate when
- `@vitest/coverage-v8` installation fails due to network or registry error → stop, set Status: needs-human — reason: npm install failed
- Vitest V8 coverage cannot produce `tmp/coverage/coverage-summary.json` → stop, set Status: needs-human — reason: coverage configuration issue

## Log
- (append-only, one line per event)
- began phase-0001 (planner)
- installed @vitest/coverage-v8@^3.2.7, created vitest.agentic.config.ts, verified 60-file baseline, created agentic-test-plan.md

## Evidence
- (append-only: command → observed result)
- `cd omega-web && npm run typecheck && npm test && npx vitest run --config vitest.agentic.config.ts --coverage && test -f tmp/coverage/coverage-summary.json && test -f ../agentic-test-plan.md` → exit 0 (tsc clean, 8 user test files / 117 tests passed, 0 agent tests, 60 files tracked in coverage-summary.json, 0% lines baseline)
