import express from 'express';
import { createServer } from 'http';
import { once } from 'node:events';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { existsSync } from 'fs';
import { networkInterfaces } from 'os';
import { fileURLToPath } from 'url';
import { getHostUser } from './middleware/adminAuth.js';
import { listOwnedSessions } from './socket/gameManager.js';
import { requireHostPasscode } from './middleware/requireHostPasscode.js';
import { presets } from './lagoon/presets.js';
import boardsRouter from './routes/boards.js';
import { prepareBoardUploadDirectory } from './storage/boardUploadDirectory.js';
import mediaRouter, { prepareMediaUploadDirectory } from './routes/media.js';
import { applySocketLimits } from './socket/socketLimits.js';
import { registerSocketHandlers } from './socket/socketHandler.js';
import { registerLagoon } from './lagoon/server.js';
import { serveMedia } from './routes/serveMedia.js';
import { httpMcpRouter } from './mcp/http.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const home = process.argv.includes('--home');
const localOnly = process.argv.includes('--loopback') || (!home && !process.env.HOST_PASSCODE && !process.env.PROXY_AUTH_TOKEN);
const listenAddress = localOnly ? '127.0.0.1' : home ? process.env.LAGOON_HOME_IP : '0.0.0.0';
if (home && (!listenAddress || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(listenAddress)
  || !Object.values(networkInterfaces()).flat().some(i=>i?.family==='IPv4'&&i.address===listenAddress)
  || !process.env.HOST_PASSCODE)) throw Error('Run the home launcher with a private IPv4 address and host passcode.');
const DATA_DIR = process.env.DATA_DIR ?? './data';

const app = express();
let stopping = false;
app.use((_req, res, next) => {
  if (stopping) { res.sendStatus(503); return; }
  next();
});
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});
const httpServer = createServer(app);
void prepareBoardUploadDirectory().catch(error => console.error('Could not prepare board upload directory:', error));

void prepareMediaUploadDirectory().catch(error => console.error('Could not prepare media upload directory:', error));

const io = new Server(httpServer, {
  maxHttpBufferSize: 16 * 1024,
  cors: { origin: '*', methods: ['GET', 'POST'] },
  // An authenticated browser must not lend its SSO cookie to another site's socket.
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    if(home&&req.headers.host!==listenAddress+':'+PORT)return callback('Invalid host',false)
    if ((home || process.env.PROXY_AUTH_TOKEN || (localOnly&&process.argv.includes('--loopback'))) && origin) {
      try {
        if (new URL(origin).host !== req.headers.host) return callback('Invalid origin', false);
      } catch { return callback('Invalid origin', false); }
    }
    callback(null, true);
  },
});

app.use(httpMcpRouter(() => {
  const address = httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Lagoon is not listening on a TCP port.');
  return `http://127.0.0.1:${address.port}`;
}));
if(localOnly&&process.argv.includes('--loopback')){
  app.use((req,res,next)=>{
    const origin=req.get('Origin')
    const host=req.get('Host')
    if(!['localhost:'+PORT,'127.0.0.1:'+PORT].includes(host??'')||(origin&&origin!=='http://'+host))return res.sendStatus(403)
    next()
  })
}else if(home){
  app.use((req,res,next)=>{
    const origin=req.get('Origin')
    if(req.get('Host')!==listenAddress+':'+PORT||(origin&&origin!=='http://'+listenAddress+':'+PORT))return res.sendStatus(403)
    next()
  })
  app.get('/',(_req,res)=>res.redirect('/play/join'))
}else app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use('/media', serveMedia);

app.get('/api/host-auth', requireHostPasscode, (req, res) => {
  const user = getHostUser(req.headers, req.header('X-Host-Passcode'))!;
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, user, games: listOwnedSessions(user.id) });
});

// API routes
app.use('/api/lagoon/presets', presets(DATA_DIR));
app.use('/api/boards', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, boardsRouter);
app.use('/api/media', mediaRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent || res.destroyed) return next(err);
  res.status(400).json({ error: err.message });
});

applySocketLimits(io);
registerSocketHandlers(io);
const drainRooms = registerLagoon(io, DATA_DIR, app);

// Serve built React frontend in production (after `npm run build`)
const publicPath = path.resolve(__dirname, '../public');
if (existsSync(publicPath)) {
  app.use((_req, res, next) => {
    res.set('Content-Security-Policy', [
      "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
      "script-src 'self'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https: http:", "media-src 'self' data: blob: https: http:",
      "frame-src https://www.youtube.com", "form-action 'self'",
    ].join('; '));
    next();
  });
  app.use(express.static(publicPath));
  // SPA fallback — any non-API route returns index.html
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(publicPath, 'index.html'));
  });
}

export const ready = once(httpServer, 'listening');
export async function shutdown() {
  stopping = true;
  const rooms = drainRooms();
  // Socket.IO closes the HTTP listener and waits for active requests.
  const closed = new Promise<void>(resolve => io.close(() => resolve()));
  const results = await Promise.allSettled([rooms, closed]);
  for (const result of results) if (result.status === 'rejected') throw result.reason;
}

httpServer.listen(PORT, listenAddress, () => {
  console.log(`\n>> Lagoon server running`);
  if(home){
    console.log('   Host    http://'+listenAddress+':'+PORT+'/play/setup')
    console.log('   Guests  http://'+listenAddress+':'+PORT+'/play/join')
  }else console.log(`   Local:   http://localhost:${PORT}`);
  const nets = listenAddress === '0.0.0.0' ? networkInterfaces() : {};
  for (const ifaces of Object.values(nets)) {
    for (const iface of (ifaces ?? [])) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`   Network: http://${iface.address}:${PORT}  <- share this on LAN`);
      }
    }
  }
  console.log(`   Data:    ${path.resolve(DATA_DIR)}\n`);
});
