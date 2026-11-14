import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import { config } from './config.js';
import { listGames } from './games/index.js';
import { RoomManager } from './roomManager.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const clientDist = config.clientDist && fs.existsSync(path.join(config.clientDist, 'index.html')) ? config.clientDist : null;

/** Serve the built client so players only need one address. Unknown paths fall back to index.html. */
function serveClient(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(clientDist, path.normalize(urlPath));
  if (!file.startsWith(clientDist)) file = path.join(clientDist, 'index.html'); // no escaping the folder
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) file = path.join(clientDist, 'index.html');
    const hashed = file.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify({ ok: true, games: listGames(), ...rooms.stats() }));
  }
  if (clientDist && (req.method === 'GET' || req.method === 'HEAD')) return serveClient(req, res);
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Board game server is running. Connect with Socket.IO.');
});

const io = new Server(server, {
  cors: { origin: config.corsOrigin },
  maxHttpBufferSize: 16 * 1024, // game messages are tiny; refuse anything large
  pingInterval: 10000,
  pingTimeout: 8000,
});
const rooms = new RoomManager(io, config);
io.on('connection', (socket) => rooms.attach(socket));

server.listen(config.port, () => {
  console.log(`Board game server on http://localhost:${config.port}`);
  console.log(`  games: ${listGames().map((g) => g.id).join(', ')} · up to ${config.maxUsers} players online`);
  console.log(clientDist ? `  serving client from ${clientDist}` : '  no built client found — API only');
});

function shutdown() {
  rooms.closeAll();
  io.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
