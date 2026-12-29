# phase-0002 — Protect disabled rules, restores and passwords

- Status: done
- Owner: planner
- Depends on: phase-0001
- Goal: Source mode keeps disabled rules intact, a restore can be cancelled and undone, and a backup can leave passwords out.
- Done when: Unit tests cover the round trip of every condition type, restore cancel/undo, and a backup without passwords.
- Pattern to follow: omega-web/src/options/modals/ResetOptionsConfirmModal.tsx:1

## Context
Disabled rules are written as `Disabled: <original condition text>`, for example `Disabled: Ip: 10.0.0.0/8`. Older versions and SwitchyOmega still read that as a rule that never matches; a new directive would silently enable it there.
Old text such as `Disabled: *.b.com` keeps meaning a host wildcard.
The copy taken before a restore lives in its own IndexedDB store: chrome.storage.local is read whole as the options.
Passwords stay included by default, with a visible plain-text warning; leaving them out is a choice next to the button.

## Scope
- In: omega-pac/src/{rule_list,conditions}.coffee, omega-pac/test/**, omega-web/src/options/**, omega-web/src/lib/**, omega-web/src/test/**, omega-target-chromium-extension/src/coffee/omega_debug.coffee, omega-locales/en_US/**, tests/**
- Out: omega-target/src/options.coffee reset and upgrade

## Sub-tasks
1. [done] Keep the original condition of a disabled rule through compose and parseOmega — done when: a test round-trips every condition type, disabled, and re-enabling returns the original
2. [done] Confirm before restoring, naming what is replaced and warning when the backup has no passwords — done when: cancelling leaves the options untouched in a test
3. [done] Save the current settings before a restore and offer `Undo last restore` — done when: a test restores, undoes and gets the first options back, and `Reset options` deletes the copy
4. [done] Add `Include proxy passwords` to Make backup — done when: a backup made without it contains no password of any profile and still restores

## Verify
```sh
npm run build && npm test && npm run test:bundle && npm run test:e2e
```

## Escalate when
- a condition type has no text form that parses back to the same condition → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- lint, typecheck, 147 PAC, 734 web, 14 bundle and 16 browser tests pass
