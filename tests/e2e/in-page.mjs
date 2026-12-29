import http from 'node:http';

// Functions the update tests run inside the extension's options page, in either browser.
export const SECRET = 'e2e-secret-password';

// Right after installing, nobody may answer yet. Like the extension's own pages, ask again then.
export const send = `const send = async (method, ...args) => {
  for (let i = 0; i < 150; i += 1) {
    const reply = await new Promise((resolve) =>
      chrome.runtime.sendMessage({ method, args }, (r) => resolve(chrome.runtime.lastError ? undefined : r)));
    if (reply?.error) throw new Error(JSON.stringify(reply.error));
    if (reply) return reply.result;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('No answer to ' + method);
};`;
const store = `const logStore = (mode, run) => new Promise((resolve, reject) => {
  const open = indexedDB.open('log-store');
  open.onupgradeneeded = () => open.result.createObjectStore('log-store');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('log-store', mode);
    const request = run(tx.objectStore('log-store'));
    tx.oncomplete = () => { open.result.close(); resolve(request.result); };
    tx.onerror = () => reject(tx.error);
  };
});`;

// Saves a proxy and an own profile, and puts a line in the log like the ones 2.0.2 wrote.
export const setUp = `${send}${store}
  const all = await send('getAll');
  all['+proxy'].fallbackProxy = { scheme: 'http', host: 'my.proxy.test', port: 8080 };
  all['+work'] = { ...all['+proxy'], name: 'work' };
  await send('reset', all);
  await send('applyProfile', 'work');
  await logStore('readwrite', (s) => {
    s.delete('format');
    return s.put({ date: '2026-01-01', val: '${SECRET}' }, 'zerolog-old');
  });`;

export const readState = `${send}${store}
  const all = await send('getAll');
  return {
    version: chrome.runtime.getManifest().version,
    host: all?.['+proxy']?.fallbackProxy?.host,
    ownProfile: Boolean(all?.['+work']),
    current: (await send('getState', 'currentProfileName')).currentProfileName,
    log: JSON.stringify(await logStore('readonly', (s) => s.getAll())),
  };`;

// A server on this machine and custom CSS that asks it for an image, a font and another style sheet.
// The outline shows that the CSS itself is applied.
export async function startTracker() {
  const seen = [];
  const server = http.createServer((req, res) => { seen.push(req.url); res.end(); });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const at = `http://127.0.0.1:${server.address().port}`;
  const css = `@import url(${at}/import.css);
    @font-face { font-family: tracker; src: url(${at}/font.woff2); }
    body { outline: 7px solid red; font-family: tracker; background-image: url(${at}/image.png); }`;
  return { seen, css, close: () => server.close() };
}
