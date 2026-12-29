# phase-0006 — Ship Spanish and Ukrainian and correct the docs

- Status: done
- Owner: planner
- Depends on: phase-0004, phase-0005
- Goal: The build has complete Spanish and Ukrainian, and every public claim and link is true.
- Done when: Both catalogs have every English key, and a link check finds no dead link.
- Pattern to follow: omega-locales/ko_KR/LC_MESSAGES/omega-web.po:1

## Context
Spanish and Ukrainian have about 335 of 385 strings; the missing and new ones are drafted by Claude and the pull request says so.
Other languages show English for new strings.
The README must state the languages that really ship.
The owner decides at approval whether GitHub Issues is turned on or its links are replaced.

## Scope
- In: omega-locales/**, scripts/build.mjs, tests/**, README.md, docs/**, .github/ISSUE_TEMPLATE.md
- Out: translations that already exist

## Sub-tasks
1. [done] Complete es and uk and add them to the build — done when: a test finds no key missing and placeholders equal to English
2. [done] Correct the language claim, the rustyconduit address, the README anchor and the dist/AirSwitch path — done when: every link in README.md and docs answers and every anchor exists
3. [done] Apply the owner's choice for GitHub Issues — done when: no page sends people to a closed tracker
4. [done] Document the new features, the shortcuts, the password choice and the content security policy — done when: the FAQ and quickstart describe the built extension

## Verify
```sh
npm run build && npm run test:bundle && npm run test:e2e
```

## Escalate when
- none expected; stop if a link's right target is unknown → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- es and uk complete with the same placeholders, tags and links as English, broken markup in shipped languages is tested; README names the 8 languages; all links and anchors answer; GitHub Issues enabled; features, shortcuts, passwords and CSP documented; all suites pass (19 bundle, 14 chromium, 5 firefox, 1 update, 134 web, 631 agentic, 147 pac)
