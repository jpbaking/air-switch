// Captures user-guide screenshots of the AirSwitch extension (React UI).
// Usage: node capture-screenshots.mjs <unpacked-extension-dir> <output-dir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [extDir, outDir] = process.argv.slice(2).map((p) => path.resolve(p));
if (!extDir || !outDir) {
  console.error('usage: node capture-screenshots.mjs <unpacked-extension-dir> <output-dir>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

// Branded Google Chrome ignores --load-extension, and Playwright's default headless
// browser has no extensions, so use its full Chromium (or CHROMIUM_PATH if set).
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'airswitch-profile-'));
const ctx = await chromium.launchPersistentContext(userDataDir, {
  channel: process.env.CHROMIUM_PATH ? undefined : 'chromium',
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});

ctx.setDefaultTimeout(10000);

let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const base = `chrome-extension://${id}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name, opts = {}) => {
  await wait(350);
  await page.evaluate(() =>
    document.querySelectorAll('.as-toast, .alert').forEach((el) => el.remove())
  );
  await page.screenshot({ path: path.join(outDir, `${name}.png`), ...opts });
  console.log('saved', name);
};
const highlight = (page, selector) =>
  page.evaluate((sel) => {
    for (const el of document.querySelectorAll(sel)) {
      el.style.outline = '3px solid #f97316';
      el.style.outlineOffset = '2px';
      el.style.borderRadius = '6px';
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
const themeCss = [
  readTheme('lib/themes/variable.css'),
  SITE_DARK,
  readTheme('lib/themes/base.css'),
].join('\n');

// The extension opens its options page with a welcome dialog on first run.
await wait(1500);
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
await page.getByRole('button', { name: /skip guide/i }).click();
await wait(400);

const dismissTourIfOpen = async () => {
  const tour = page.locator('.as-tour-layer');
  if (await tour.isVisible().catch(() => false)) {
    const skip = tour.getByRole('button', { name: /skip|close/i }).first();
    if (await skip.isVisible().catch(() => false)) {
      await skip.click();
      await wait(300);
    }
  }
};

const go = async (route) => {
  await page.goto(`${base}/options.html#/${route}`);
  await wait(800);
  await dismissTourIfOpen();
};

const applyChanges = async () => {
  await page.getByRole('button', { name: /apply changes/i }).click();
  await wait(800);
};

// Apply the theme through Options -> Theme (Custom mode), so both the options
// page and the popup use it.
await go('theme');
await page.getByRole('button', { name: /^Custom$/i }).click();
await page.locator('textarea[aria-label="Custom CSS"]').fill(themeCss);
await applyChanges();
await page.reload();
await wait(800);

// Proxy profile: fill in a server.
await go('profile/proxy');
const defaultRow = page.locator('tr[data-testid="proxy-row-default"]');
await defaultRow.locator('select').first().selectOption({ label: 'HTTP' });
await defaultRow.locator('input[type="text"]').first().fill('proxy.example.com');
await defaultRow.locator('input[type="number"]').first().fill('8080');
await page.evaluate(() => document.activeElement?.blur());
await highlight(
  page,
  'tr[data-testid="proxy-row-default"] select, tr[data-testid="proxy-row-default"] input'
);
await page
  .getByRole('button', { name: /apply changes/i })
  .evaluate((el) => {
    el.style.outline = '3px solid #f97316';
    el.style.outlineOffset = '2px';
    el.style.borderRadius = '6px';
  });
await shot(page, '03-proxy-profile');
await clearHighlights(page);

// A proxy of its own for WebSockets. Put back afterwards, so the other shots stay simple.
await page.getByRole('button', { name: /show advanced/i }).click();
const wsRow = page.locator('tr[data-testid="proxy-row-ws"]');
await wsRow.locator('select').first().selectOption({ label: 'SOCKS5' });
await wsRow.locator('input[type="text"]').first().fill('sockets.example.com');
await wsRow.locator('input[type="number"]').first().fill('1080');
await page.evaluate(() => document.activeElement?.blur());
await highlight(
  page,
  'tr[data-testid="proxy-row-ws"] select, tr[data-testid="proxy-row-ws"] input'
);
await page.mouse.move(0, 0); // Don't leave a table row in its hover state.
await shot(page, '08-websocket-proxy');
await clearHighlights(page);
await wsRow.locator('select').first().selectOption({ label: '(use default)' });

