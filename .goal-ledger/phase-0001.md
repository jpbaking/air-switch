# phase-0001 — Lock today's behaviour with bundle and browser tests

- Status: done
- Owner: planner
- Depends on: none
- Goal: Tests that pass on today's build and fail if a new build routes traffic differently.
- Done when: the Verify block exits 0 with EXTENSION_DIR pointing at the published v2.0.1
- Pattern to follow: none

## Context
The existing unit tests cover the CoffeeScript sources and the React UI, not the bundles that ship.
The reference is a build of the baseline commit made with Node.js 22 in a container, and the published v2.0.1.

## Scope
- In: tests/, package.json
- Out: every omega-* folder

## Sub-tasks
1. [done] Write tests/bundle: compile every profile and condition type to a PAC script and record the proxy chosen for each URL — done when: it passes on the reference build and on the published v2.0.1
2. [done] Write tests/e2e: load the extension in Chromium and send requests through a local proxy — done when: it passes on the reference build

## Verify
```sh
D=$(mktemp -d) && gh release download v2.0.1 -R jpbaking/air-switch -p chromium-release.zip -D "$D" && (cd "$D" && unzip -q chromium-release.zip) && npm install --no-audit --no-fund && EXTENSION_DIR="$D" npm run test:bundle && EXTENSION_DIR="$D" npm run test:e2e
```

## Escalate when
- the published version and the reference build give different results → stop, set Status: needs-human — reason: the differing case

## Log
- (append-only, one line per event)
- planner: wrote both suites and recorded golden.json from the reference build

## Evidence
- (append-only: command → observed result)
- bundle tests on the reference build and on the published v2.0.1 → 7 of 7 pass on both: 943 PAC decisions (23 profiles by 41 URLs), the same conditions in JavaScript, the Firefox script
- browser tests on the reference build → 6 of 6 pass in Chromium
