// A proxy that records which hosts it is asked to tunnel to, and refuses them all.
import http from 'node:http';

export const startTunnel = (name) => new Promise((resolve) => {
  const seen = [];
  const server = http.createServer((req, res) => res.writeHead(502).end());
  server.on('connect', (req, socket) => {
    socket.on('error', () => {});
    seen.push(req.url);
    socket.end('HTTP/1.1 502 Refused\r\n\r\n');
  });
  server.listen(0, '127.0.0.1', () => resolve({
    name, seen, close: () => server.close(),
    proxy: { scheme: 'http', host: '127.0.0.1', port: server.address().port },
  }));
});

// Runs in a page: one request of each kind. Settles when the proxy has refused them all.
export const openSockets = async () => {
  const socket = (url) => new Promise((resolve) => {
    const ws = new WebSocket(url);
    ws.onclose = resolve;
  });
  await Promise.all([
    fetch('https://https.test/', { mode: 'no-cors' }).catch(() => {}),
    socket('ws://ws.test/'), socket('wss://wss.test/'),
  ]);
};
