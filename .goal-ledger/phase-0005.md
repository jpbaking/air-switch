# phase-0005 — Update the workflows and docs for Node.js 26 LTS

- Status: ongoing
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
1. [ongoing] Rewrite ci.yml: actions/checkout@v7, actions/setup-node@v7 with Node.js 26 and the npm cache, `npm ci`, lint, typecheck, build, unit tests, the 90 percent agentic coverage gate, bundle tests, `npx playwright install --with-deps chromium`, browser tests — done when: actionlint passes
2. [todo] Rewrite release.yml the same way, ending with `npm run release` and softprops/action-gh-release@v3 with the same file list and options as today — done when: actionlint passes and the uploaded file names are unchanged
3. [todo] Update the README's build section to the new commands and Node.js 26, and point docs/tools at the root playwright dependency — done when: following the README from a fresh clone works

## Verify
```sh
docker run --rm -v "$PWD:/repo" --workdir /repo rhysd/actionlint:latest .github/workflows/ci.yml .github/workflows/release.yml && ! git grep -niE 'grunt|bower|omega-build|Node\.js 2[0-5]' -- README.md .github docs/tools && T=$(mktemp -d) && git clone -q . "$T/c" && cd "$T/c" && npm ci && npm run build && npm run release && ls dist/chromium-release.zip dist/firefox-release.zip
```

## Escalate when
- a published file name, its contents, or the release trigger would change → stop, set Status: needs-human — reason: what changes
- actionlint reports an error that already exists on the baseline commit → stop, set Status: needs-human — reason: the exact message

## Log
- (append-only, one line per event)

## Evidence
- (append-only: command → observed result)
