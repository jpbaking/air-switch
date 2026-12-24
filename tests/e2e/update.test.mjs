// Updates the extension in Chromium and checks that the user's settings survive.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { SECRET, readState, setUp } from './in-page.mjs';
import { install } from './old-version.mjs';

test('an update keeps the settings and clears old logs', { timeout: 60000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-update-'));
  const dir = path.join(root, 'extension');
  const context = await chromium.launchPersistentContext(path.join(root, 'profile'), {
    channel: 'chromium',
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  t.after(async () => {
    await context.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  // Loading over an installed extension is a real update; --load-extension would be an install.
  const cdp = await context.browser().newBrowserCDPSession();
  const load = async () => {
    const worker = context.waitForEvent('serviceworker');
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: dir });
    await worker;
    return id;
  };
  const inOptions = async (id, body) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/options.html`);
    const result = await page.evaluate(`(async () => {${body}})()`);
    await page.close();
    return result;
  };

  install(dir, { manifest: 'manifest.json', version: '2.0.1' });
  await inOptions(await load(), setUp);
  const version = install(dir, { manifest: 'manifest.json' });
  const id = await load();
  // The update event is handled just after the start, so the old bug needs a moment to show.
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const { log, ...state } = await inOptions(id, readState);
  assert.deepEqual(state, { version, host: 'my.proxy.test', ownProfile: true, current: 'work' });
  assert.ok(!log.includes(SECRET), 'the old log is still there');
});
