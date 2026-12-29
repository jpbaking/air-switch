# phase-0005 — Add profile shortcuts and trim what ships

- Status: done
- Owner: planner
- Depends on: phase-0003
- Goal: Profiles switch from the keyboard without the popup, the monitor idles when nobody watches, and unused files are gone.
- Done when: Tests cover the commands and the idle monitor, and the package is smaller than 2.1.0's.
- Pattern to follow: omega-target-chromium-extension/src/coffee/background.coffee:21

## Context
Commands: last-profile, and profile-1 to profile-9 in popup order. Only last-profile gets a suggested key (Alt+Shift+L); the user assigns the rest.
The Network Monitor needs each request's profile, so work it out only while its page is connected, and for earlier requests when it connects.
proxy_impl_script.coffee only serves Firefox before 60; the minimum is 140.

## Scope
- In: omega-target-chromium-extension/{overlay/manifest*.json,index.coffee,src/**}, omega-target/src/options.coffee, omega-web/{src/options/pages/UiPage.tsx,src/options/helpers.ts,src/test/**,vendor/**}, omega-locales/en_US/**, scripts/**, tests/**, docs/faq.md
- Out: proxy_impl_listener.coffee (Firefox for Android), the error badge

## Sub-tasks
1. [done] Add the commands and remember the previous profile — done when: tests switch by number, go back and forth, and ignore a deleted profile
2. [done] Match requests to profiles only while the Network Monitor is open — done when: a test counts no matching while it is closed and the page still shows profiles for earlier requests
3. [done] Remove the script proxy, its bundle, jQuery UI and any vendored file nothing loads — done when: every file left in the build's lib and js folders is referenced

## Verify
```sh
npm run lint && npm run build && npm test && npm run test:bundle && npm run test:e2e
```

## Escalate when
- a file looks unused but a supported browser loads it → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- all suites pass; package 1.42 MB against 1.63 MB in 2.1.0
