# phase-0007 — Prepare release 2.2.0

- Status: ongoing
- Owner: planner
- Depends on: phase-0006
- Goal: 2.2.0 is versioned, documented with fresh screenshots and passes everything CI runs.
- Done when: The full verification passes and every screenshot was looked at.
- Pattern to follow: ../../.agents/skills/airswitch-release/SKILL.md steps 1 to 3

## Context
New features and no broken profiles or backups: a minor version.
The popup screenshot must show the popup the toolbar opens.
Pushing, the pull request, merging and tagging happen only as far as the owner agreed.

## Scope
- In: omega-target-chromium-extension/overlay/manifest*.json, docs/**, README.md, agentic-test-plan.md
- Out: application code, except fixes for problems found here

## Sub-tasks
1. [todo] Set version 2.2.0 in both manifests — done when: both say 2.2.0
2. [todo] Add rule tester and backup shots, retake all screenshots and look at each — done when: none has a leftover hover, half-filled field or wrong row
3. [todo] Update from 2.1.0 with real settings in both browsers — done when: profiles, rules, passwords and themes survive
4. [todo] Run the full verification — done when: every command exits 0

## Verify
```sh
npm run lint && npm run typecheck --workspace omega-web && npm run build && npm test && npm run test:bundle && npm run test:e2e && npm audit --audit-level=high && npm run release
```

## Escalate when
- a check fails for a reason outside this goal → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started

## Evidence
- none yet
