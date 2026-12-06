import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Simple .env parser (no dotenv dependency). Only fills variables that are
// not already set in the environment.
const envPath = path.join(root, '.env');
if (existsSync(envPath)) {
  for (const rawLine of readFileSync(envPath, 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

if (!process.env.DATABASE_URL) {
  const dataDir = path.join(root, 'data');
  mkdirSync(dataDir, { recursive: true });
  process.env.DATABASE_URL = 'file:' + path.join(dataDir, 'store.db');
}

const PORT = Number(process.env.PORT) || 3000;

const { ensureSchema } = await import('../lib/db.js');
await ensureSchema();

const API_NAMES = ['storefront', 'product', 'auth', 'orders', 'admin', 'chat', 'reviews'];
const handlerCache = new Map();

async function loadHandler(name) {
  if (!handlerCache.has(name)) {
    const mod = await import(`../api/${name}.js`);
    handlerCache.set(name, mod.default);
  }
  return handlerCache.get(name);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(nodeRes, status, obj) {
  if (nodeRes.writableEnded) return;
  nodeRes.writeHead(status, { 'Content-Type': 'application/json' });
  nodeRes.end(JSON.stringify(obj));
}

function makeRes(nodeRes) {
  const res = {
    status(code) {
      nodeRes.statusCode = code;
      return res;
    },
    json(obj) {
      sendJson(nodeRes, nodeRes.statusCode || 200, obj);
      return res;
    },
    setHeader(...args) {
      nodeRes.setHeader(...args);
      return res;
    },
  };
  return res;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

const { createServer } = await import('node:http');

const server = createServer(async (nodeReq, nodeRes) => {
  try {
    const url = new URL(nodeReq.url, 'http://localhost');

    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).split('/')[0];
      if (!API_NAMES.includes(name)) {
        sendJson(nodeRes, 404, { ok: false, error: 'পাওয়া যায়নি' });
        return;
      }
      const handler = await loadHandler(name);
      nodeReq.query = Object.fromEntries(url.searchParams.entries());
      if (['POST', 'PUT', 'PATCH'].includes(nodeReq.method)) {
        const chunks = [];
        for await (const chunk of nodeReq) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString('utf8');
        nodeReq.body = text.trim() ? safeJson(text) : {};
      } else {
        nodeReq.body = {};
      }
      await handler(nodeReq, makeRes(nodeRes));
      if (!nodeRes.writableEnded) {
        sendJson(nodeRes, 500, {
          ok: false,
          error: 'সার্ভার সমস্যা হয়েছে',
        });
      }
      return;
    }

    // Static files from public/
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const publicDir = path.join(root, 'public');
    const filePath = path.normalize(path.join(publicDir, rel));
    if (!filePath.startsWith(publicDir)) {
      nodeRes.writeHead(403);
      nodeRes.end('Forbidden');
      return;
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      nodeRes.writeHead(404);
      nodeRes.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    nodeRes.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
    });
    nodeRes.end(readFileSync(filePath));
  } catch (e) {
    console.error(e);
    sendJson(nodeRes, 500, { ok: false, error: 'সার্ভার সমস্যা হয়েছে' });
  }
});

server.listen(PORT, () => {
  console.log(`BONGOZE STORE dev server: http://localhost:${PORT}`);
});
