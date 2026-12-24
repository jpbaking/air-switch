// Functions the update tests run inside the extension's options page, in either browser.
export const SECRET = 'e2e-secret-password';

export const send = `const send = (method, ...args) => new Promise((resolve, reject) =>
  chrome.runtime.sendMessage({ method, args }, (reply) =>
    reply?.error ? reject(new Error(JSON.stringify(reply.error))) : resolve(reply?.result)));`;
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
