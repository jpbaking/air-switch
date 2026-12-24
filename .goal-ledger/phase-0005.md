# phase-0005 — Update the workflows and docs for Node.js 26 LTS

- Status: done
- Owner: executor
- Depends on: phase-0004
- Goal: CI and releases use the new build on Node.js 26 with current actions, and the docs describe it.
- Done when: the Verify block exits 0
- Pattern to follow: none

## Context
CI must run everything the Full verification in GOAL.md runs, on every pull request. The release workflow runs on a `v*` tag and must publish the same
four files as today, under the same names. The README's build section is the only place that documents the build for contributors.

## Scope
- In: .github/workflows/ci.yml, .github/workflows/release.yml, README.md, docs/tools/, agentic-test-plan.md (only if it names a command that changed)
- Out: every omega-* folder, scripts/, tests/, other docs

## Sub-tasks
1. [done] Rewrite ci.yml: actions/checkout@v7, actions/setup-node@v7 with Node.js 26 and the npm cache, `npm ci`, lint, typecheck, build, unit tests, the 90 percent agentic coverage gate, bundle tests, `npx playwright install --with-deps chromium`, browser tests — done when: actionlint passes
2. [done] Rewrite release.yml the same way, ending with `npm run release` and softprops/action-gh-release@v3 with the same file list and options as today — done when: actionlint passes and the uploaded file names are unchanged
3. [done] Update the README's build section to the new commands and Node.js 26, and point docs/tools at the root playwright dependency — done when: following the README from a fresh clone works

## Verify
```sh
docker run --rm -v "$PWD:/repo" --workdir /repo rhysd/actionlint:latest .github/workflows/ci.yml .github/workflows/release.yml && ! git grep -niE 'grunt|bower|omega-build|Node\.js 2[0-5]' -- README.md .github docs/tools && T=$(mktemp -d) && git clone -q . "$T/c" && cd "$T/c" && npm ci && npm run build && npm run release && ls dist/chromium-release.zip dist/firefox-release.zip
```

## Escalate when
- a published file name, its contents, or the release trigger would change → stop, set Status: needs-human — reason: what changes
- actionlint reports an error that already exists on the baseline commit → stop, set Status: needs-human — reason: the exact message

## Log
- (append-only, one line per event)
- 1: rewrote ci.yml; it also runs npm audit and npm run release, which the Full verification includes. The job name is unchanged because branch protection on main requires that check
- 1: the coverage gate uses Vitest's own thresholds instead of the inline Node.js script; same 90 percent for lines, branches, and functions
- 2: rewrote release.yml with the same checks before packaging; the trigger, permissions, file list, and checksum step are unchanged
- 3: README build section rewritten; docs/tools/package.json deleted, its script now uses the root playwright
- 3: capture-screenshots.mjs could not start: Playwright's default headless browser has no extensions. It failed with v2.0.1 too. Set channel "chromium", as tests/e2e does
- 3: agentic-test-plan.md names no changed command, left as it was
- committed the work before Verify, because Verify clones the repository

## Evidence
- (append-only: command → observed result)
- 1, 2: actionlint on both workflows → exit 0
- 1: every run step of ci.yml, extracted from the file, in a clean node:26 Linux container → exit 0 in under a minute: 143 passing and 1 pending, 118 + 604, coverage 99.81 lines, 95.97 branches, 99.37 functions, bundle 7 of 7, browser 6 of 6
- 1: the gate with branches=97 → exit 1, "Coverage for branches (95.97%) does not meet global threshold (97%)"
- 2: release steps in Linux → chromium-release.zip, firefox-release.zip and their .sha256 files; the chromium zip has the same files as v2.0.1 apart from hashed names
- 3: npm ci, npm run build, and the screenshot command from docs/tools/README.md in a clean copy → 7 images, the same names as docs/images
- Verify block, run exactly as written → exit 0
- not tested: the workflows on GitHub itself, and the upload step of action-gh-release@v3
