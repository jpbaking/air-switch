# phase-0002 — Write agent tests for omega-web lib and UI components

- Status: done
- Owner: executor
- Depends on: phase-0001
- Goal: Write thorough, non-flaky agent unit tests covering `omega-web/src/lib/*` (5 runtime files) and `omega-web/src/components/ui/*` (11 files) to reach >= 90% lines, >= 90% branches, and 100% functions on these 16 files.
- Done when: `omega-web/src/test/agentic/lib.agentic.spec.ts` and `omega-web/src/test/agentic/ui.agentic.spec.tsx` each pass 3 consecutive runs, all 16 files have 100% function coverage and >= 90% line/branch coverage in `tmp/coverage/coverage-summary.json`, and `agentic-test-plan.md` is updated for all 16 files.
- Pattern to follow: `omega-web/src/test/lib.test.ts:1-80` (testing lib helpers with `createFallbackOmegaTarget`) and `omega-web/src/test/ui.test.tsx:1-60` (rendering UI components with `@testing-library/react` and `@testing-library/user-event`)

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code (`omega-web/src/lib/*`, `omega-web/src/components/ui/*`) or user tests (`omega-web/src/test/*.test.*`, `omega-web/src/test/setup.ts`). Main code is correct by definition — if you observe quirky behavior, assert it as-is and add a short note in `agentic-test-plan.md`. Every test must make real behavioral assertions (no empty tests, no `expect(true).toBe(true)`, no asserting your own mock setup). Note: `omega-web/src/test/options/utils.tsx` defines a `MemoryStorage` polyfill for `localStorage` under newer Node; if `theme.ts` or `omegaTarget.ts` uses `localStorage`, ensure a working `localStorage` shim in your agent test without editing `utils.tsx` or `setup.ts`.

## Scope
- In: `omega-web/src/test/agentic/lib.agentic.spec.ts`, `omega-web/src/test/agentic/ui.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/lib/`, `omega-web/src/components/ui/`, `omega-web/src/options/`, `omega-web/src/popup-app/`, `omega-web/src/test/*.test.*`, `omega-web/src/test/setup.ts`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/lib.agentic.spec.ts` covering all functions and branches in `omega-web/src/lib/i18n.ts`, `omega-web/src/lib/omegaTarget.ts`, `omega-web/src/lib/pac.ts`, `omega-web/src/lib/profiles.ts`, and `omega-web/src/lib/theme.ts` — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/lib.agentic.spec.ts` 3 times in a row passes all 3 runs.
2. [done] Create `omega-web/src/test/agentic/ui.agentic.spec.tsx` covering all functions and branches in `omega-web/src/components/ui/Button.tsx`, `Card.tsx`, `ColorPicker.tsx`, `index.ts`, `InputWithClear.tsx`, `Modal.tsx`, `ProfileIcon.tsx`, `ProfileSelect.tsx`, `SidebarLayout.tsx`, `Toast.tsx`, and `Toggle.tsx` — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/ui.agentic.spec.tsx` 3 times in a row passes all 3 runs.
3. [done] Run agent-tests-only coverage, close any remaining uncovered functions/branches in these 16 files, and update their 16 entries in `agentic-test-plan.md` to `done (NN%)` — done when: `tmp/coverage/coverage-summary.json` shows 100% functions and >= 90% lines/branches across these 16 files (or unreached branches are documented after 3 attempts) and `agentic-test-plan.md` reflects the exact percentages.

## Verify
```sh
cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/lib.agentic.spec.ts src/test/agentic/ui.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage
```

## Escalate when
- A function or branch in `src/lib/*` or `src/components/ui/*` cannot be reached without editing production code → note it in `agentic-test-plan.md` after 3 attempts; if it prevents reaching 100% function coverage on a file, stop, set Status: needs-human — reason: unreachable function in <file>
- `npm run typecheck` fails due to a pre-existing issue outside agent tests → stop, set Status: needs-human — reason: pre-existing typecheck failure

## Log
- (append-only, one line per event)
- phase started (Status: todo → ongoing); ledger recovery point committed
- sub-task 1 done: lib.agentic.spec.ts (57 tests) covers i18n, omegaTarget, pac, profiles, theme; passed 3 consecutive runs
- sub-task 2 done: ui.agentic.spec.tsx (82→83 tests) covers all 11 ui files; passed 3 consecutive runs (first attempt had 14 test-side bugs — lucide renamed icon classes, jsdom rgb normalization, li-vs-button clicks, stale containers — fixed in-test, no production edits)
- sub-task 3 done: agent-only coverage over the 16 phase files → all 100% lines / 100% branches / 100% functions; agentic-test-plan.md updated (16 entries + quirks notes)
- phase verified: typecheck clean, both agent specs pass 3 consecutive runs (140 tests), coverage summary meets the 16-file bar; user tests still pass (117)

## Evidence
- (append-only: command → observed result)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/lib.agentic.spec.ts` ×3 → "Tests  57 passed (57)" each run
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/ui.agentic.spec.tsx` ×3 → "Tests  82 passed (82)" each run
- sub-task 3: agent-only coverage over the 16 phase files → all 100% lines / 100% branches / 100% functions (ProfileSelect initially 92.59% branches; two defensive branches closed with two extra tests → 140 tests pass); agentic-test-plan.md updated for all 16 entries + quirks notes
- phase Verify: `npm run typecheck` → clean; 3× `npx vitest run --config vitest.agentic.config.ts src/test/agentic/lib.agentic.spec.ts src/test/agentic/ui.agentic.spec.tsx` → "Tests  140 passed (140)" each run; `npx vitest run --config vitest.agentic.config.ts --coverage` → coverage-summary.json: all 16 phase files 100% lines / 100% branches / 100% functions
- `npm test` (user tests) → "Tests  117 passed (117)"
- `python3 ~/.agents/skills/goal-ledger/scripts/validate_goal_ledger.py --root <repo>` → "Goal Ledger valid (7 phases, 0 warnings)"
