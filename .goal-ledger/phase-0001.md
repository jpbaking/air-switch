# phase-0001 — Fix core and popup logic bugs

- Status: done
- Owner: executor
- Depends on: none
- Goal: Fix the 5 core/popup logic bugs in `omega-web/src/popup-app/logic.ts`, `omega-web/src/lib/omegaTarget.ts`, and `omega-web/src/lib/profiles.ts` while keeping `tsc --noEmit` and all user tests passing.
- Done when: All 5 production fixes are implemented, `cd omega-web && npm run typecheck && npm test` passes cleanly, and no out-of-scope files were modified.
- Pattern to follow: `omega-web/src/popup-app/logic.ts:55-84` and `omega-web/src/lib/profiles.ts:70-114`

## Context
These 5 bugs were surfaced by the agentic unit test suite in `48ac633` and approved by the user for fixing. Do NOT modify agent test files (`omega-web/src/test/agentic/**`) in this phase — agent tests will be reconciled cleanly in `phase-0004`. All 117 existing user tests (`npm test`) must stay green. User decisions locked in:
- `getProfileColor`: virtual profile's own color wins if set; if unset, fall back to target along the chain.
- Hidden `_`-prefixed names: disallowed in `isValidNewProfileName` and excluded in `profilesByNames`.

## Scope
- In: `omega-web/src/popup-app/logic.ts`, `omega-web/src/lib/omegaTarget.ts`, `omega-web/src/lib/profiles.ts`
- Out: `omega-web/src/test/agentic/**`, `omega-web/src/test/**`, `omega-web/src/options/**`, `omega-web/src/components/**`, `agentic-test-plan.md`

## Sub-tasks
1. [done] Fix `generateConditionSuggestion` in `omega-web/src/popup-app/logic.ts:62-70`: always escape `[` and `]` in `currentDomainEscaped` when `currentDomain.indexOf(':') >= 0` (even if `currentDomain` already starts with `[`), and detect IPv4 with `/^(\d{1,3}\.){3}\d{1,3}$/` instead of `/[0-9]$/` — done when: `[fe80::1]` produces `HostRegexCondition: '^\\[fe80::1\\]$'` and `server1` is treated as a hostname (not an IP).
2. [done] Fix `openNetworkInspector` in `omega-web/src/popup-app/logic.ts:202-208`: omit `?tabId=...` when `activeTabId` is null/empty (open `popup/network/index.html`), and encode `activeTabId` when present (`popup/network/index.html?tabId=${encodeURIComponent(activeTabId)}`) — done when: calling `openNetworkInspector('')` opens `...popup/network/index.html` without `tabId=null`.
3. [done] Fix `profilesByNames` in `omega-web/src/popup-app/logic.ts`: exclude hidden `_`-prefixed profile names (using `isProfileNameHidden(name)` in addition to `isProfileNameReserved(name)`) — done when: `_hidden` is excluded by `profilesByNames`.
4. [done] Fix `lastUrl` in `omega-web/src/lib/omegaTarget.ts:35-54`: store `JSON.stringify(url)` via `localStorage.setItem(key, JSON.stringify(url))` (keeping the `try { return JSON.parse(raw); } catch { return raw; }` read fallback for legacy raw values) — done when: `lastUrl('/theme')` writes `'"/theme"'` and `lastUrl()` parses it without hitting the catch block.
5. [done] Fix `getProfileColor` and `isValidNewProfileName` in `omega-web/src/lib/profiles.ts:70-114`: in `getProfileColor`, preserve the first defined color (`if (!color && current.color) color = current.color;` or `color = color ?? current.color`) so a virtual profile's own color wins over its target while still falling back to target when unset; in `isValidNewProfileName`, reject `_`-prefixed names via `if (isProfileNameReserved(trimmed) || isProfileNameHidden(trimmed)) return false;` — done when: `cd omega-web && npm run typecheck && npm test` passes.

## Verify
```sh
cd omega-web && npm run typecheck && npm test
```

## Escalate when
- An existing user test in `omega-web/src/test/` fails due to one of these 5 fixes → stop, set Status: needs-human — reason: user test <path> conflicts with fix
- TypeScript strict check fails unexpectedly → stop, set Status: needs-human — reason: typecheck error in <file>

## Log
- (append-only, one line per event)
- began phase (commit 1cc9c65)
- st1: logic.ts generateConditionSuggestion now always escapes [ ] for IPv6 (bracketed or not) and detects IPv4 via /^(\d{1,3}\.){3}\d{1,3}$/
- st2: logic.ts openNetworkInspector omits ?tabId when activeTabId is null/empty, encodeURIComponent when present
- st3: logic.ts profilesByNames excludes names where isProfileNameReserved || isProfileNameHidden (removed unused UNDERSCORE const)
- st4: omegaTarget.ts lastUrl writes JSON.stringify(url); read fallback unchanged
- st5: profiles.ts getProfileColor uses color = color ?? current.color; isValidNewProfileName rejects hidden names
- ran ## Verify: typecheck + 117 user tests pass; throwaway check specs (in gitignored omega-web/tmp) deleted

## Evidence
- (append-only: command → observed result)
- st1: throwaway vitest spec (omega-web/tmp/gl0001, gitignored, deleted) → generateConditionSuggestion('[fe80::1]').HostRegexCondition === "^\\[fe80::1\\]$"; 'server1' → HostWildcardCondition '*.server1' (hostname path); '10.0.0.1' → IP path; PASS
- st2: same spec, stubbed chrome → openNetworkInspector('') url 'chrome-extension://x/popup/network/index.html'; '?activeTabId=a b' → '...index.html?tabId=a%20b'; PASS
- st3: profilesByNames(['_hidden','__res','a']) → [{name:'a'}]; PASS
- st4: lastUrl('/theme') → localStorage raw '"/theme"'; lastUrl() → '/theme' with no JSON.parse throw; legacy raw '/legacy' still returned; PASS
- st5: getProfileColor(virtual own '#v' → target '#t') → '#v'; unset → '#t'; isValidNewProfileName('_x') false, ('ok') true; PASS
- verify: cd omega-web && npm run typecheck && npm test → tsc clean, Test Files 8 passed, Tests 117 passed, exit 0
