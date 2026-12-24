# phase-0002 — Replace Grunt, Browserify, and Bower with one esbuild script

- Status: done
- Owner: executor
- Depends on: phase-0001
- Goal: `npm ci && npm run build` at the repo root produces the same extension, and Grunt, Browserify, and Bower are gone.
- Done when: the Verify block exits 0
- Pattern to follow: the Grunt configuration this replaces: omega-*/grunt/*.coffee, omega-*/Gruntfile.coffee, omega-target-chromium-extension/grunt-po2crx.coffee

## Context
Today four packages build separately with Grunt; `npm link` joins them, and Bower fetches front-end files. The new layout is one script,
scripts/build.mjs, and one root package.json (type: module) with a committed package-lock.json and `"workspaces": ["omega-web"]`.
Facts that are easy to miss:
- The service worker is an ES module that imports the bundles for their side effects, so each bundle must assign its global explicitly:
  `globalThis.OmegaPac`, `globalThis.OmegaTarget`, `globalThis.OmegaTargetChromium`. A plain `var` from an IIFE is not enough.
- The `browser` fields of omega-pac, omega-target, and omega-target-chromium-extension replace modules with shims. esbuild honours them with platform "browser".
- Browserify supplies Node's url, buffer, and querystring. Use the npm packages of those names, at the major Browserify used in the old build.
- CoffeeScript is `coffeescript` 1.12.7 (not 2). src/coffee/*.coffee are compiled one to one with the default function wrapper; the rest are bundled.
- Library versions do not change in this phase, except where the old package cannot be installed on Node.js 26.
- One omega-pac unit test already fails on the baseline: "Profiles #pacResult should return special compatible result for SOCKS5" (142 pass, 1 fails). CI never ran this suite. Mark it pending (`it.skip`) with a one-line comment; do not change the source.
- omega-web's tests load `omega-pac/omega_pac.min.js`, so that file must still be produced before they run.
- The old build used url 0.10.3, buffer 3.6.2, querystring-es3 0.2.1, bluebird 2.11.0, jsondiffpatch 0.1.43, ip-address 4.2.0, tldjs 1.8.0, heap 0.2.7, xhr 1.17.1, jQuery 3.8.0, and Bootstrap 3.3.7.
- The reference is the published v2.0.1: `gh release download v2.0.1 -R jpbaking/air-switch -p '*.zip'`.

## Scope
- In: package.json, package-lock.json, scripts/, .gitignore, .gitattributes, omega-web/package.json, omega-web/vendor/, omega-pac/package.json, omega-target/package.json, omega-target-chromium-extension/package.json, and deleting: omega-build/, every omega-*/grunt/ folder, every omega-*/Gruntfile.coffee, omega-target-chromium-extension/grunt-po2crx.coffee, omega-web/bower.json
- Out: omega-*/src/, omega-*/index.coffee, omega-*/test/ (except the one it.skip), omega-target-chromium-extension/overlay/, tests/bundle/golden.json, .github/, README.md, docs/

## Sub-tasks
1. [done] Vendor lib/zero-dependencies from the published chromium zip into omega-web/vendor/zero-dependencies/ byte for byte, with a short README.md there naming the source and the date — done when: `diff -r` against the unpacked zip shows only that README.md
2. [done] Write scripts/build.mjs with `build` and `release` commands covering: the three global bundles, omega_webext_proxy_script.min.js, the one-to-one CoffeeScript files, the locale conversion (use gettext-parser instead of po2json), the Vite build, copying overlay, img, popup, themes, vendored and npm library files, COPYING and AUTHORS, and the two release zips with the same manifest handling as today (drop the "downloads" permission) — done when: `npm run build && npm run release` exits 0
3. [done] Take bootstrap, jquery, and script.js (npm package scriptjs) from npm at exactly the versions in the published zip, copied to the same paths — done when: those files are byte-identical to the zip, or Evidence explains the difference
4. [done] Move the CoffeeScript unit tests and lint to root scripts: `npm test` runs mocha for omega-pac (with TZ=Europe/London) and omega-web's vitest suites, `npm run lint` runs coffeelint with the rules from grunt/coffeelint.coffee — done when: the number of passing tests is not lower than on the baseline
5. [done] Delete the Grunt, Browserify, and Bower files listed in Scope, and dependencies nothing uses — done when: `git grep -niE 'grunt|browserify|bower' -- ':!docs' ':!README.md' ':!.github' ':!.goal-ledger' ':!omega-web/vendor' ':!AUTHORS'` finds nothing
6. [done] Compare the new build with the unpacked reference: same file list apart from hashed names in assets/, and every file identical except the four bundles and assets/ — done when: Evidence lists each remaining difference and its cause

