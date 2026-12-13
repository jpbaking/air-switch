# phase-0002 — Fix UI and modal consistency issues

- Status: done
- Owner: executor
- Depends on: phase-0001
- Goal: Fix the UI and modal consistency findings across `ProfileIcon.tsx`, `modals/shared.tsx`, `NewProfileModal.tsx`, `CloneProfileModal.tsx`, `RenameProfileModal.tsx`, and `OptionsContext.tsx` (and update the one user test in `modals.test.tsx:62-63` that asserted `_hidden` was allowed).
- Done when: All 5 UI/modal fixes are implemented, `cd omega-web && npm run typecheck && npm test` passes cleanly, and no agent test files were modified yet.
- Pattern to follow: `omega-web/src/options/modals/NewProfileModal.tsx:1-60` and `omega-web/src/options/OptionsContext.tsx:179-195`

## Context
User decisions locked in:
- Hidden `_`-prefixed names are disallowed everywhere: `validateProfileName` returns `'reserved'` when `isProfileNameHidden(value)` is true, so the dead `!error && value && isProfileNameHidden(value)` hint in `ProfileNameField` (and unused `Info`/`isProfileNameHidden` imports) should be removed, and `omega-web/src/test/options/modals.test.tsx:62-63` should be updated to assert `options_profileNameReserved` and disabled Create button for `_hidden`.
- `RenameProfileModal`: disable the submit button (and guard `onSubmit`) when `newName.trim() === fromName` (or `newName === fromName`) so submitting an unchanged name is prevented instead of running a silent no-op.
- Validation error display: keep `NewProfileModal`'s `touched` gate consistent, or show errors immediately once non-empty / touched — specifically, in `NewProfileModal`, `CloneProfileModal`, and `RenameProfileModal`, ensure `CloneProfileModal` and `RenameProfileModal` behave consistently (they start with a prefilled name, so immediate validation on conflict/empty/reserved makes sense; in `NewProfileModal`, empty starts untouched so it doesn't flash red on open, which is good UX — only ensure all three trim/validate consistently and `RenameProfileModal` disables submit when unchanged).
- `OptionsContext.tsx:191`: pass `hideAlert(true)` in the `setTimeout` callback (`setTimeout(() => hideAlert(true), alertTimeout)`) so short `alertTimeout` (< 1000ms) still auto-hides while keeping the 1s click-debounce guard on `document.addEventListener('click', () => hideAlert())`.
Do NOT modify `omega-web/src/test/agentic/**` in this phase (reconciled in `phase-0004`).

## Scope
- In: `omega-web/src/components/ui/ProfileIcon.tsx`, `omega-web/src/options/modals/shared.tsx`, `omega-web/src/options/modals/RenameProfileModal.tsx`, `omega-web/src/options/OptionsContext.tsx`, `omega-web/src/test/options/modals.test.tsx`
- Out: `omega-web/src/test/agentic/**`, `omega-web/src/popup-app/**`, `omega-web/src/lib/**`, `omega-web/src/options/pages/**`, `omega-web/src/options/profiles/**`, `agentic-test-plan.md`

## Sub-tasks
1. [done] Fix `ProfileIcon` in `omega-web/src/components/ui/ProfileIcon.tsx:62`: replace template string with `['as-profile-icon', isVirtual ? 'is-virtual' : '', className].filter(Boolean).join(' ')` so there is never a double space — done when: non-virtual `ProfileIcon` with `className="me"` renders `class="as-profile-icon me"`.
2. [done] Update `omega-web/src/options/modals/shared.tsx:1-73`: in `validateProfileName`, return `'reserved'` when `isProfileNameReserved(value) || isProfileNameHidden(value)`; remove the now-unreachable hidden-name hint block (`lines 65-69`) and unused `Info` import — done when: `_hidden` returns `'reserved'` and `tsc --noEmit` has no unused import issues.
3. [done] Update `omega-web/src/options/modals/RenameProfileModal.tsx:19-40`: disable the primary submit button when `!!error || newName === fromName` and guard `onSubmit` with `if (!error && newName !== fromName) onClose(newName);` — done when: unchanged name disables submit and cannot call `onClose`.
4. [done] Fix toast auto-hide in `omega-web/src/options/OptionsContext.tsx:191`: change `setTimeout(() => hideAlert(), alertTimeout)` to `setTimeout(() => hideAlert(true), alertTimeout)` so short `alertTimeout` values auto-hide while keeping click-debounce protection intact — done when: `OptionsContext.tsx:191` calls `hideAlert(true)`.
5. [done] Update `omega-web/src/test/options/modals.test.tsx:62-63` to assert that `_hidden` shows `options_profileNameReserved` and keeps the Create button disabled (matching the user decision to disallow `_`-prefixed names) — done when: `cd omega-web && npm run typecheck && npm test` passes all 117 user tests.

## Verify
```sh
cd omega-web && npm run typecheck && npm test
```

## Escalate when
- Any other user test in `omega-web/src/test/` fails unexpectedly → stop, set Status: needs-human — reason: unexpected user test failure in <file>
- `RenameProfileModal` change breaks an existing user test expecting unchanged rename submit → stop, set Status: needs-human — reason: user test expects unchanged rename

## Log
- (append-only, one line per event)
- 1: ProfileIcon className now built with filter(Boolean).join(' ') (ProfileIcon.tsx:62)
- 2: validateProfileName returns 'reserved' for hidden names; removed dead hidden hint and Info import (shared.tsx:1-26)
- 3: RenameProfileModal submit disabled and onSubmit guarded when newName === fromName (RenameProfileModal.tsx:29,39)
- 4: toast timer now calls hideAlert(true) (OptionsContext.tsx:191)
- 5: modals.test.tsx asserts _hidden shows options_profileNameReserved and Create stays disabled
- verify passed: typecheck clean, 117/117 user tests; no agentic test files touched

## Evidence
- (append-only: command → observed result)
- 1: node -e eval of new className expression → "as-profile-icon me" (non-virtual, className=me), "as-profile-icon is-virtual" (virtual, no className)
- 2: grep -n "Hidden\|Info" src/options/modals/shared.tsx → only import line 3 and line 26 `if (isProfileNameReserved(value) || isProfileNameHidden(value)) return 'reserved';`; tsc --noEmit clean
- 3: git diff RenameProfileModal.tsx → `disabled={!!error || newName === fromName}` and `if (!error && newName !== fromName) onClose(newName);`
- 4: grep -n "hideAlert(true)" src/options/OptionsContext.tsx → 191: toastTimer.current = setTimeout(() => hideAlert(true), alertTimeout);
- 5/Verify: cd omega-web && npm run typecheck && npm test → tsc --noEmit clean; Test Files 8 passed (8), Tests 117 passed (117)
- git status --short → only the 5 in-scope files modified; nothing under src/test/agentic/**
