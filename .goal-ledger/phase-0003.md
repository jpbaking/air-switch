# phase-0003 — Clean up dead defensive branches and FixedProfileEditor act warning

- Status: done
- Owner: executor
- Depends on: phase-0002
- Goal: Remove the 3 unreachable rethrow branches in `OptionsContext.tsx`, `AboutPage.tsx`, and `IoPage.tsx`, and fix the `act(...)` warning in `omega-web/src/test/agentic/profiles.agentic.spec.tsx`.
- Done when: The 3 dead rethrow branches are simplified cleanly, `profiles.agentic.spec.tsx` produces zero `act(...)` stderr warnings, and `cd omega-web && npm run typecheck && npm test` passes.
- Pattern to follow: `omega-web/src/options/pages/AboutPage.tsx:58-74` and `omega-web/src/options/pages/IoPage.tsx:126-136`

## Context
In `OptionsContext.tsx`, `openModal` only ever rejects with `MODAL_DISMISSED`, and `applyOptionsConfirm` only ever rejects with `MODAL_DISMISSED` or `'form_invalid'`. As a result, the `throw err` arms in `OptionsContext.tsx:114-117` (`swallowDismiss`), `AboutPage.tsx:61-64` (`showResetOptionsModal`), and `IoPage.tsx:129-132` (`exportOptions`) are completely unreachable dead code. Simplify those catch blocks to return cleanly (no dead rethrow). Also fix the one `act(...)` stderr warning in `omega-web/src/test/agentic/profiles.agentic.spec.tsx` (`FixedProfileEditor > keeps the expand button hidden when a per-scheme proxy already exists`).

## Scope
- In: `omega-web/src/options/OptionsContext.tsx`, `omega-web/src/options/pages/AboutPage.tsx`, `omega-web/src/options/pages/IoPage.tsx`, `omega-web/src/test/agentic/profiles.agentic.spec.tsx`
- Out: all other files in `omega-web/src/test/agentic/`, `omega-web/src/test/*.test.*`, `omega-web/src/popup-app/`, `omega-web/src/lib/`, `omega-web/src/components/`, `agentic-test-plan.md`

## Sub-tasks
1. [done] Simplify `swallowDismiss` in `omega-web/src/options/OptionsContext.tsx:114-117` (and `AboutPage.tsx:61-64` and `IoPage.tsx:129-132`) to catch and return without dead unreachable `throw err` branches — done when: `OptionsContext.tsx`, `AboutPage.tsx`, and `IoPage.tsx` no longer contain those 3 unreachable rethrow branches and `tsc --noEmit` passes.
2. [done] Fix the `act(...)` stderr warning in `omega-web/src/test/agentic/profiles.agentic.spec.tsx` (`FixedProfileEditor > keeps the expand button hidden when a per-scheme proxy already exists`, awaiting the async options load cleanly before exiting the test) — done when: `npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx` passes 3 consecutive runs with zero `not wrapped in act` stderr warnings.

## Verify
```sh
cd omega-web && npm run typecheck && npm test && for i in 1 2 3; do npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx || exit 1; done
```

## Escalate when
- Removing a rethrow branch causes a TypeScript error or breaks any user test → stop, set Status: needs-human — reason: regression from removing rethrow in <file>
- The `act(...)` warning in `profiles.agentic.spec.tsx` persists after 3 attempts → stop, set Status: needs-human — reason: persistent act warning in profiles.agentic.spec.tsx

## Log
- (append-only, one line per event)
- sub-task 1: removed swallowDismiss helper in OptionsContext.tsx (6 call sites now `catch { /* dismissed or invalid */ }`); AboutPage showResetOptionsModal and IoPage exportOptions catch blocks now `catch { return; }`; dropped now-unused MODAL_DISMISSED imports in both pages
- sub-task 2: FixedProfileEditor 'keeps the expand button hidden…' test now awaits findByTestId and flushes with `await act(async () => {})` before asserting
- phase verify block passed

## Evidence
- (append-only: command → observed result)
- grep -n "swallowDismiss|throw err" in the 3 files → only OptionsContext.tsx resetOptions rethrow remains (real, not in scope); npm run typecheck → tsc --noEmit clean
- 3× npx vitest run --config vitest.agentic.config.ts src/test/agentic/profiles.agentic.spec.tsx → exit 0, 64/64 passed each run, 0 'not wrapped in act' lines (before fix: 1 warning in that test)
- Verify: cd omega-web && npm run typecheck && npm test && 3× profiles agentic spec → exit 0; tsc clean, 117/117 user tests, 64/64 agentic ×3, no act warnings
