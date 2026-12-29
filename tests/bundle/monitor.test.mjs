// The request monitor keeps the last requests of every tab.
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
const { OmegaTargetChromium } = sandbox;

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

// The extension's options with only what the monitor needs, and a browser that does nothing.
const event = () => {
  const listeners = [];
  return {
    addListener: (f) => listeners.push(f),
    removeListener: () => {},
    emit: (...args) => listeners.forEach((f) => f(...args)),
  };
};
const settle = () => new Promise((resolve) => { setTimeout(resolve, 50); });

test('requests are matched to profiles only while the network monitor is open', async () => {
  const webRequest = Object.fromEntries(
    ['onBeforeRequest', 'onHeadersReceived', 'onBeforeRedirect', 'onCompleted', 'onErrorOccurred']
      .map((name) => [name, event()]));
  const chrome = {
    runtime: { onConnect: event() },
    action: { onClicked: event(), setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    tabs: { onCreated: event(), onRemoved: event(), onUpdated: event(), query: (_, cb) => cb([{ id: 7 }]) },
    webRequest,
  };
  sandbox.chrome = chrome;
  sandbox.setInterval = () => 1; // The timeout check would keep the test running.
  const matched = [];
  const options = new OmegaTargetChromium.Options({}, {});
  options._actionForUrl = async (url) => { matched.push(url); return { shortTitle: `Omega: ${url}` }; };
  options.setMonitorWebRequests(true);
  let id = 0;
  const request = async (url) => {
    id += 1;
    const req = { tabId: 7, requestId: String(id), url, type: 'image', timeStamp: Date.now() };
    webRequest.onBeforeRequest.emit(req);
    webRequest.onCompleted.emit(req);
    await settle();
  };

  await request('http://before.test/');
  assert.deepEqual(matched, []);

  const port = { name: 'network-inspect', sent: [], onMessage: event(), onDisconnect: event() };
  port.postMessage = (message) => port.sent.push(message);
  chrome.runtime.onConnect.emit(port);
  port.onMessage.emit({ type: 'init', tabId: 7 });
  await settle();
  const [first] = Object.values(port.sent.find(({ type }) => type === 'init').data[7].requests);
  assert.equal(first.actionProfile.shortTitle, 'Omega: http://before.test/');

  await request('http://during.test/');
  assert.ok(port.sent.some(({ type, data }) => type === 'update'
    && data.info.requests[data.req.requestId].actionProfile?.shortTitle === 'Omega: http://during.test/'));

  port.onDisconnect.emit();
  await request('http://after.test/');
  assert.deepEqual(matched, ['http://before.test/', 'http://during.test/']);
});
