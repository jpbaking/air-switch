# phase-0003 — Open the React popup from the toolbar

- Status: done
- Owner: planner
- Depends on: phase-0002
- Goal: The toolbar opens popup.html in every supported browser, with nothing the old popup did missing, and the old popup is gone.
- Done when: Browser tests drive the popup the manifest names, and no file refers to popup/index.html or popup-iframe.
- Pattern to follow: omega-web/src/popup/js/profiles.js:1 (the behaviour to match)

## Context
2.1.0 opens the old popup/index.html; React only draws its sub-views.
Missing from React today: the Temp rules manager entry, Clear temp rule, the showExternalProfile setting, h/l and Left/Right for menus, focus on the active profile, and Firefox's permission check.
The Network Monitor and Temp Rules pages stay as they are and still need jQuery, Bootstrap and script.js.

## Scope
- In: omega-web/{popup.html,src/popup/**,src/popup-app/**,src/lib/**,src/styles/**,src/test/**,vendor/**}, omega-target-chromium-extension/{overlay/**,src/**}, scripts/build.mjs, tests/**
- Out: omega-web/src/popup/{network,temp_rules}/** beyond shared file paths

## Sub-tasks
1. [done] Add the missing behaviours to the React popup — done when: a unit test covers each item listed in Context
2. [done] Move Firefox's permission check into the React popup or in front of it — done when: Firefox without site or private-window access shows the grant page, and with both shows the menu
3. [done] Point both manifests, setPopup and the Android case at popup.html — done when: the e2e popup test opens the address chrome.action.getPopup returns
4. [done] Delete the old popup, popup-iframe and iframeResizer — done when: `rg 'popup-iframe|popup/index.html|iframeResizer' omega-web omega-target-chromium-extension/{overlay,src} scripts` finds nothing
5. [done] Check size, scrolling and light, dark and custom themes with 2 and 30 profiles — done when: screenshots in both browsers show no clipping

## Verify
```sh
npm run typecheck --workspace omega-web && npm run build && npm test && npm run test:e2e
```

## Escalate when
- a browser cannot size or show popup.html as a toolbar popup → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- all suites pass; the real toolbar popup measured in Chromium and Firefox with few and 30+ profiles
