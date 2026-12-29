# phase-0004 — Add the rule tester, search and warnings

- Status: done
- Owner: planner
- Depends on: phase-0002
- Goal: Auto Switch users can see which rule a URL hits, find rules, and spot rules that can never match.
- Done when: Unit tests show the tester agrees with the generated PAC script, and warnings have no false positives on the test set.
- Pattern to follow: omega-web/src/options/profiles/SwitchProfileEditor.tsx:296

## Context
The tester runs in the page with OmegaPac on the unsaved draft and follows nested profiles to the end.
Chromium hides the path of https:// URLs from PAC scripts, so the tester must do the same there and say so.
Warnings only cover certain cases: identical conditions, a host wildcard inside an earlier one, an IP range inside an earlier one, and anything after a match-all rule.
Dragging is off while a search is active; rule numbers stay the real ones.

## Scope
- In: omega-web/src/{options,lib,styles,test}/**, omega-locales/en_US/**
- Out: omega-pac/src/**, how rules are stored or matched

## Sub-tasks
1. [done] Add a URL tester above the rules, naming the rule, each profile on the way and the final result — done when: tests cover a match, the default, a disabled rule, a nested switch profile and an https path rule
2. [done] Add rule search over pattern, profile and note — done when: editing, moving and deleting a found rule changes the right one in a test
3. [done] Mark duplicate and unreachable rules with the number of the rule that hides them — done when: a test compares every warning with real matching over sample URLs

## Verify
```sh
npm run typecheck --workspace omega-web && npm run build && npm test
```

## Escalate when
- the tester and the PAC script disagree for a reason other than the https path → stop, set Status: needs-human — reason: the exact case and the options

## Log
- drafted
- started
- completed

## Evidence
- all suites pass; the tester agrees with the PAC scripts for every bundle test URL; coverage 98.7% lines, 94.4% branches
