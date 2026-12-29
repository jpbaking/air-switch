// Loads the built extension in Chromium and sends real requests through a local proxy.
//   npx playwright install chromium && node --test tests/e2e/   (EXTENSION_DIR overrides the build)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { SECRET, readState, startTracker } from './in-page.mjs';
import { openSockets, startTunnel } from './tunnel.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));

let context, worker, base, options, proxy, proxyPort, profileDir;
const proxied = [];
const problems = [];

// An HTTP proxy that answers every request itself, so no test host has to exist.
const startProxy = () => new Promise((resolve) => {
  proxy = http.createServer((req, res) => {
    proxied.push(req.url);
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<title>proxied</title><p id="url">${req.url}</p>`);
  }).listen(0, '127.0.0.1', () => resolve(proxy.address().port));
});

const send = (method, ...args) => options.evaluate(
  ([method, args]) => new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ method, args }, (reply) =>
      reply?.error ? reject(new Error(JSON.stringify(reply.error))) : resolve(reply?.result));
  }), [method, args]);
const proxySettings = () => worker.evaluate(
  () => new Promise((resolve) => chrome.proxy.settings.get({}, (d) => resolve(d.value))));
const watch = (page, name) => {
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
};
const visit = async (url) => {
  const page = await context.newPage();
  try {
    await page.goto(url, { timeout: 8000 });
    return await page.title();
  } catch (e) {
    return e.message.match(/net::\w+/)?.[0] ?? e.message;
  } finally {
    await page.close();
  }
};

before(async () => {
  proxyPort = await startProxy();
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-e2e-'));
  // Branded Chrome ignores --load-extension, so this needs Playwright's Chromium.
  context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  context.setDefaultTimeout(10000);
  worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  worker.on('console', (m) => m.type() === 'error' && problems.push(`worker: ${m.text()}`));
  base = `chrome-extension://${new URL(worker.url()).host}`;
  options = await context.newPage();
  watch(options, 'options');
  await options.goto(`${base}/options.html`);
  await options.waitForSelector('text=Welcome to AirSwitch');
  await options.getByRole('button', { name: /skip guide/i }).click();
});

after(async () => {
  await context?.close();
  proxy?.close();
  if (profileDir) fs.rmSync(profileDir, { recursive: true, force: true });
});

test('the options page saves a proxy server', async () => {
  await options.goto(`${base}/options.html#/profile/proxy`);
  const row = options.locator('tr[data-testid="proxy-row-default"]');
  await row.locator('select').first().selectOption({ label: 'HTTP' });
  await row.locator('input[type="text"]').first().fill('127.0.0.1');
  await row.locator('input[type="number"]').first().fill(String(proxyPort));
  await options.getByRole('button', { name: /apply changes/i }).click();
  await assert.doesNotReject(options.waitForFunction(async (port) => {
    const all = await new Promise((r) => chrome.runtime.sendMessage({ method: 'getAll', args: [] }, r));
    return all.result['+proxy'].fallbackProxy.port === port;
  }, proxyPort, { timeout: 5000 }));
});

test('a new rule can change its condition type', async () => {
  await send('setState', { 'web.switchGuide': 'shown' });
  await options.goto(`${base}/options.html#/profile/auto%20switch`);
  await options.getByLabel('URL to try').fill('http://www.example.com/');
  await options.getByRole('button', { name: /add condition/i }).click();
  const row = options.locator('tr[data-testid^="switch-rule-"]').last();
  for (const label of ['IP / CIDR', 'Host wildcard', 'IP / CIDR', 'URL regex']) {
    await row.locator('select').first().selectOption({ label });
  }
  await row.locator('input[type="text"]').first().fill('^http://new\\.test/', { timeout: 5000 });
  await options.getByRole('button', { name: /discard changes/i }).click();
});

test('a fixed profile sends traffic through the proxy', async () => {
  await send('applyProfile', 'proxy');
  assert.equal((await proxySettings()).mode, 'fixed_servers');
  assert.equal(await visit('http://anything.test/fixed'), 'proxied');
  assert.ok(proxied.includes('http://anything.test/fixed'));
});

test('a switch profile routes by rule', async () => {
  await send('applyProfile', 'auto switch');
  const settings = await proxySettings();
  assert.equal(settings.mode, 'pac_script');
  assert.match(settings.pacScript.data, /FindProxyForURL/);
  assert.equal(await visit('http://www.example.com/by-rule'), 'proxied');
  assert.match(await visit('http://unlisted.test/direct'), /ERR_NAME_NOT_RESOLVED/);
  assert.ok(!proxied.some((url) => url.includes('unlisted.test')));
});

test('the popup lists the profiles and switches between them', async () => {
  const popup = await context.newPage();
  watch(popup, 'popup');
  // The page the toolbar button opens.
  await popup.goto(await worker.evaluate(() => chrome.action.getPopup({})));
  for (const name of [/proxy/i, /auto switch/i, /direct/i]) {
    await popup.getByText(name).first().waitFor({ timeout: 5000 });
  }
  await popup.getByText(/^\W*\[?direct\]?\W*$/i).first().click();
  await assert.doesNotReject(async () => {
    for (let i = 0; i < 25; i += 1) {
      if ((await proxySettings()).mode === 'direct') return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`still ${(await proxySettings()).mode}`);
  });
  if (!popup.isClosed()) await popup.close();
});

test('the popup keeps every profile within reach', async () => {
  const saved = await send('getAll');
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) =>
    [`+p${i}`, { ...saved['+proxy'], name: `p${i}` }]));
  await send('reset', { ...saved, ...many });
  const popup = await context.newPage();
  watch(popup, 'popup');
  await popup.setViewportSize({ width: 300, height: 600 }); // Chromium's limit for popups.
  await popup.goto(await worker.evaluate(() => chrome.action.getPopup({})));
  await popup.getByRole('button', { name: 'Options' }).scrollIntoViewIfNeeded();
  await popup.getByRole('button', { name: 'Options' }).click({ trial: true });
  assert.equal(await popup.evaluate(() => document.documentElement.scrollWidth), 300);
  await popup.close();
  await send('reset', saved);
});

