# phase-0004 — Update the libraries that ship in the extension

- Status: ongoing
- Owner: executor
- Depends on: phase-0003
- Goal: Every library bundled or copied into the extension is current, or Evidence says why it stays.
- Done when: the Verify block exits 0
- Pattern to follow: none

## Context
This code decides where users' traffic goes, so tests/bundle must stay unchanged. The one allowed difference is a base domain that changes because
the public suffix list in tldjs is newer. Update one library at a time and run the bundle and browser tests after each.
uglify-js stays on 2.8.29: omega-pac builds PAC scripts from its version 2 AST classes, and version 3 would mean rewriting that source.
xhr, limiter, and uglify-js (npm) were already removed in phase-0002, because nothing used them.
After phase-0002, `npm audit --audit-level=high` reports 18 findings (8 high, 5 critical); test-only tools (mocha, chai, coffeelint, lolex) may be updated or replaced here too.
jsondiffpatch patches can be stored in users' synced data, so old and new formats must be compatible.

## Scope
- In: package.json, package-lock.json, scripts/, omega-pac/src/conditions.coffee, omega-pac/src/utils.coffee, omega-target/src/options.coffee, omega-target/src/browser_storage.coffee, omega-target/src/storage.coffee, omega-target-chromium-extension/src/module/ (only call changes an update forces)
- Out: omega-pac/src/pac_generator.coffee, omega-pac/uglifyjs.js, omega-web/vendor/, tests/ except as stated in Context

## Sub-tasks
1. [ongoing] Update ip-address to 10, tldjs to 2, bluebird to 3, and jsondiffpatch to 0.7, one commit-free step at a time, adapting only the call sites — done when: the bundle and browser tests pass after each
2. [todo] Update bootstrap to 3.4.1 and keep jquery on its newest 3.x (3.8.0 on 2026-12-24; Bootstrap 3 does not support jQuery 4) — done when: the popup's network and temp_rules pages open in Chromium without a console error
3. [todo] Remove runtime dependencies nothing imports (check limiter) — done when: every dependency in package.json is imported somewhere
4. [todo] Record `npm audit` before and after, and for each remaining finding whether the vulnerable code ships in the extension — done when: Evidence lists them

## Verify
```sh
npm ci && npm run lint && npm run build && npm test && npm run test:bundle && npm run test:e2e && npm audit --audit-level=high
```

## Escalate when
- any routing result in tests/bundle/golden.json would change → stop, set Status: needs-human — reason: the library, profile, URL, old and new result
- an update needs more than call-site changes → stop, set Status: needs-human — reason: the library and what it needs

## Log
- (append-only, one line per event)

## Evidence
- (append-only: command → observed result)
