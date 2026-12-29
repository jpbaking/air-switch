// The profiles that keyboard shortcuts switch to.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));
const sandbox = load(extensionDir,
  ['omega_pac.min.js', 'omega_target.min.js', 'omega_target_chromium_extension.min.js']);
const listener = { addListener() {} };
sandbox.chrome = {
  runtime: { onConnect: listener }, action: { onClicked: listener }, i18n: { getMessage: () => '' },
};

function start() {
  const state = {};
  const options = new sandbox.OmegaTargetChromium.Options(
    { set: async () => {}, remove: async () => {} },
    {
      get: (defaults) => sandbox.OmegaTargetChromium.Promise.resolve({ ...defaults, ...state }),
      set: async (items) => Object.assign(state, items),
    },
    { log() {}, method() {}, error() {} }, null, { applyProfile: async () => {} });
  const profile = (name, profileType) => [`+${name}`, { name, profileType, rules: [], defaultProfileName: 'direct', matchProfileName: 'direct' }];
  options._options = Object.fromEntries([
    profile('auto', 'SwitchProfile'), profile('work', 'FixedProfile'), profile('home', 'FixedProfile'),
    profile('__hidden', 'RuleListProfile'), ['-quickSwitchProfiles', []],
  ]);
  return options;
}

test('a number stands for a profile of the popup', async () => {
  const options = start();
  const names = [];
  for (const n of [1, 2, 3, 4]) names.push(await options.profileForCommand(`profile-${n}`));
  assert.deepEqual(names, ['home', 'work', 'auto', null]);
  assert.equal(await options.profileForCommand('something-else'), null);
});

test('the last profile goes back and forth', async () => {
  const options = start();
  const last = () => options.profileForCommand('last-profile');
  assert.equal(await last(), null);
  await options.applyProfile('work');
  await options.applyProfile('auto');
  await options.applyProfile('auto'); // Applied again, as after its rules changed.
  assert.equal(await last(), 'work');
  await options.applyProfile('work');
  assert.equal(await last(), 'auto');
  await options.renameProfile('auto', 'routes');
  assert.equal(await last(), 'routes');
  delete options._options['+routes'];
  assert.equal(await last(), null);
});
