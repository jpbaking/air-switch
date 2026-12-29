// The request monitor keeps the last requests of every tab.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from './harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDir = path.resolve(
  process.env.EXTENSION_DIR ?? path.join(here, '../../omega-target-chromium-extension/build'));
const { OmegaTargetChromium } = load(extensionDir,
  ['omega_pac.min.js', 'omega_target.min.js', 'omega_target_chromium_extension.min.js']);

test('a tab with more than 1,000 failed requests starts counting again', () => {
  const monitor = new OmegaTargetChromium.WebRequestMonitor((req) => req.url);
  const info = monitor._newTabInfo();
  monitor.tabInfo[7] = info;
  const seen = [];
  monitor._tabCallbacks.push((tabId, _, req, status) => seen.push([tabId, req.requestId, status]));
  const fail = (id) => {
    const req = { tabId: 7, requestId: String(id), url: `http://dead.test/${id}`, timeStamp: Date.now() };
    monitor.setTabRequestInfo('start', req);
    monitor.setTabRequestInfo('error', req);
  };
  for (let i = 1; i <= 1500; i += 1) fail(i);
  assert.equal(monitor.tabInfo[7], info);
  assert.equal(seen.length, 3000);
  assert.equal(info.requestCount, Object.keys(info.requests).length);
  assert.ok(info.requestCount > 0 && info.requestCount <= 1001);
  assert.equal(info.errorCount, info.requestCount);
  assert.equal(info.ongoingCount, 0);
});
