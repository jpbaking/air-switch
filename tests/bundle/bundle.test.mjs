// Locks what the built bundles do. Run after a build:
//   node --test tests/bundle/          (EXTENSION_DIR overrides the build folder)
//   UPDATE_GOLDEN=1 node --test tests/bundle/   records a deliberate change
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { describeBundles } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));
const goldenFile = path.join(here, 'golden.json');

const actual = JSON.parse(JSON.stringify(describeBundles(extensionDir)));
if (process.env.UPDATE_GOLDEN) fs.writeFileSync(goldenFile, `${JSON.stringify(actual, null, 1)}\n`);
const golden = JSON.parse(fs.readFileSync(goldenFile, 'utf8'));

for (const section of Object.keys(golden)) {
  test(`bundles: ${section}`, () => assert.deepEqual(actual[section], golden[section]));
}
