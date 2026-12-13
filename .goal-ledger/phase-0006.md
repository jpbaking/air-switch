# phase-0006 — Write agent tests for omega-web options core and shell

- Status: done
- Owner: executor
- Depends on: phase-0005
- Goal: Write thorough, non-flaky agent unit tests covering all 6 core/shell files in `omega-web/src/options/` (`GuidedTour.tsx`, `helpers.ts`, `main.tsx`, `OptionsApp.tsx`, `OptionsContext.tsx`, `router.ts`) to reach >= 90% lines, >= 90% branches, and 100% functions on these 6 files.
- Done when: `omega-web/src/test/agentic/optionsCore.agentic.spec.tsx` and `omega-web/src/test/agentic/optionsShell.agentic.spec.tsx` each pass 3 consecutive runs, all 6 files have 100% function coverage and >= 90% line/branch coverage in `tmp/coverage/coverage-summary.json`, and `agentic-test-plan.md` is updated for all 6 files.
- Pattern to follow: `omega-web/src/test/options/shell.test.tsx:1-80` and `omega-web/src/test/options/utils.tsx:37-105`

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code (`omega-web/src/options/*`) or user tests (`omega-web/src/test/options/*`). `OptionsContext.tsx` (643 lines) manages options state, dirty diffing, applying/discarding, profile CRUD, sync/conflict modals, toasts, and undo/reset flows. For `omega-web/src/options/main.tsx`, test both `#root` present and absent using `vi.resetModules()` and mocking `react-dom/client` `createRoot`. Lock down actual behavior as-is and note any quirks in `agentic-test-plan.md`.

## Scope
- In: `omega-web/src/test/agentic/optionsCore.agentic.spec.tsx`, `omega-web/src/test/agentic/optionsShell.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/options/`, `omega-web/src/lib/`, `omega-web/src/components/`, `omega-web/src/popup-app/`, `omega-web/src/test/options/`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/optionsCore.agentic.spec.tsx` covering `router.ts`, `helpers.ts`, `main.tsx`, and `OptionsContext.tsx` (all context actions, diffing, apply/discard, external updates, modals, toasts, profile CRUD, error handling) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/optionsCore.agentic.spec.tsx` 3 times in a row passes all 3 runs.
2. [done] Create `omega-web/src/test/agentic/optionsShell.agentic.spec.tsx` covering `OptionsApp.tsx` and `GuidedTour.tsx` (navigation, sidebar sections, mobile/collapsed drawer, dirty indicator, tour steps, skip/next/prev/finish, missing target elements) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/optionsShell.agentic.spec.tsx` 3 times in a row passes all 3 runs.
3. [done] Run agent-tests-only coverage, close any remaining uncovered functions/branches in these 6 files, and update their 6 entries in `agentic-test-plan.md` to `done (NN%)` — done when: `tmp/coverage/coverage-summary.json` shows 100% functions and >= 90% lines/branches across these 6 files and `agentic-test-plan.md` is updated.

## Verify
```sh
cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/optionsCore.agentic.spec.tsx src/test/agentic/optionsShell.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage
```

## Escalate when
- A function in `src/options/*` cannot be reached without editing production code → stop, set Status: needs-human — reason: unreachable function in <file>
- `OptionsContext.tsx` timer/async state causes flakiness after 3 attempts → stop, set Status: needs-human — reason: flaky async test in OptionsContext

## Log
- created phase start bookkeeping; committed recovery point (goal-ledger(begin))
- sub-task 1 done: optionsCore.agentic.spec.tsx — 83 tests over router.ts, helpers.ts, main.tsx and OptionsContext.tsx; 3 consecutive runs all green, no act warnings
- sub-task 2 done: optionsShell.agentic.spec.tsx — 21 tests over OptionsApp.tsx and GuidedTour.tsx; 3 consecutive runs all green, no act warnings
- sub-task 3 done: coverage closed remaining reachable gaps (router.ts hashbang same-path guard, OptionsContext cannotDelete-modal resolve arm, GuidedTour 1024x768 viewport fallback); all 6 files meet thresholds (only unreachable defensive arms remain: OptionsContext.tsx:116-117, OptionsApp.tsx:60); agentic-test-plan.md updated (6 entries → done, phase-0006 notes added)
- phase Verify passed; phase closed (goal-ledger(done))

## Evidence
- (append-only: command → observed result)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/optionsCore.agentic.spec.tsx` x3 → each run: Test Files 1 passed, Tests 83 passed (83), 0 act warnings
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/optionsShell.agentic.spec.tsx` x3 → each run: Test Files 1 passed, Tests 21 passed (21), 0 act warnings
- `npx vitest run --config vitest.agentic.config.ts --coverage` → Test Files 8 passed, Tests 499 passed; coverage-summary.json: GuidedTour.tsx 100/100/100, helpers.ts 100/100/100, main.tsx 100/100/100, router.ts 100/100/100, OptionsApp.tsx 100 lines / 96.87 branches / 100 functions, OptionsContext.tsx 99.61 lines / 97.39 branches / 100 functions (lines/branches/functions)
- phase Verify: `npm run typecheck` clean (after fixing tsc-only type errors in the specs: overloaded `state` casts, renamed `renameProfile` single-arg signature, initialized `result`); 3x `vitest run --config vitest.agentic.config.ts src/test/agentic/optionsCore.agentic.spec.tsx src/test/agentic/optionsShell.agentic.spec.tsx` → each run 105 passed (105); full agent run 499 passed (499); threshold check over all 6 files → ALL THRESHOLDS MET
