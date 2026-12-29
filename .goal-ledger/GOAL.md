# GOAL — AirSwitch 2.2.0

## Goal
- Goal ID: 20261229-airswitch-2-2
- Outcome: AirSwitch 2.2.0 contains every fix, feature and cleanup from the 2026-12-29 review and is ready to release.
- Done when: every phase is done, the full verification passes, and both manifests say 2.2.0.
- Goal status: awaiting-acceptance
- Goal status meaning: drafting | approved | executing | blocked-on-human | in-review | awaiting-acceptance | completed | abandoned
- Last completed phase: phase-0007

## Execution
- Execution mode: solo
- Planner tier: Claude Opus 5.6
- Executor tier: same
- Full verification: npm ci && npm run lint && npm run typecheck --workspace omega-web && npm run build && npm test && npm run test:agentic --workspace omega-web -- --coverage --coverage.thresholds.lines=90 --coverage.thresholds.branches=90 --coverage.thresholds.functions=90 && npm run test:bundle && npm run test:e2e && npm audit --audit-level=high && npm run release

## Git
- Repository: yes
- Strategy: isolated-branch
- Starting branch: main
- Work branch: goal/20261229-airswitch-2-2
- Baseline commit: 32fcc909dd6d5f4df7b372b3f1f546e09e090c20
- Starting upstream at start: origin/main@32fcc909dd6d5f4df7b372b3f1f546e09e090c20
- Work upstream at start: none

## Phases
- [done] phase-0001 — Close the security gaps and the monitor crash
- [done] phase-0002 — Protect disabled rules, restores and passwords
- [done] phase-0003 — Open the React popup from the toolbar
- [done] phase-0004 — Add the rule tester, search and warnings
- [done] phase-0005 — Add profile shortcuts and trim what ships
- [done] phase-0006 — Ship Spanish and Ukrainian and correct the docs
- [done] phase-0007 — Prepare release 2.2.0

## Handoff
- Current position: all phases done, review passed
- Next role: planner
- Next action: owner reviews the pull request; merge, tag and store release only when the owner asks
- Last verified evidence: phase-0007: both manifests 2.2.0; 10 screenshots retaken and looked at; update from the released 2.1.0 keeps all 16 settings incl. passwords and custom CSS in Chromium and Firefox; found and fixed a crash of the options page when a rule changes its condition type (phase 4 code) and texts promising removed online features; full verification exit 0: 147 pac, 134 web, 635 agentic (98.7% lines, 94.4% branches), 19 bundle, 15 chromium, 5 firefox, 1 update, audit, release
- Blockers: none

## Review
- Reviewed by: Claude Opus 5.6 (planner)
- Verification result: every command of the full verification exits 0; suites run again after the last fix
- Diff reviewed: 32fcc90..HEAD, all source, build, test and doc changes read; translations checked by tests/bundle/locales.test.mjs
- Findings: invalid IP addresses from a hand-made backup could break the rule tester (fixed, tested)

## Log
- created ledger with 7 phases
- owner approved the plan and the goal branch: do all phases, push the branch and open a pull request; do not merge or tag
- owner chose to turn GitHub Issues on for jpbaking/air-switch (phase-0006)
- phase-0001 started
- phase-0001 done
- phase-0002 started
- phase-0002 done
- phase-0003 started
- phase-0003 done
- phase-0004 started
- phase-0004 done
- phase-0005 started
- phase-0005 done
- phase-0006 started
- phase-0006 done
- phase-0007 started
- phase-0007 done
- Gate D review passed after one fix
