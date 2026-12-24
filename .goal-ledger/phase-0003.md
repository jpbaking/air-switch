# phase-0003 — Update the options and popup UI toolchain

- Status: ongoing
- Owner: executor
- Depends on: phase-0002
- Goal: omega-web builds and tests with current stable packages.
- Done when: the Verify block exits 0
- Pattern to follow: none

## Context
omega-web is a React 19 app built with Vite. Its agentic tests lock behaviour at 90 percent coverage or more: tests may not be weakened to pass.
Take the latest stable major of each package unless a peer dependency forbids it; in that case take the newest allowed one and say so in Evidence.
Browsers: the Chromium manifest says minimum_chrome_version 88 and the Firefox manifest has its own minimum. The build must not emit syntax those cannot run.

## Scope
- In: omega-web/package.json, package-lock.json, omega-web/vite.config.ts, omega-web/vitest.config.ts, omega-web/vitest.agentic.config.ts, omega-web/tsconfig.json, omega-web/src/ (only call or type changes an update forces)
- Out: test expectations, omega-pac/, omega-target/, omega-target-chromium-extension/, omega-web/vendor/

## Sub-tasks
1. [ongoing] Update vite, @vitejs/plugin-react, vitest, @vitest/coverage-v8, jsdom, typescript, @testing-library/*, @types/*, react, react-dom, lucide-react, jsondiffpatch, and file-saver — done when: `npm outdated --workspace omega-web` lists only packages Evidence explains
2. [todo] Set Vite's build.target explicitly from the two manifests' minimum browser versions — done when: vite.config.ts names them and the build passes
3. [todo] Run the agentic coverage gate as .github/workflows/ci.yml does — done when: lines, branches, and functions are each at least 90 percent

## Verify
```sh
npm ci && npm run build && npm run typecheck --workspace omega-web && npm test && npm run test:bundle && npm run test:e2e && git diff --exit-code HEAD -- tests/
```

## Escalate when
- a UI test needs its expected value changed → stop, set Status: needs-human — reason: the test, old and new value
- an icon used from lucide-react no longer exists → stop, set Status: needs-human — reason: the icon and the closest replacement

## Log
- (append-only, one line per event)

## Evidence
- (append-only: command → observed result)