test('the browser knows the shortcuts, and they switch profiles', async () => {
  const commands = await worker.evaluate(() => chrome.commands.getAll());
  assert.deepEqual(commands.map(({ name }) => name).sort(),
    ['_execute_action', 'last-profile', ...Array.from({ length: 9 }, (_, i) => `profile-${i + 1}`)]);
  assert.equal(commands.find(({ name }) => name === 'profile-3').description, 'Switch to profile 3');
  const current = async () => (await send('getState', 'currentProfileName')).currentProfileName;
  const press = async (name, expected) => {
    // Key presses that Playwright sends don't reach the browser's own shortcuts.
    await worker.evaluate((command) => chrome.commands.onCommand.dispatch(command), name);
    for (let i = 0; i < 25 && await current() !== expected; i += 1) await new Promise((r) => setTimeout(r, 40));
    assert.equal(await current(), expected);
  };
  await send('applyProfile', 'direct');
  await press('profile-1', 'proxy');
  await press('profile-2', 'auto switch');
  await press('last-profile', 'proxy');
  await press('last-profile', 'auto switch');
  await press('profile-9', 'auto switch');
});

test('options can be exported and restored', async () => {
  const saved = await send('getAll');
  await send('reset', saved);
  assert.deepEqual(await send('getAll'), saved);
});

test('WebSockets use the proxy the profile shows', async (t) => {
  const [main, https, ws] = await Promise.all(['default', 'https', 'ws'].map(startTunnel));
  t.after(() => [main, https, ws].forEach((tunnel) => tunnel.close()));
  const saved = await send('getAll');
  const page = await context.newPage();
  const route = async (extra) => {
    const profile = {
      ...saved['+proxy'], name: 'sockets', bypassList: [], fallbackProxy: main.proxy, ...extra,
    };
    await send('reset', { ...saved, '+sockets': profile });
    await send('applyProfile', 'sockets');
    // Saving starts another check of the browser's settings, which must recognise the profile.
    await new Promise((r) => setTimeout(r, 300));
    assert.equal((await send('getState', 'currentProfileName')).currentProfileName, 'sockets');
    [main, https, ws].forEach((tunnel) => { tunnel.seen.length = 0; });
    await page.evaluate(openSockets);
    const used = Object.fromEntries([main, https, ws].flatMap(
      ({ name, seen }) => seen.map((host) => [host, name])));
    return { mode: (await proxySettings()).mode, ...used };
  };
  const all = (name) => ({ 'https.test:443': name, 'ws.test:80': name, 'wss.test:443': name });

  assert.deepEqual(await route({}), { mode: 'fixed_servers', ...all('default') });
  assert.deepEqual(await route({ proxyForHttps: main.proxy }), { mode: 'fixed_servers', ...all('default') });
  // Chromium's own rules would send WebSockets to the https:// proxy here.
  assert.deepEqual(await route({ proxyForHttps: https.proxy }),
    { mode: 'pac_script', ...all('default'), 'https.test:443': 'https' });
  assert.deepEqual(await route({ proxyForWs: ws.proxy }),
    { mode: 'pac_script', ...all('ws'), 'https.test:443': 'default' });
  assert.deepEqual(await route({ proxyForHttps: https.proxy, proxyForWs: https.proxy }),
    { mode: 'fixed_servers', ...all('https') });
  // Only fixed rules can send localhost to a proxy.
  const bypassList = [{ conditionType: 'BypassCondition', pattern: '<-loopback>' }];
  assert.equal((await route({ proxyForHttps: https.proxy, bypassList })).mode, 'fixed_servers');

  await page.close();
  await send('reset', saved);
});

