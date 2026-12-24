# GOAL — Replace the build tools and refresh the libraries

## Goal
- Goal ID: 20261224-modern-build
- Outcome: AirSwitch builds reproducibly with esbuild and Vite from one committed lock file on Node.js 26 LTS, without Grunt, Browserify, or Bower; the extension behaves the same, and its own source code stays as it is apart from small call changes that a library update needs.
- Done when: the Full verification command exits 0, and the built extension contains the same files as v2.0.1 apart from hashed asset names and the library files phase-0004 updates.
- Goal status: executing
- Goal status meaning: drafting | approved | executing | blocked-on-human | in-review | awaiting-acceptance | completed | abandoned
- Last completed phase: phase-0002

## Execution
- Execution mode: delegated
- Planner tier: Claude Opus 5.6 (plans, writes the behaviour tests, reviews, accepts for the user)
- Executor tier: claude --model opus --effort medium via the herdr-subagent skill
- Full verification: npm ci && npm run build && npm test && npm run test:bundle && npm run test:e2e && npm run release && npm audit --audit-level=high

## Git
- Repository: yes
- Strategy: isolated-branch
- Starting branch: main
- Work branch: goal/20261224-modern-build
- Baseline commit: 065b90e33c7291177cabc172c0115a813b5296a8
- Starting upstream at start: origin/main@065b90e33c7291177cabc172c0115a813b5296a8
- Work upstream at start: none

## Phases
- [done] phase-0001 — Lock today's behaviour with bundle and browser tests
- [done] phase-0002 — Replace Grunt, Browserify, and Bower with one esbuild script
- [needs-human — reason: with jsdom 31.3.0 (latest) two agentic UI tests need a new expected value; may they change, or should jsdom stay at ^26.1.0? popup.agentic.spec.tsx:956 button name was "nodefault " plus empty brackets, now without the space; modals.agentic.spec.tsx:233 color was var(--as-danger), now rgb(0, 0, 0)] phase-0003 — Update the options and popup UI toolchain
- [todo] phase-0004 — Update the libraries that ship in the extension
- [todo] phase-0005 — Update the workflows and docs for Node.js 26 LTS

## Handoff
- Current position: phase-0003 blocked
- Next role: planner
- Next action: resolve phase-0003 blocker
- Last verified evidence: from a fresh clone: build, 864 unit tests, 7 bundle and 6 browser tests pass; the zips hold the same 299 files as v2.0.1
- Blockers: with jsdom 31.3.0 (latest) two agentic UI tests need a new expected value; may they change, or should jsdom stay at ^26.1.0? popup.agentic.spec.tsx:956 button name was "nodefault " plus empty brackets, now without the space; modals.agentic.spec.tsx:233 color was var(--as-danger), now rgb(0, 0, 0)

## Review
- Reviewed by: none
- Verification result: none
- Diff reviewed: none
- Findings: none

## Log
- created ledger with 5 phases (first ledger in this repo)
- user approved Gates A to C on 2026-12-24: replace the build tools and keep the extension's source code as it is; goal branch, pull request, merge by the planner once CI and Gate D pass. No release tag
- planner decision: CoffeeScript stays on 1.x (package coffeescript 1.12.7). 7 of 44 source files do not compile with CoffeeScript 2, so moving would mean rewriting source
- planner decision: the third-party files Bower fetched from the tip of github.com/zero-peak/zero-dependencies are vendored from the published v2.0.1, so a build can no longer pick up an unreviewed change
- planner decision: package-lock.json is committed from now on; until now every build resolved its own versions
- planner completed phase-0001
- delegated phase-0002
- executor completed phase-0002
- planner verified phase-0002 from a fresh clone and accepted its extra choices (test-setup.mjs, module.exports in the bundle footer, noTextDiff)
- planner found, not fixed: omega-target/src/options.coffee:272 tests `!err instanceof ProfileNotExistError`, which is always false; an existing bug, left for the user
- delegated phase-0003
- executor blocked on phase-0003: jsdom 31 changes two expected test values
