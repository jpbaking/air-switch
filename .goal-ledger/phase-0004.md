# phase-0004 — Update the libraries that ship in the extension

- Status: done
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
1. [done] Update ip-address to 10, tldjs to 2, bluebird to 3, and jsondiffpatch to 0.7, one commit-free step at a time, adapting only the call sites — done when: the bundle and browser tests pass after each
2. [done] Update bootstrap to 3.4.1 and keep jquery on its newest 3.x (3.8.0 on 2026-12-24; Bootstrap 3 does not support jQuery 4) — done when: the popup's network and temp_rules pages open in Chromium without a console error
3. [done] Remove runtime dependencies nothing imports (check limiter) — done when: every dependency in package.json is imported somewhere
4. [done] Record `npm audit` before and after, and for each remaining finding whether the vulnerable code ships in the extension — done when: Evidence lists them

## Verify
```sh
npm ci && npm run lint && npm run build && npm test && npm run test:bundle && npm run test:e2e && npm audit --audit-level=high
```

## Escalate when
- any routing result in tests/bundle/golden.json would change → stop, set Status: needs-human — reason: the library, profile, URL, old and new result
- an update needs more than call-site changes → stop, set Status: needs-human — reason: the library and what it needs

## Log
- (append-only, one line per event)
- 1: ip-address 4.2.0 → 10.7.8: new class names in conditions.coffee; parseIp strips leading zeros in IPv4 octets, which version 10 rejects, so saved conditions such as 010.0.0.1/8 keep working
- 1: tldjs 1.8.0 → 2.3.2: added scripts/util-shim.cjs, because it calls util.deprecate; the unit tests give it the url package the extension ships
- 1: bluebird 2.11.0 → 3.7.2: no source change
- 1: jsondiffpatch 0.1.43 → 0.7.7: no source change; removed noTextDiff from build.mjs, the new default entry has no text diff library
- 1: also updated the other bundled libraries, one at a time: buffer 3.6.2 → 6.0.3, url 0.10.3 → 0.11.4, querystring 0.2.0 → 0.2.1. heap 0.2.7 is the latest
- 1: build.mjs now names chrome88 and firefox140 as the bundles' target, as vite.config.ts does
- 2: bootstrap 3.3.7 → 3.4.1, scriptjs 2.5.8 → 2.5.9; jquery stays on 3.8.0, the newest 3.x
- 4: npm override of minimist to 1.2.8 for coffeelint, whose releases all depend on a vulnerable one

## Evidence
- (append-only: command → observed result)
- 1, 2: after each update: lint, unit, bundle (7) and browser (6) tests → pass; the one exception, a unit test with tldjs 2, passed after the test-setup.mjs change
- 1: ip-address, old and new bundle on 12,252 distinct IP inputs → same compiled PAC code except for "::1/64" with a second suffix ("::1/64/8"), which now is invalid
- 1: ip-address, matching in JavaScript (badge, popup, Firefox) → differs only between an IPv4 and an IPv6 address written with a dotted tail (::ffff:1.2.3.4), which the old library matched by accident
- 1: tldjs, 174 hosts → base domains differ where the public suffix list is newer (a.workers.dev, a.pages.dev, a.vercel.app, a.netlify.app, a.home.arpa), and for malformed hosts (-x.example.com, x-.example.com, a..b.com), which now are their own base domain. golden.json unchanged
- 1: jsondiffpatch, 19,373 random option edits → identical patches; old patches apply with the new version and new patches with the old one
- 1: url, 9,081 URLs → differs only for a raw backslash after the first slash (http://host/\x), which browsers rewrite before the extension sees it; buffer, base64 rule lists → same
- 2: popup/network and popup/temp_rules opened in Chromium, old and new build → same tables, no console or page error
- 3: every package in dependencies is imported by a source file or copied by scripts/build.mjs; limiter is gone
- 4: npm audit before → 11: critical coffeelint, minimist, optimist; high cli, glob, ip-address, jsondiffpatch, lodash.merge, minimatch; moderate bootstrap, mocha
- 4: npm audit after → 4 moderate, exit 0 at --audit-level=high. bootstrap 3.4.1 ships (its CSS and dropdown.js); no fixed 3.x exists. mocha, glob, minimatch are test-only and do not ship
- Verify block, run exactly as written → exit 0; the built extension has the same file list as before this phase
- one earlier run with all suites in parallel failed one agentic test, pages.agentic.spec.tsx:1221; it then passed 6 of 6 full runs and 12 of 12 runs of that file. The test reads the profile name without waiting for it; omega-web is not in this phase
- planner at Gate D: url went back to 0.10.3 and querystring to 0.2.0. url 0.11.4 adds 19 packages, among them get-intrinsic and function-bind, which create functions from strings; Mozilla's web-ext lint counted 23 such places against 17 now. No advisory affects 0.10.3 here
