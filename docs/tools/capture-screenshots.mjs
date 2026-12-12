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
      el.style.outline = '3px solid #f97316';
      el.style.outlineOffset = '2px';
      el.style.borderRadius = '4px';
    }
  }, selector);
const clearHighlights = (page) =>
  page.evaluate(() => {
    for (const el of document.querySelectorAll('[style*="outline"]')) el.style.outline = '';
  });

// A base16 palette taken from the docs site's dark ocean-teal & cyan colors
// (docs/style.css), combined with the extension's own theme files exactly as
// Options -> Theme does for its built-in themes.
const SITE_DARK = `:root {
  color-scheme: dark;
  --base00: #0a181f; --base01: #0e2028; --base02: #1b3844; --base03: #5b8291;
  --base04: #8eb3be; --base05: #e6f5f7; --base06: #f2fbfc; --base07: #ffffff;
  --base08: #f87171; --base09: #22d3ee; --base0A: #06b6d4; --base0B: #34d399;
  --base0C: #67e8f9; --base0D: #8eb3be; --base0E: #fbbf24; --base0F: #2dd4bf;
}`;
const readTheme = (rel) => fs.readFileSync(path.join(extDir, rel), 'utf8');
const themeCss = [readTheme('lib/themes/variable.css'), SITE_DARK, readTheme('lib/themes/base.css')].join('\n');

// The extension opens its options page with a welcome dialog on first run.
await wait(2000);
let page = ctx.pages().find((p) => p.url().startsWith(base));
if (!page) {
  page = await ctx.newPage();
  await page.goto(`${base}/options.html`);
}
await page.waitForSelector('text=Welcome to AirSwitch');
// Settings can't be changed behind the first-run dialog, so apply the same
// theme CSS to the page directly for this one shot.
await page.addStyleTag({ content: themeCss });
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

// Apply the theme through Options -> Theme, so the options page and the popup
// both use it.
await go('theme');
await page.fill('textarea[ng-model="options[\\"-customCss\\"]"]', themeCss);
await page.click('a[ng-click="applyOptions()"]');
await wait(1000);
await page.reload();
await wait(1200);

// Proxy profile: fill in a server.
await go('profile/proxy');
await page.selectOption('select[ng-model="proxyEditors[scheme].scheme"] >> nth=0', { label: 'HTTP' });
await page.fill('input[ng-model="proxyEditors[scheme].host"] >> nth=0', 'proxy.example.com');
await page.fill('input[ng-model="proxyEditors[scheme].port"] >> nth=0', '8080');
await page.locator('body').click({ position: { x: 20, y: 20 } });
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

// Auto switch profile: populate realistic rules (host wildcard, URL wildcard,
// IPv4/IPv6 CIDR) so the table showcases AirSwitch's capabilities cleanly.
await go('profile/auto%20switch');
const extraRules = [
  { type: 'IP / CIDR', pattern: '10.0.0.0/8', isIp: true, target: 'proxy' },
  { type: 'IP / CIDR', pattern: '172.16.0.0/12', isIp: true, target: 'proxy' },
  { type: 'IP / CIDR', pattern: '192.168.100.0/24', isIp: true, target: 'proxy' },
  { type: 'IP / CIDR', pattern: 'fc00::/7', isIp: true, target: 'proxy' },
  { type: 'Host wildcard', pattern: '*.homelab.internal', isIp: false, target: 'proxy' },
  { type: 'Host wildcard', pattern: '*.staging.example', isIp: false, target: 'proxy' },
  { type: 'Host wildcard', pattern: 'grafana.lab.local', isIp: false, target: 'proxy' },
  { type: 'Host wildcard', pattern: 'docs.internal.example', isIp: false, target: '[Direct]' },
];
for (const rule of extraRules) {
  await page.click('button[ng-click="addRule()"]');
  await wait(250);
  const rows = page.locator('select[ng-model="rule.condition.conditionType"]');
  const last = (await rows.count()) - 1;
  const lastRow = rows.nth(last).locator('xpath=ancestor::tr[1]');
  await rows.nth(last).selectOption({ label: rule.type });
  await wait(150);
  const input = rule.isIp
    ? lastRow.locator('input[omega-ip2str]')
    : lastRow.locator('input[ng-model="rule.condition.pattern"]');
  await input.fill(rule.pattern);
  await lastRow.locator('button.dropdown-toggle, .omega-profile-select button').first().click();
  await wait(200);
  const esc = rule.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await lastRow.locator('.dropdown-menu a', { hasText: new RegExp(`^\\s*${esc}\\s*$`) }).first().click();
}
await page.locator('body').click({ position: { x: 20, y: 20 } });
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