// New profile dialog.
await page.locator('button[data-tour="nav-new-profile"]').click();
const dialog = page.getByRole('dialog');
await dialog.waitFor({ state: 'visible' });
await dialog.locator('input[type="text"]').fill('office');
await page.evaluate(() => document.activeElement?.blur());
await shot(page, '02-new-profile');
await page.keyboard.press('Escape');
await wait(400);

// Auto switch profile: populate realistic rules (IPv4/IPv6 CIDR + Host wildcard)
// so the table showcases AirSwitch's capabilities cleanly.
await go('profile/auto%20switch');
const extraRules = [
  { type: 'IP / CIDR', pattern: '10.0.0.0/8', target: 'proxy' },
  { type: 'IP / CIDR', pattern: '192.168.100.0/24', target: 'proxy' },
  { type: 'IP / CIDR', pattern: 'fc00::/7', target: 'proxy' },
  { type: 'Host wildcard', pattern: '*.homelab.internal', target: 'proxy' },
  { type: 'Host wildcard', pattern: 'docs.internal.example', target: '[Direct]' },
];
for (const rule of extraRules) {
  await page.getByRole('button', { name: /add condition/i }).click();
  await wait(150);
  const rows = page.locator('tr[data-testid^="switch-rule-"]').filter({ has: page.locator('select') });
  const lastRow = rows.last();
  await lastRow.locator('select').first().selectOption({ label: rule.type });
  await wait(100);
  await lastRow.locator('input[type="text"]').first().fill(rule.pattern);
  await lastRow.locator('button[aria-haspopup="listbox"]').click();
  await wait(150);
  const esc = rule.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page
    .locator('[role="listbox"] button, [role="option"] button')
    .filter({ hasText: new RegExp(`^\\s*${esc}\\s*$`) })
    .first()
    .click();
}
await page.evaluate(() => document.activeElement?.blur());
await highlight(page, 'table[data-testid="switch-rules"]');
await page.mouse.move(0, 0);
await page.evaluate(() => {
  // Below the rule tester, so that every rule and the Default row are in the picture.
  const rules = document.querySelector('table[data-testid="switch-rules"]').closest('.as-card');
  window.scrollBy(0, rules.getBoundingClientRect().top - 24);
});
await shot(page, '04-auto-switch');
await clearHighlights(page);

// Apply all changes so the popup and other pages reflect the saved profiles.
await applyChanges();

// Try a URL: the row that matches is marked.
await page.getByLabel('URL to try').fill('https://wiki.example.com/start');
await page.evaluate(() => document.activeElement?.blur());
await page.evaluate(() => window.scrollTo(0, 0));
await shot(page, '09-try-a-url');

// Import / Export.
await go('io');
for (const label of [/make backup/i, /restore from file/i]) {
  await page
    .getByRole('button', { name: label })
    .first()
    .evaluate((el) => {
      el.style.outline = '3px solid #f97316';
      el.style.outlineOffset = '2px';
      el.style.borderRadius = '6px';
    });
}
await shot(page, '06-import-export');
await clearHighlights(page);

// What a backup holds, before it replaces the settings.
const backup = await page.evaluate(
  () => new Promise((done) => chrome.runtime.sendMessage({ method: 'getAll', args: [] }, done))
);
await page.getByTestId('restore-local-file').setInputFiles({
  name: 'AirSwitchOptions.bak',
  mimeType: 'text/plain',
  buffer: Buffer.from(JSON.stringify(backup.result)),
});
await dialog.waitFor({ state: 'visible' });
await page.mouse.move(0, 0);
await shot(page, '10-restore');
await page.keyboard.press('Escape');

// Interface settings.
await go('ui');
await shot(page, '07-interface');

// Popup (React popup.html), sized like the toolbar popup.
// Selecting a profile closes the popup window, so reopen it afterwards.
const chooser = await ctx.newPage();
await chooser.goto(`${base}/popup.html`);
await wait(800);
await chooser.getByRole('button', { name: /auto switch/i }).first().click().catch(() => {});
await wait(500);
if (!chooser.isClosed()) await chooser.close();

const popup = await ctx.newPage();
await popup.setViewportSize({ width: 280, height: 260 });
await popup.goto(`${base}/popup.html`);
await wait(800);
const h = await popup.evaluate(() => document.body.scrollHeight);
await popup.setViewportSize({ width: 280, height: Math.min(h + 8, 460) });
await shot(popup, '05-popup');

await ctx.close();
fs.rmSync(userDataDir, { recursive: true, force: true });
