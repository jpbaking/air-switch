# phase-0004 — Reconcile agent tests and verify full coverage thresholds

- Status: done
- Owner: planner
- Depends on: phase-0003
- Goal: Reconcile all agent tests that fail due to the intentional production fixes from phases 1–3, update `agentic-test-plan.md`, and verify all user tests, all agent tests (3 consecutive runs, zero act warnings), `tsc --noEmit`, and >= 90% lines, >= 90% branches, and 100% functions overall.
- Done when: `Full verification` in `GOAL.md` exits 0, zero `act(...)` warnings appear, zero banned assertions exist, and `agentic-test-plan.md` reflects the updated percentages and resolved notes.
- Pattern to follow: `omega-web/src/test/agentic/lib.agentic.spec.ts` and `omega-web/src/test/agentic/popup.agentic.spec.tsx`

## Context
Phases 1–3 intentionally changed production behavior that the agent tests previously locked down as-is (IPv6 bracket escaping, IPv4 detection, `openNetworkInspector` null `tabId`, `lastUrl` JSON storage, `getProfileColor` virtual-first precedence, `_`-prefixed name rejection, `ProfileIcon` className spacing, `RenameProfileModal` unchanged submit guard, `hideAlert` short timeout auto-hide, and dead rethrow removal). Run the full agent suite, inspect every failure as old-locked vs new-fixed behavior, update the corresponding agent test assertions to lock the new behavior (adding tests for newly added branches where needed to keep 100% functions and >= 90% lines/branches), and update `agentic-test-plan.md`.

## Scope
- In: `omega-web/src/test/agentic/*.agentic.spec.ts`, `omega-web/src/test/agentic/*.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all production files in `omega-web/src/{components,lib,options,popup-app}/`, all user tests in `omega-web/src/test/*.test.*`

## Sub-tasks
1. [done] Run the full agent test suite to identify every failure caused by phases 1–3, and update each failing agent test to assert the new intended behavior (plus add targeted tests for any new branches such as IPv4 vs hostname-ending-in-digit, virtual own-color vs target fallback, `openNetworkInspector` without `tabId`, unchanged rename disabled, and short `alertTimeout` auto-hide) — done when: all 9 agent test files pass 3 consecutive runs with zero `act(...)` warnings and zero banned assertions.
2. [done] Run agent-tests-only V8 coverage, verify overall `lines >= 90%`, `branches >= 90%`, `functions === 100%`, and update `agentic-test-plan.md` with the new percentages and updated notes — done when: `Full verification` exits 0 and `agentic-test-plan.md` is up to date.

## Verify
```sh
cd omega-web && npm run typecheck && npm test && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage && node -e "const s=require('./tmp/coverage/coverage-summary.json').total; console.log(JSON.stringify(s)); if (s.lines.pct < 90 || s.branches.pct < 90 || s.functions.pct < 100) process.exit(1);"
```

## Escalate when
- Any agent test failure reveals an unintended bug in phases 1–3 rather than an expected behavior change → stop, fix or reopen the relevant phase rather than weakening the test
- Coverage drops below 90% lines, 90% branches, or 100% functions and cannot be restored in tests → stop, set Status: needs-human — reason: coverage threshold regression

## Log
- (append-only, one line per event)
- began phase-0004 (planner)
- reconciled all 11 failing agent tests across 5 spec files (lib, ui, modals, optionsCore, popup), updated agentic-test-plan.md, and verified full suite + coverage thresholds

## Evidence
- (append-only: command → observed result)
- `cd omega-web && npm run typecheck && npm test && 3x vitest --config vitest.agentic.config.ts && coverage + thresholds` → exit 0; tsc clean; 117/117 user tests; 604/604 agent tests x3 (0 act warnings); V8 totals 99.96% lines (6165/6167), 97.90% branches (1915/1956), 100% functions (379/379)
