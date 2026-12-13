# phase-0007 — Write agent tests for omega-web popup-app and close coverage gaps

- Status: done
- Owner: executor
- Depends on: phase-0006
- Goal: Write thorough, non-flaky agent unit tests covering all 7 files in `omega-web/src/popup-app/*` (`AddRuleView.tsx`, `logic.ts`, `main.tsx`, `PopupApp.tsx`, `PopupMenuView.tsx`, `ProxyNotControllableView.tsx`, `RequestInfoView.tsx`) and close any remaining uncovered functions/branches across `omega-web/src/` so overall agent-tests-only coverage reaches >= 90% lines, >= 90% branches, and 100% functions.
- Done when: `omega-web/src/test/agentic/popup.agentic.spec.tsx` passes 3 consecutive runs, all 7 popup files are marked `done (NN%)` in `agentic-test-plan.md`, and the full agent-test suite passes with >= 90% lines, >= 90% branches, and 100% functions overall in `omega-web/tmp/coverage/coverage-summary.json`.
- Pattern to follow: `omega-web/src/test/popup/PopupApp.test.tsx:1-90`

## Context
Strict `agentic-unit-test` rules apply: NEVER modify production code or user tests. This is the final implementation phase before planner Gate D review. After covering all 7 `popup-app` files, inspect `omega-web/tmp/coverage/coverage-summary.json` for any file with `< 100%` functions or low branch/line coverage, and add targeted tests in the appropriate `omega-web/src/test/agentic/*.agentic.spec.{ts,tsx}` file until overall totals meet `lines >= 90%`, `branches >= 90%`, `functions === 100%`.

## Scope
- In: `omega-web/src/test/agentic/*.agentic.spec.ts`, `omega-web/src/test/agentic/*.agentic.spec.tsx`, `agentic-test-plan.md`
- Out: all files in `omega-web/src/popup-app/`, `omega-web/src/options/`, `omega-web/src/lib/`, `omega-web/src/components/`, `omega-web/src/test/popup/`, `omega-web/src/test/options/`, `omega-web/src/test/profiles/`, `omega-web/src/test/*.test.*`, `omega-web/src/test/setup.ts`, `omega-web/vitest*.config.ts`, `omega-web/package.json`

## Sub-tasks
1. [done] Create `omega-web/src/test/agentic/popup.agentic.spec.tsx` covering `logic.ts`, `main.tsx`, `ProxyNotControllableView.tsx`, `RequestInfoView.tsx`, `AddRuleView.tsx`, `PopupMenuView.tsx`, and `PopupApp.tsx` (including keyboard navigation, temp rules, quick switch, add rule, request info, proxy not controllable, and error states) — done when: running `npx vitest run --config vitest.agentic.config.ts src/test/agentic/popup.agentic.spec.tsx` 3 times in a row passes all 3 runs.
2. [done] Inspect `omega-web/tmp/coverage/coverage-summary.json` and add targeted tests to `omega-web/src/test/agentic/*.agentic.spec.{ts,tsx}` for any remaining uncovered functions (to reach 100% functions overall) and branches/lines (to reach >= 90% overall), running each modified test file 3 times in a row — done when: `coverage-summary.json` total meets `lines >= 90`, `branches >= 90`, `functions >= 100`.
3. [done] Update `agentic-test-plan.md` with final percentages for all 60 files and run the full agent-test + user-test + typecheck verification — done when: every plan entry has a final status and the `## Verify` command exits 0.

## Verify
```sh
cd omega-web && npm run typecheck && npm test && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts || exit 1; done && npx vitest run --config vitest.agentic.config.ts --coverage && node -e "const s=require('./tmp/coverage/coverage-summary.json').total; console.log(JSON.stringify(s)); if (s.lines.pct < 90 || s.branches.pct < 90 || s.functions.pct < 100) process.exit(1);"
```

## Escalate when
- Overall coverage cannot reach >= 90% lines, >= 90% branches, or 100% functions without editing production code (e.g., dead/unreachable function in main code) → stop, set Status: needs-human — reason: unreachable code blocks threshold in <file>
- Any test fails intermittently across the 3 consecutive runs after 3 fix attempts → stop, set Status: needs-human — reason: flaky test in <file>

## Log
- created popup.agentic.spec.tsx: 101 agent tests over the 7 popup-app files (logic, ProxyNotControllableView, RequestInfoView, AddRuleView, PopupMenuView, PopupApp, main.tsx entry); 3 consecutive runs pass
- closed function gaps: clicked the plain custom-profile button (PopupMenuView) and the menu-view external entry (PopupApp onOpenNameExternal); functions now 380/380
- agent coverage totals after popup spec: lines 99.87%, branches 97.49%, functions 100%; popup.agentic.spec.tsx re-run 3x passes (101 tests)
- added 4 targeted tests closing reachable branches (tempRuleProfileName preselect, request-info submit/temp with no emitted info, subdomain toggle with unknown type, choice profile without default name); popup spec now 105 tests, 3x passes; full agent run 604 tests; totals lines 99.87%, branches 97.75%, functions 100%
- updated agentic-test-plan.md: all 60 entries final (7 popup entries done with percentages) + phase-0007 notes; full Verify passed (typecheck + 117 user tests + 3x 604 agent tests + coverage thresholds)

## Evidence
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/popup.agentic.spec.tsx` ×3 → each run: Test Files 1 passed, Tests 101 passed (101)
- `npx vitest run --config vitest.agentic.config.ts --coverage` → Test Files 9 passed, Tests 600 passed; coverage-summary.json total: lines 99.87%, branches 97.49%, functions 100% (380/380)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/popup.agentic.spec.tsx` ×3 (after function-gap fixes) → each run: Test Files 1 passed, Tests 101 passed (101)
- `npx vitest run --config vitest.agentic.config.ts src/test/agentic/popup.agentic.spec.tsx` ×3 (after branch-gap fixes) → each run: Test Files 1 passed, Tests 105 passed (105)
- `npx vitest run --config vitest.agentic.config.ts --coverage` → Test Files 9 passed, Tests 604 passed; totals lines 99.87%, branches 97.75%, functions 100% (380/380)
- phase Verify (`npm run typecheck && npm test && 3x agent run && coverage + thresholds`) → typecheck clean; user tests 117 passed; agent runs 3x each 604 passed; coverage totals lines 99.87 / branches 97.75 / functions 100 → exit 0
