// What the background does when the profile it should start with can't be applied.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));
const { OmegaTarget } = load(extensionDir, ['omega_pac.min.js', 'omega_target.min.js']);

// Starts with a profile that fails with `error`; returns the profiles tried and the errors logged.
async function start(error) {
  const tried = [];
  const logged = [];
  const options = Object.create(OmegaTarget.Options.prototype);
  Object.assign(options, {
    _options: { '-startupProfileName': 'broken' },
    _state: { get: async () => ({}) },
    log: { error: (e) => logged.push(e) },
    loadOptions: () => OmegaTarget.Promise.resolve(),
    applyProfile: (name) => {
      tried.push(name);
      return name === 'broken' ? OmegaTarget.Promise.reject(error) : OmegaTarget.Promise.resolve();
    },
  });
  await options.init();
  return { tried, logged };
}

test('an unexpected startup error is logged', async () => {
  const error = new Error('proxy settings are controlled by another extension');
  assert.deepEqual(await start(error), { tried: ['broken', 'system'], logged: [error] });
});

test('a startup profile that no longer exists is not an error', async () => {
  const error = new OmegaTarget.Options.ProfileNotExistError('broken');
  assert.deepEqual(await start(error), { tried: ['broken', 'system'], logged: [] });
});
