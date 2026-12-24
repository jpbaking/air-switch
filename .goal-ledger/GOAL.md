# GOAL — Replace the build tools and refresh the libraries

## Goal
- Goal ID: 20261224-modern-build
- Outcome: AirSwitch builds reproducibly with esbuild and Vite from one committed lock file on Node.js 26 LTS, without Grunt, Browserify, or Bower; the extension behaves the same, and its own source code stays as it is apart from small call changes that a library update needs.
- Done when: the Full verification command exits 0, and the built extension contains the same files as v2.0.1 apart from hashed asset names and the library files phase-0004 updates.
- Goal status: completed
- Goal status meaning: drafting | approved | executing | blocked-on-human | in-review | awaiting-acceptance | completed | abandoned
- Last completed phase: phase-0005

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
- [done] phase-0003 — Update the options and popup UI toolchain
- [done] phase-0004 — Update the libraries that ship in the extension
- [done] phase-0005 — Update the workflows and docs for Node.js 26 LTS

## Handoff
- Current position: completed
- Next role: planner
- Next action: none
- Last verified evidence: Full verification exit 0 on 2026-12-24
- Blockers: none

## Review
- Reviewed by: planner (Claude Opus 5.6), 2026-12-24
- Verification result: Full verification exit 0: omega-pac 143 (1 pending), omega-web 118 and 604, bundle 7, browser 6. Same file list, manifest, and locales as v2.0.1. A profile made with v2.0.1 keeps its settings and routes the same after the upgrade. web-ext lint: 0 errors
- Diff reviewed: the whole range, phase by phase; vendored files compared byte for byte with the published v2.0.1; lock file not read line by line
- Findings: url held at 0.10.3 (see phase-0004). Not run in a real Firefox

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
- planner closed phase-0003 after changing two test expectations tied to jsdom, not to the app
- planner found, not fixed: tokens.css uses color-mix(), which needs Chrome 111, but the manifest allows Chrome 88 (same in v2.0.1); left for the user
- delegated phase-0004
- executor completed phase-0004
- planner verified phase-0004: diff read; golden.json unchanged; accepted the extra updates and the leading-zero handling, which gives the same result as v2.0.1 for 010.0.0.1; added a unit test for it and made a flaky agentic test wait for its data
- to be named to the user: the newer public suffix list changes suggested base domains (for example a.pages.dev), and an IP condition with two prefixes (::1/64/8) is no longer accepted
- delegated phase-0005
- executor completed phase-0005
- planner verified phase-0005 and Gate D passed after holding url at 0.10.3
- accepted under the approval the user gave on 2026-12-24 (merge by the planner once CI and review pass); the squash merge happens only if pull request CI is green
