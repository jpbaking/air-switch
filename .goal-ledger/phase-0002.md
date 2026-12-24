# phase-0002 — Replace Grunt, Browserify, and Bower with one esbuild script

- Status: ongoing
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
1. [ongoing] Vendor lib/zero-dependencies from the published chromium zip into omega-web/vendor/zero-dependencies/ byte for byte, with a short README.md there naming the source and the date — done when: `diff -r` against the unpacked zip shows only that README.md
2. [todo] Write scripts/build.mjs with `build` and `release` commands covering: the three global bundles, omega_webext_proxy_script.min.js, the one-to-one CoffeeScript files, the locale conversion (use gettext-parser instead of po2json), the Vite build, copying overlay, img, popup, themes, vendored and npm library files, COPYING and AUTHORS, and the two release zips with the same manifest handling as today (drop the "downloads" permission) — done when: `npm run build && npm run release` exits 0
3. [todo] Take bootstrap, jquery, and script.js (npm package scriptjs) from npm at exactly the versions in the published zip, copied to the same paths — done when: those files are byte-identical to the zip, or Evidence explains the difference
4. [todo] Move the CoffeeScript unit tests and lint to root scripts: `npm test` runs mocha for omega-pac (with TZ=Europe/London) and omega-web's vitest suites, `npm run lint` runs coffeelint with the rules from grunt/coffeelint.coffee — done when: the number of passing tests is not lower than on the baseline
5. [todo] Delete the Grunt, Browserify, and Bower files listed in Scope, and dependencies nothing uses — done when: `git grep -niE 'grunt|browserify|bower' -- ':!docs' ':!README.md' ':!.github' ':!.goal-ledger' ':!omega-web/vendor' ':!AUTHORS'` finds nothing
6. [todo] Compare the new build with the unpacked reference: same file list apart from hashed names in assets/, and every file identical except the four bundles and assets/ — done when: Evidence lists each remaining difference and its cause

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

## Evidence
- (append-only: command → observed result)
