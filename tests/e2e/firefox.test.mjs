// Updates the extension in Firefox and checks that the user's settings survive.
//   FIREFOX_BIN points to another Firefox than the installed one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SECRET, readState, send, setUp, startTracker } from './in-page.mjs';
import { firefoxPath, launchFirefox } from './marionette.mjs';
import { install } from './old-version.mjs';
import { openSockets, startTunnel } from './tunnel.mjs';

const ID = 'air-switch@jpbaking.github.io';
// Without Firefox the test is skipped on a developer's machine, but never in CI.
const skip = !firefoxPath && !process.env.CI && 'Firefox is not installed';

async function start(t) {
  assert.ok(firefoxPath, 'Firefox is not installed');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-firefox-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const { command, run, close } = await launchFirefox(path.join(root, 'profile'));
  t.after(close);
  const dir = path.join(root, 'extension');
  const load = (allowPrivateBrowsing = true) =>
    command('Addon:Install', { path: dir, temporary: true, allowPrivateBrowsing });

  const inOptions = (body) => inPage('options.html', body);
  // `shown` is the page that ends up in the tab, if `file` sends the user elsewhere.
  const inPage = async (file, body, shown = file) => {
    await run('chrome', `
      const url = WebExtensionPolicy.getByID('${ID}').getURL('${shown}');
      const tab = gBrowser.addTab(WebExtensionPolicy.getByID('${ID}').getURL('${file}'), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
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
    // The options page may have opened by itself, as it does after installing.
    for (const handle of handles.reverse()) {
      await command('WebDriver:SwitchToWindow', { handle });
      const { value } = await command('WebDriver:GetCurrentURL');
      if (new URL(value).pathname === `/${shown}`) break;
    }
    return run('content', body);
  };
  return { command, run, dir, load, inOptions, inPage };
}

test('an update in Firefox keeps the settings and clears old logs', { skip, timeout: 90000 }, async (t) => {
  const { command, dir, load, inOptions } = await start(t);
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

test('Firefox sends WebSockets to their own proxy', { skip, timeout: 90000 }, async (t) => {
  const [main, ws] = await Promise.all(['default', 'ws'].map(startTunnel));
  t.after(() => [main, ws].forEach((tunnel) => tunnel.close()));
  const { command, run, dir, load, inOptions } = await start(t);
  install(dir, { manifest: 'manifest-firefox.json' });
  await load();
  await inOptions(`${send}
    const all = await send('getAll');
    all['+sockets'] = { ...all['+proxy'], name: 'sockets', bypassList: [],
      fallbackProxy: ${JSON.stringify(main.proxy)}, proxyForWs: ${JSON.stringify(ws.proxy)} };
    await send('reset', all);
    await send('applyProfile', 'sockets');`);
  // Not from the options page: Firefox turns ws:// into wss:// on extension pages.
  await command('WebDriver:Navigate', { url: 'about:blank' });
  await run('content', `await (${openSockets})();`);
  assert.deepEqual([...new Set(ws.seen)].sort(), ['ws.test:80', 'wss.test:443']);
  assert.ok(main.seen.includes('https.test:443'));
  assert.ok(!main.seen.some((host) => host.startsWith('ws')), String(main.seen));
});

test('custom CSS cannot make a page load anything in Firefox', { skip, timeout: 90000 }, async (t) => {
  const tracker = await startTracker();
  t.after(tracker.close);
  const { dir, load, inOptions } = await start(t);
  install(dir, { manifest: 'manifest-firefox.json' });
  await load();
  await inOptions(`${send}
    const all = await send('getAll');
    await send('reset', { ...all, '-customCss': ${JSON.stringify(tracker.css)} });`);
  const outline = await inOptions(`
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return getComputedStyle(document.body).outlineWidth;`);
  assert.equal(outline, '7px');
  assert.deepEqual(tracker.seen, []);
});

for (const allowed of [true, false]) {
  const shows = allowed ? 'the profiles' : 'what to allow';
  const wanted = allowed ? /auto switch/i : /private browsing/i;
  test(`the popup in Firefox shows ${shows}`, { skip, timeout: 30000 }, async (t) => {
    const { dir, load, inPage } = await start(t);
    install(dir, { manifest: 'manifest-firefox.json' });
    await load(allowed);
    // Right after installing, the popup may have to wait for the background script and ask again.
    const seen = await inPage('popup.html', `
      for (let i = 0; i < 150 && !/${wanted.source}/i.test(document.body.innerText); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return { popup: await browser.action.getPopup({}), text: document.body.innerText };`,
    allowed ? 'popup.html' : 'popup/grant_permissions.html');
    assert.match(seen.popup, /\/popup\.html$/);
    assert.match(seen.text, wanted);
  });
}
