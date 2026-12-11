// Captures user-guide screenshots of the AirSwitch extension.
// Usage: node capture.mjs <unpacked-extension-dir> <output-dir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [extDir, outDir] = process.argv.slice(2).map((p) => path.resolve(p));
if (!extDir || !outDir) {
  console.error('usage: node capture.mjs <unpacked-extension-dir> <output-dir>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// Branded Google Chrome ignores --load-extension, so use Playwright's Chromium
// (or CHROMIUM_PATH if set).
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-profile-'));
const ctx = await chromium.launchPersistentContext(userDataDir, {
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});

let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const base = `chrome-extension://${id}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name, opts = {}) => {
  await wait(400);
  await page.evaluate(() => document.querySelectorAll('.alert').forEach((el) => el.remove()));
  await page.screenshot({ path: path.join(outDir, `${name}.png`), ...opts });
  console.log('saved', name);
};
const highlight = (page, selector) =>
  page.evaluate((sel) => {
    for (const el of document.querySelectorAll(sel)) {
      el.style.outline = '3px solid #e8590c';
      el.style.outlineOffset = '2px';
      el.style.borderRadius = '4px';
    }
  }, selector);
const clearHighlights = (page) =>
  page.evaluate(() => {
    for (const el of document.querySelectorAll('[style*="outline"]')) el.style.outline = '';
  });

// The extension opens its options page with a welcome dialog on first run.
await wait(2000);
let page = ctx.pages().find((p) => p.url().startsWith(base));
if (!page) {
  page = await ctx.newPage();
  await page.goto(`${base}/options.html`);
}
await page.waitForSelector('text=Welcome to AirSwitch');
await shot(page, '01-welcome');
await page.click('text=Skip guide');
await wait(500);

const go = async (route) => {
  await page.goto(`${base}/options.html#!/${route}`);
  await wait(1200);
  const skip = page.locator('.shepherd-step.shepherd-open').getByText(/skip guide/i);
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
    await wait(400);
  }
};

// Proxy profile: fill in a server.
await go('profile/proxy');
await page.selectOption('select[ng-model="proxyEditors[scheme].scheme"] >> nth=0', { label: 'HTTP' });
await page.fill('input[ng-model="proxyEditors[scheme].host"] >> nth=0', 'proxy.example.com');
await page.fill('input[ng-model="proxyEditors[scheme].port"] >> nth=0', '8080');
await page.locator('body').click({ position: { x: 900, y: 700 } });
await highlight(page, ['select[ng-model="proxyEditors[scheme].scheme"]', 'input[ng-model="proxyEditors[scheme].host"]', 'input[ng-model="proxyEditors[scheme].port"]'].join(', '));
await highlight(page, 'a[ng-click="applyOptions()"]');
await shot(page, '03-proxy-profile');
await clearHighlights(page);

// New profile dialog.
await page.click('a[ng-click="newProfile()"]');
await page.waitForSelector('#profile-new-name');
await page.fill('#profile-new-name', 'office');
await page.evaluate(() => document.activeElement.blur());
await shot(page, '02-new-profile');
await page.keyboard.press('Escape');
await wait(600);

// Auto switch profile: add an IP/CIDR rule routed through the proxy.
await go('profile/auto%20switch');
await page.click('button[ng-click="addRule()"]');
await wait(400);
const rows = page.locator('select[ng-model="rule.condition.conditionType"]');
const last = (await rows.count()) - 1;
const lastRow = rows.nth(last).locator('xpath=ancestor::tr[1]');
await rows.nth(last).selectOption({ label: 'IP / CIDR' });
await lastRow.locator('input[omega-ip2str]').fill('10.0.0.0/8');
await lastRow.locator('button.dropdown-toggle, .omega-profile-select button').first().click();
await wait(300);
await lastRow.locator('.dropdown-menu a', { hasText: /^\s*proxy\s*$/ }).first().click();
await page.locator('body').click({ position: { x: 900, y: 700 } });
await highlight(page, 'table.switch-rules');
await shot(page, '04-auto-switch');
await clearHighlights(page);

// Apply.
await page.click('a[ng-click="applyOptions()"]');
await wait(1000);

// Import / Export.
await go('io');
await highlight(page, 'button[ng-click="exportOptions()"], button[ng-click="triggerFileInput()"]');
await shot(page, '06-import-export');

// Interface settings.
await go('ui');
await shot(page, '07-interface');

// Popup, sized like the toolbar popup.
// Selecting a profile closes the popup window, so reopen it afterwards.
const chooser = await ctx.newPage();
await chooser.goto(`${base}/popup/index.html`);
await wait(1200);
await chooser.locator('a', { hasText: 'auto switch' }).first().click().catch(() => {});
await wait(800);
if (!chooser.isClosed()) await chooser.close();
const popup = await ctx.newPage();
await popup.setViewportSize({ width: 240, height: 200 });
await popup.goto(`${base}/popup/index.html`);
await wait(1200);
const h = await popup.evaluate(() => document.body.scrollHeight);
await popup.setViewportSize({ width: 240, height: Math.min(h + 8, 400) });
await shot(popup, '05-popup');

await ctx.close();
fs.rmSync(userDataDir, { recursive: true, force: true });
