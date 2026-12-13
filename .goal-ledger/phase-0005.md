# phase-0005 — Write agent tests for omega-web profile editors

- Status: done
- Owner: executor
- Depends on: phase-0004
- Goal: Write thorough, non-flaky agent unit tests covering all 10 files in `omega-web/src/options/profiles/*` (`FixedAuthModal.tsx`, `FixedProfileEditor.tsx`, `PacProfileEditor.tsx`, `RuleListProfileEditor.tsx`, `shared.ts`, `SwitchProfileEditor.tsx`, `SwitchRuleRow.tsx`, `switchyRules.ts`, `UnsupportedProfileEditor.tsx`, `VirtualProfileEditor.tsx`) to reach >= 90% lines, >= 90% branches, and 100% functions on these 10 files.
- Done when: `omega-web/src/test/agentic/profiles.agentic.spec.tsx` and `omega-web/src/test/agentic/switchProfile.agentic.spec.tsx` each pass 3 consecutive runs, all 10 profile editor files have 100% function coverage and >= 90% line/branch coverage in `tmp/coverage/coverage-summary.json`, and `agentic-test-plan.md` is updated for all 10 files.
- Pattern to follow: `omega-web/src/test/profiles/profiles.test.tsx:1-80` and `omega-web/src/test/profiles/SwitchProfileEditor.test.tsx:1-80`

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code (`omega-web/src/options/profiles/*`) or user tests (`omega-web/src/test/profiles/*`). `SwitchProfileEditor.tsx` (547 lines) and `SwitchRuleRow.tsx` (640 lines) are the largest files in the repo, so split them into their own `switchProfile.agentic.spec.tsx` file while putting the other 8 files in `profiles.agentic.spec.tsx`. Lock down actual behavior as-is and note any quirks in `agentic-test-plan.md`.

## Scope
- In: `omega-web/src/test/agentic/profiles.agentic.spec.tsx`, `omega-web/src/test/agentic/switchProfile.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/options/`, `omega-web/src/lib/`, `omega-web/src/components/`, `omega-web/src/popup-app/`, `omega-web/src/test/profiles/`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/profiles.agentic.spec.tsx` covering `shared.ts`, `switchyRules.ts`, `FixedAuthModal.tsx`, `FixedProfileEditor.tsx`, `PacProfileEditor.tsx`, `RuleListProfileEditor.tsx`, `VirtualProfileEditor.tsx`, and `UnsupportedProfileEditor.tsx` — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx` 3 times in a row passes all 3 runs.
2. [done] Create `omega-web/src/test/agentic/switchProfile.agentic.spec.tsx` covering `SwitchProfileEditor.tsx` and `SwitchRuleRow.tsx` (all condition types, drag/reorder/add/remove/reset/filter/sort/attached rule list/import/export branches) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/switchProfile.agentic.spec.tsx` 3 times in a row passes all 3 runs.
3. [done] Run agent-tests-only coverage, close any remaining uncovered functions/branches in these 10 files, and update their 10 entries in `agentic-test-plan.md` to `done (NN%)` — done when: `tmp/coverage/coverage-summary.json` shows 100% functions and >= 90% lines/branches across these 10 files and `agentic-test-plan.md` is updated.

## Verify
```sh
cd omega-web && npm run typecheck && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx src/test/agentic/switchProfile.agentic.spec.tsx || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage
```

## Escalate when
- A function in `src/options/profiles/*` cannot be reached without editing production code → stop, set Status: needs-human — reason: unreachable function in <file>
- Drag-and-drop or condition-editor behavior cannot be exercised in jsdom after 3 attempts → stop, set Status: needs-human — reason: jsdom limitation in SwitchProfileEditor/SwitchRuleRow

## Log
- began phase-0005 (executor)
- sub-task 1 done: profiles.agentic.spec.tsx with 63 tests over shared.ts, switchyRules.ts, FixedAuthModal.tsx, FixedProfileEditor.tsx, PacProfileEditor.tsx, RuleListProfileEditor.tsx, VirtualProfileEditor.tsx, UnsupportedProfileEditor.tsx
- sub-task 2 done: switchProfile.agentic.spec.tsx with 57 tests over SwitchProfileEditor.tsx and SwitchRuleRow.tsx (condition helpers, rule CRUD, drag/drop, disable/enable, notes, help panel, source mode incl. real OmegaPac round-trip/errors/restore, tour branches)
- sub-task 3 done: coverage gaps closed with 2 targeted tests (PacProfileEditor auth-modal Cancel/onClose path; SwitchRuleRow TimeCondition start/end hour edits) → all 10 files at 100% functions and 100% lines, branches >= 94.2%; agentic-test-plan.md updated (10 entries done + Notes — phase-0005)
- Verify passed: typecheck clean; both specs 3 consecutive runs (122 tests each run: 64 profiles + 58 switchProfile); full agent suite 6 files / 394 tests pass with coverage

## Evidence
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx` (3 consecutive runs) → Test Files 1 passed, Tests 63 passed (63) each run
- `npm run typecheck` → clean (tsc --noEmit, no errors)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/switchProfile.agentic.spec.tsx` (3 consecutive runs) → Test Files 1 passed, Tests 57 passed (57) each run
- `tmp/coverage/coverage-summary.json` (agent-only) → all 10 profile files: 100% functions, 100% lines; branches: FixedAuthModal 100, FixedProfileEditor 98.03, PacProfileEditor 100, RuleListProfileEditor 100, shared.ts 100, SwitchProfileEditor 94.2, SwitchRuleRow 95.75, switchyRules 96.15, UnsupportedProfileEditor 100, VirtualProfileEditor 100
- phase-0005 Verify command → typecheck clean; 3× (2 files, 122 tests passed); full agent coverage run → Test Files 6 passed, Tests 394 passed
