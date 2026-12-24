// A minimal client for Marionette, Firefox's own automation protocol. Playwright can't install
// extensions in Firefox.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const candidates = [
  process.env.FIREFOX_BIN,
  '/Applications/Firefox.app/Contents/MacOS/firefox',
  ...(process.env.PATH ?? '').split(path.delimiter).map((dir) => path.join(dir, 'firefox')),
];
export const firefoxPath = candidates.find((file) => file && fs.existsSync(file));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

async function connect(port, firefox) {
  for (let i = 0; i < 150; i += 1) {
    if (firefox.exitCode !== null) throw new Error(`Firefox exited with ${firefox.exitCode}`);
    const socket = await new Promise((resolve) => {
      const s = net.connect(port, '127.0.0.1', () => resolve(s));
      s.once('error', () => resolve(null));
    });
    if (socket) return socket;
    await sleep(200);
  }
  throw new Error('Firefox did not open its automation port');
}

export async function launchFirefox(profileDir) {
  const port = await freePort();
  fs.mkdirSync(profileDir, { recursive: true });
  fs.writeFileSync(path.join(profileDir, 'user.js'), `user_pref("marionette.port", ${port});\n`);
  const firefox = spawn(firefoxPath, [
    '--headless', '--no-remote', '--marionette', '--remote-allow-system-access', '--profile', profileDir,
  ], { stdio: 'ignore', env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } });
  const exited = new Promise((resolve) => { firefox.once('exit', resolve); });
  const close = async () => { firefox.kill(); await exited; };

  try {
    const socket = await connect(port, firefox);
    const waiting = new Map();
    let buffer = Buffer.alloc(0);
    // Every message is "<length>:<json>"; a reply is [1, id, error, result].
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        const colon = buffer.indexOf(':');
        const end = colon + 1 + Number(buffer.subarray(0, Math.max(colon, 0)).toString());
        if (colon < 0 || buffer.length < end) return;
        const message = JSON.parse(buffer.subarray(colon + 1, end).toString());
        buffer = buffer.subarray(end);
        if (!Array.isArray(message)) continue;
        const [, id, error, result] = message;
        const { resolve, reject } = waiting.get(id);
        waiting.delete(id);
        if (error) reject(new Error(`${error.error}: ${error.message}`)); else resolve(result);
      }
    });
    let lastId = 0;
    const command = (name, params = {}) => new Promise((resolve, reject) => {
      lastId += 1;
      waiting.set(lastId, { resolve, reject });
      const body = JSON.stringify([0, lastId, name, params]);
      socket.write(`${Buffer.byteLength(body)}:${body}`);
    });
    const run = async (context, body) => {
      await command('Marionette:SetContext', { value: context });
      const { value } = await command('WebDriver:ExecuteAsyncScript', {
        script: `const done = arguments[arguments.length - 1];
          (async () => {${body}})().then((ok) => done({ ok }), (e) => done({ error: String(e) }));`,
        args: [],
        sandbox: null,
      });
      if (value.error) throw new Error(value.error);
      return value.ok;
    };
    await command('WebDriver:NewSession');
    return { command, run, close };
  } catch (e) {
    await close();
    throw e;
  }
}
