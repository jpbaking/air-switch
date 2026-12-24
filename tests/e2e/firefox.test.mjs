// Updates the extension in Firefox and checks that the user's settings survive.
//   FIREFOX_BIN points to another Firefox than the installed one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SECRET, readState, setUp } from './in-page.mjs';
import { firefoxPath, launchFirefox } from './marionette.mjs';
import { install } from './old-version.mjs';

const ID = 'air-switch@jpbaking.github.io';
// Without Firefox the test is skipped on a developer's machine, but never in CI.
const skip = !firefoxPath && !process.env.CI && 'Firefox is not installed';

test('an update in Firefox keeps the settings and clears old logs', { skip, timeout: 90000 }, async (t) => {
  assert.ok(firefoxPath, 'Firefox is not installed');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-firefox-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const { command, run, close } = await launchFirefox(path.join(root, 'profile'));
  t.after(close);
  const dir = path.join(root, 'extension');
  const load = () => command('Addon:Install', { path: dir, temporary: true, allowPrivateBrowsing: true });

  const inOptions = async (body) => {
    await run('chrome', `
      const url = WebExtensionPolicy.getByID('${ID}').getURL('options.html');
      const tab = gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
      gBrowser.selectedTab = tab;
      const { promise, resolve } = Promise.withResolvers();
      const timer = setInterval(() => {
        const { linkedBrowser } = tab;
        if (linkedBrowser.currentURI.spec.startsWith(url) && !linkedBrowser.webProgress.isLoadingDocument) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
      await promise;`);
    await command('Marionette:SetContext', { value: 'content' });
    const handles = await command('WebDriver:GetWindowHandles');
    await command('WebDriver:SwitchToWindow', { handle: handles.at(-1) });
    return run('content', body);
  };

  install(dir, { manifest: 'manifest-firefox.json', version: '2.0.1' });
  await load();
  await inOptions(setUp);
  const version = install(dir, { manifest: 'manifest-firefox.json' });
  await load();
  // The update closed the options tab the session was in.
  await command('Marionette:SetContext', { value: 'content' });
  const [first] = await command('WebDriver:GetWindowHandles');
  await command('WebDriver:SwitchToWindow', { handle: first });
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const { log, ...state } = await inOptions(readState);
  assert.deepEqual(state, { version, host: 'my.proxy.test', ownProfile: true, current: 'work' });
  assert.ok(!log.includes(SECRET), 'the old log is still there');
});