const restoreFile = async (name, content) => {
  await options.goto(`${base}/options.html#/io`);
  await options.getByTestId('restore-local-file')
    .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
};
const readLog = async () => {
  await new Promise((r) => setTimeout(r, 500)); // The log is written in the background.
  return (await options.evaluate(`(async () => {${readState}})()`)).log;
};

test('restoring a backup keeps its contents out of the log', async () => {
  const backup = await send('getAll');
  backup['+proxy'].auth = { fallbackProxy: { username: 'me', password: SECRET } };
  await restoreFile('backup.bak', JSON.stringify(backup));
  await options.getByRole('button', { name: 'Replace my settings' }).click();
  await options.getByText('Options imported.').first().waitFor();
  assert.equal((await send('getAll'))['+proxy'].auth.fallbackProxy.password, SECRET);
  const log = await readLog();
  assert.match(log, /Options#reset/);
  assert.ok(!log.includes(SECRET), 'the password is in the log');
});

test('a restore can be cancelled and undone, and a backup can leave out passwords', async () => {
  await options.reload(); // Dismisses the message of the test before.
  const original = await send('getAll');
  const other = structuredClone(original);
  delete other['+auto switch'];
  await restoreFile('other.bak', JSON.stringify(other));
  await options.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  assert.deepEqual(await send('getAll'), original);

  await restoreFile('other.bak', JSON.stringify(other));
  await options.getByRole('button', { name: 'Replace my settings' }).click();
  await options.getByText('Options imported.').first().waitFor();
  assert.equal((await send('getAll'))['+auto switch'], undefined);
  await options.reload(); // The copy has to outlive the page.
  await options.getByRole('button', { name: 'Undo last restore' }).click();
  await options.getByRole('button', { name: 'Replace my settings' }).click();
  await options.getByText('Options imported.').first().waitFor();
  assert.deepEqual(await send('getAll'), original);

  await options.getByText('Include proxy passwords').click();
  const [download] = await Promise.all([
    options.waitForEvent('download'), options.getByRole('button', { name: 'Make backup' }).click()]);
  const backup = fs.readFileSync(await download.path(), 'utf8');
  assert.ok(!backup.includes(SECRET), 'the password is in the backup');
  assert.equal(JSON.parse(backup)['+proxy'].auth.fallbackProxy.username, 'me');
});

test('a file that is not a backup is refused without changing anything', async () => {
  const before = await send('getAll');
  for (const content of [`<!DOCTYPE NETSCAPE-Bookmark-file-1>${SECRET}`, `{"name":"${SECRET}"}`, '']) {
    await restoreFile('bookmarks.html', content);
    await options.getByText('Invalid backup file!').first().waitFor();
    assert.deepEqual(await send('getAll'), before);
    await options.reload(); // Dismisses the message.
  }
  assert.ok(!(await readLog()).includes(SECRET), 'the file is in the log');
});

test('custom CSS cannot make a page load anything from the network', async (t) => {
  const tracker = await startTracker();
  t.after(tracker.close);
  const saved = await send('getAll');
  await send('reset', { ...saved, '-customCss': tracker.css });
  const page = await context.newPage();
  for (const file of ['options.html', 'popup.html', 'popup/temp_rules/index.html', 'popup/network/index.html']) {
    await page.goto(`${base}/${file}`);
    await page.waitForFunction(() => getComputedStyle(document.body).outlineWidth === '7px');
    await page.waitForTimeout(300);
  }
  await page.close();
  await send('reset', saved);
  assert.deepEqual(tracker.seen, []);
});

test('other extensions cannot connect', async () => {
  assert.equal(await worker.evaluate(() => chrome.runtime.onConnectExternal.hasListeners()), false);
  assert.equal(await worker.evaluate(() => chrome.runtime.onMessageExternal.hasListeners()), false);
});

test('no page and no background script reported an error', () => assert.deepEqual(problems, []));