## Verify
```sh
npm ci && npm run lint && npm run build && npm test && npm run test:bundle && npm run test:e2e && npm run release && git diff --exit-code HEAD -- tests/bundle/golden.json omega-pac/src omega-target/src omega-target-chromium-extension/src omega-target-chromium-extension/overlay
```

## Escalate when
- a bundle or browser test fails and the cause is not a build mistake → stop, set Status: needs-human — reason: the case, expected and actual
- a source file under omega-*/src/ would have to change → stop, set Status: needs-human — reason: the file and why
- a locale file differs from the reference in any message → stop, set Status: needs-human — reason: the file, key, and both values

## Log
- (append-only, one line per event)
- 1: vendored zero-dependencies from chromium-release.zip v2.0.1; root .gitattributes keeps the bytes (-text)
- 2: wrote scripts/build.mjs; Vite writes straight into the extension build folder, so omega-web/build is no longer used
- 2: each global bundle sets module.exports under Node.js and globalThis elsewhere, as the old wrapper did, because two omega-web tests require() omega_pac.min.js
- 2: left out jsondiffpatch's diff_match_patch file: v2.0.1 never shipped it, and esbuild added its code without making it loadable
- 3: bootstrap 3.3.7, jquery 3.8.0, scriptjs 2.5.8 come from npm
- 4: added scripts/test-setup.mjs: omega-pac's tests load the shipped url package and uglifyjs.js; Node.js 26's own url.parse throws on "http://time-00:00:00/", which failed 3 TimeCondition tests
- 4: marked the SOCKS5 #pacResult test it.skip; the first full run failed lint on that comment's length, fixed
- 5: deleted the old build files; removed the unused packages xhr, limiter, sinon, sinon-chai and uglify-js (the last one pulled in uglify-to-browserify)
- 6: compared both release zips with v2.0.1

## Evidence
- (append-only: command → observed result)
- 1: diff -r <v2.0.1>/lib/zero-dependencies omega-web/vendor/zero-dependencies → only README.md
- 2: npm run build && npm run release → exit 0; both zips written to dist/
- 3: diff -r of lib/jquery, lib/bootstrap, lib/script.js against v2.0.1 → identical
- 4: npm test → omega-pac 142 passing, 1 pending (baseline 142 passing, 1 failing); omega-web 118 + 604 passed, test files unchanged; npm run lint → 0 errors in 42 files
- 5: the git grep of sub-task 5 → no output, exit 1
- 6: file lists of both zips → the same 299 files as v2.0.1, assets/ hashes included; _locales, assets, manifest.json identical
- 6: seven files differ. The four bundles: esbuild's module wrapper instead of Browserify's, and the two causes below
- 6: background.js, background_preload.js, omega_target_web.js: the old Grunt plugin compiled them with CoffeeScript 1.7.1, now 1.12.7. Compiling the sources with 1.7.1 gives v2.0.1's four one-to-one files byte for byte; the differences seen are generated variable names and dropped empty-string prefixes
- 6: querystring 0.2.0 replaces querystring-es3 0.2.1 (same code without old-browser fallbacks); url 0.10.3 brings punycode 1.3.2 instead of 1.4.1 (diff: comments, version, export wrapper, "new RangeError")
- Verify block, run exactly as written → exit 0; bundle tests 7 of 7, browser tests 6 of 6
- not part of this phase: npm audit --audit-level=high reports 18 findings (8 high, 5 critical)
