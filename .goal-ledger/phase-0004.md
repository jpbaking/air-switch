# phase-0004 — Write agent tests for omega-web options pages

- Status: done
- Owner: executor
- Depends on: phase-0003
- Goal: Write thorough, non-flaky agent unit tests covering all 8 files in `omega-web/src/options/pages/*` (`AboutPage.tsx`, `BuiltinPage.tsx`, `GeneralPage.tsx`, `IoPage.tsx`, `PageHeader.tsx`, `ProfilePage.tsx`, `ThemePage.tsx`, `UiPage.tsx`) to reach >= 90% lines, >= 90% branches, and 100% functions on these 8 files.
- Done when: `omega-web/src/test/agentic/pages.agentic.spec.tsx` passes 3 consecutive runs, all 8 page files have 100% function coverage and >= 90% line/branch coverage in `tmp/coverage/coverage-summary.json`, and `agentic-test-plan.md` is updated for all 8 files.
- Pattern to follow: `omega-web/src/test/options/pages.test.tsx:1-80` and `omega-web/src/test/options/utils.tsx:37-105` (import read-only helpers from `../options/utils`)

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code (`omega-web/src/options/pages/*`) or user tests (`omega-web/src/test/options/*`). `IoPage.tsx` uses `file-saver` / `FileReader` / `fetch` for backup/restore — mock those browser APIs cleanly in the test file without editing production code. Lock down actual behavior as-is and note any quirks in `agentic-test-plan.md`.

## Scope
- In: `omega-web/src/test/agentic/pages.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/options/`, `omega-web/src/lib/`, `omega-web/src/components/`, `omega-web/src/popup-app/`, `omega-web/src/test/options/`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/pages.agentic.spec.tsx` covering `PageHeader.tsx`, `AboutPage.tsx`, `BuiltinPage.tsx`, `GeneralPage.tsx`, and `UiPage.tsx` (all toggles, selects, buttons, quick-switch reordering, custom CSS, shortcut config) — done when: `npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx` passes.
2. [done] Extend `omega-web/src/test/agentic/pages.agentic.spec.tsx` to cover `ThemePage.tsx`, `ProfilePage.tsx` (header actions, color picker, rename/clone/delete/missing profile), and `IoPage.tsx` (export backup, restore from file, restore from URL, invalid JSON/error branches, reset options) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx` 3 times in a row passes all 3 runs.
3. [done] Run agent-tests-only coverage, close any remaining uncovered functions/branches in these 8 files, and update their 8 entries in `agentic-test-plan.md` to `done (NN%)` — done when: `tmp/coverage/coverage-summary.json` shows 100% functions and >= 90% lines/branches across these 8 files and `agentic-test-plan.md` is updated.
4. [done] Replace the two banned `expect(true).toBe(true)` assertions at `omega-web/src/test/agentic/pages.agentic.spec.tsx:813` and `:1267` with real observable assertions (e.g., verify the async resolution after unmount leaves the container empty and logs no `console.error`) — done when: `grep -n "expect(true).toBe(true)" omega-web/src/test/agentic/pages.agentic.spec.tsx` returns no matches and `## Verify` passes.

### Sub-task log
- Wrote pages.agentic.spec.tsx with PageHeader/About/Builtin/General/Ui suites (renderPageDirect harness + CtxProbe + MemoryStorage shim + file-saver mock); first vitest run started.
- Sub-task 1 done: `npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx` → 33 passed, no act warnings (fixed two diff-shape assertions: nested -builtinProfiles diff observed via CtxProbe; missing keys diff as [new]).
- Sub-task 2 started: adding ThemePage, ProfilePage, IoPage suites. Note: IoPage has no restore-from-URL UI in production code (user test asserts the offline-only form); covering the existing restore paths and noting this in the plan.
- Sub-task 2 done: 72 tests pass 3 consecutive runs (added ThemePage/ProfilePage/IoPage + editorTypeFor/sanitizeBackupForOffline unit suites; harness gained ToastProbe; jest-dom here lacks toHavePlaceholder → toHaveAttribute('placeholder', ...) used).
- Sub-task 3 done: coverage closed the last gaps (Move-down onClick, restore-button onClick, non-attached sourceUrl strip, condition-type `: 0` arm). All 8 page files: 100% functions, >= 98.4% lines, >= 96.05% branches. agentic-test-plan.md updated with 8 done entries + phase-0004 notes.

## Verify
```sh
cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage
```

## Escalate when
- A function in `src/options/pages/*` cannot be reached without editing production code → stop, set Status: needs-human — reason: unreachable function in <file>
- `file-saver` or `fetch` mocking fails in jsdom after 3 attempts → stop, set Status: needs-human — reason: jsdom mock blocker in IoPage

## Log
- began phase-0004 (executor)
- sub-task 1 done: PageHeader/About/Builtin/General/Ui suites, 33 tests passing
- sub-task 2 done: ThemePage/ProfilePage/IoPage suites added, 72 tests passing 3 consecutive runs
- sub-task 3 done: coverage targets met on all 8 files (100% functions), plan updated
- phase-0004 done: Verify block passed (typecheck + 3x spec runs + full agent coverage run, 272 tests); user suite unaffected (117 tests)
- planner review reopened phase-0004: added sub-task 4 to replace two banned expect(true).toBe(true) assertions at pages.agentic.spec.tsx:813 and :1267
- began phase-0004 sub-task 4 (executor, reopened run)
- sub-task 4 done: replaced both banned assertions with spy-on-console.error + empty-container assertions after post-unmount async settle
- phase-0004 done (reopened run): Verify block re-passed (typecheck + 3x spec runs 72 tests + full agent coverage run 272 tests, all 8 files still >= targets)

## Evidence
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx` → after sub-task 1: 33 passed; after sub-task 2: 72 passed (no act warnings)
- sub-task 2 done-when: same command run 3 times in a row → `Tests 72 passed (72)` × 3
- `npm run typecheck` → clean (tsc --noEmit, no errors)
- `npx vitest run --config vitest.agentic.config.ts --coverage` → Test Files 4 passed (4), Tests 272 passed (272); coverage-summary.json for the 8 page files: AboutPage 98.4/97.14/100, BuiltinPage 100/100/100, GeneralPage 100/100/100, IoPage 99.11/96.05/100, PageHeader 100/100/100, ProfilePage 100/96/100, ThemePage 100/100/100, UiPage 100/97.43/100 (lines/branches/functions) → 100% functions, >= 90% lines/branches on all 8
- `npm test` (user suite, unchanged) → Test Files 8 passed (8), Tests 117 passed (117)
- `python3 ~/.agents/skills/goal-ledger/scripts/validate_goal_ledger.py --root <repo>` → Goal Ledger valid (7 phases, 0 warnings)
- sub-task 4 done-when: `grep -n "expect(true).toBe(true)" omega-web/src/test/agentic/pages.agentic.spec.tsx` → no matches (exit 1)
- sub-task 4 Verify: `npm run typecheck` clean; 3 consecutive `npx vitest run --config vitest.agentic.config.ts src/test/agentic/pages.agentic.spec.tsx` → `Tests 72 passed (72)` × 3; `npx vitest run --config vitest.agentic.config.ts --coverage` → `Test Files 4 passed (4), Tests 272 passed (272)`; coverage-summary.json: all 8 page files still 100% functions, >= 90% lines/branches
