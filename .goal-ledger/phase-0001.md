# phase-0001 — Close the security gaps and the monitor crash

- Status: done
- Owner: planner
- Depends on: none
- Goal: No other extension can read settings, no extension page can load remote content, and busy tabs don't crash the monitor.
- Done when: The new e2e and unit checks pass, and the bundles contain no external API.
- Pattern to follow: tests/e2e/extension.test.mjs:93 (one test per promise, through the built extension)

## Context
The external API trusts one hardcoded extension ID and returns passwords with getOptions: delete it, don't restrict it.
Custom CSS with a remote url() was seen making requests in 2.1.0. A content security policy makes the browser enforce the zero-requests claim.
Decided policy: only the extension's own files, plus data: images and fonts and inline styles, which themes need.

## Scope
- In: omega-target-chromium-extension/{overlay/manifest*.json,index.coffee,src/**}, omega-pac/test/**, tests/**, docs/privacy.md, docs/faq.md
- Out: stored option names and backup format

## Sub-tasks
1. [done] Delete external_api.coffee, the switched-off SwitchySharp bridge and every use of them — done when: `rg -i 'externalapi|onConnectExternal|switchysharp' omega-target-chromium-extension/src omega-target-chromium-extension/index.coffee` finds nothing
2. [done] Add the content security policy to both manifests — done when: an e2e test restores custom CSS with a remote url() and @import and the test server receives no request, in Chromium and Firefox
3. [done] Fix the undefined `tab` in web_request_monitor.coffee setTabRequestInfo and keep its counters right after the reset — done when: a test with more than 1,000 failed requests passes and fails on the old code

## Verify
```sh
npm run lint && npm run build && npm run test:bundle && npm run test:e2e
```

## Escalate when
- a shipped page or theme needs a remote or inline script to work → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- lint, 14 bundle tests and 15 browser tests pass; the CSS and monitor tests fail on the 2.1.0 code
