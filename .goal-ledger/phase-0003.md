# phase-0003 — Write agent tests for omega-web options modals

- Status: done
- Owner: executor
- Depends on: phase-0002
- Goal: Write thorough, non-flaky agent unit tests covering all 13 files in `omega-web/src/options/modals/*` to reach >= 90% lines, >= 90% branches, and 100% functions on these 13 files.
- Done when: `omega-web/src/test/agentic/modals.agentic.spec.tsx` passes 3 consecutive runs, all 13 modal files have 100% function coverage and >= 90% line/branch coverage in `tmp/coverage/coverage-summary.json`, and `agentic-test-plan.md` is updated for all 13 files.
- Pattern to follow: `omega-web/src/test/options/modals.test.tsx:1-80` and `omega-web/src/test/options/utils.tsx:37-105` (you may import read-only helpers `baseOptions`, `makeTarget`, `renderOptions`, `setHash`, `testGetMessage` from `../options/utils`)

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code (`omega-web/src/options/modals/*`) or user tests (`omega-web/src/test/options/*`). Main code is correct by definition — lock down actual behavior as-is and note any quirks in `agentic-test-plan.md`. Test both direct modal rendering and `ModalHost` dispatch/confirm/cancel/validation branches for all 13 files (`ApplyOptionsConfirmModal.tsx`, `CannotDeleteProfileModal.tsx`, `CloneProfileModal.tsx`, `DeleteProfileModal.tsx`, `ModalHost.tsx`, `NewProfileModal.tsx`, `OptionsWelcomeModal.tsx`, `RenameProfileModal.tsx`, `ReplaceProfileModal.tsx`, `ResetOptionsConfirmModal.tsx`, `RuleRemoveConfirmModal.tsx`, `RuleResetConfirmModal.tsx`, `shared.tsx`).

## Scope
- In: `omega-web/src/test/agentic/modals.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/options/`, `omega-web/src/lib/`, `omega-web/src/components/`, `omega-web/src/popup-app/`, `omega-web/src/test/options/`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/modals.agentic.spec.tsx` covering `shared.tsx`, `ModalHost.tsx`, `ApplyOptionsConfirmModal.tsx`, `ResetOptionsConfirmModal.tsx`, `OptionsWelcomeModal.tsx`, `RuleRemoveConfirmModal.tsx`, and `RuleResetConfirmModal.tsx` — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx` passes.
2. [done] Extend `omega-web/src/test/agentic/modals.agentic.spec.tsx` to cover `NewProfileModal.tsx`, `CloneProfileModal.tsx`, `RenameProfileModal.tsx`, `DeleteProfileModal.tsx`, `CannotDeleteProfileModal.tsx`, and `ReplaceProfileModal.tsx` (including validation errors, empty/duplicate names, confirm/cancel paths) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx` 3 times in a row passes all 3 runs.
3. [done] Run agent-tests-only coverage, close any remaining uncovered functions/branches in these 13 files, and update their 13 entries in `agentic-test-plan.md` to `done (NN%)` — done when: `tmp/coverage/coverage-summary.json` shows 100% functions and >= 90% lines/branches across these 13 files and `agentic-test-plan.md` is updated.

## Verify
```sh
cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage
```

## Escalate when
- A function in `src/options/modals/*` cannot be reached without editing production code → stop, set Status: needs-human — reason: unreachable function in <file>
- Flaky test persists after 3 attempts → restore last passing version, mark `FAILED (3 attempts)` in `agentic-test-plan.md`, and stop, set Status: needs-human — reason: flaky modal test in <file>

## Log
- (append-only, one line per event)
- began phase-0003 (executor); sub-task 1 done: modals.agentic.spec.tsx created, 37 tests pass (shared, ModalHost dispatch all 9 kinds + default/null, Apply/Reset/Welcome, RuleRemove incl. formatConditionSummary, RuleReset)
- sub-task 2 done: spec extended to 60 tests (New/Clone/Rename/Delete/CannotDelete/Replace modals incl. validation, empty/duplicate names, confirm/cancel); 3 consecutive runs all pass
- sub-task 3 done: agent-only coverage run; all 13 modals/* files at 100% lines/branches/functions (no fix-ups needed); agentic-test-plan.md entries updated + phase-0003 notes added
- completed phase-0003 (executor): Verify block passed end-to-end; ready for planner review

## Evidence
- (append-only: command → observed result)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx` → "Test Files 1 passed (1) / Tests 37 passed (37)" (sub-task 1 done-when)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx` ×3 → "Tests 60 passed (60)" on all 3 runs (sub-task 2 done-when)
- `npx vitest run --config vitest.agentic.config.ts --coverage` + node check of tmp/coverage/coverage-summary.json → 13/13 modals files "lines 100 branches 100 functions 100", allPass: true (sub-task 3 done-when)
- phase Verify block `cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/modals.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage` → typecheck clean; 60 tests passed on all 3 runs; coverage run exit=0 with "Test Files 3 passed (3) / Tests 200 passed (200)"
