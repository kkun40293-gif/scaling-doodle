import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { normalize } from './core.mjs';
import { lookup } from './lookup.mjs';

const types = { '/': 'text/html', '/style.css': 'text/css', '/client.mjs': 'text/javascript', '/core.mjs': 'text/javascript' };
const assets = new Map(Object.entries(types).map(([path, type]) =>
  [path, [type, readFileSync(new URL('.' + (path === '/' ? '/index.html' : path), import.meta.url))]]));

// Limits are shared by every visitor so the service stays gentle with TikTok.
export function buildServer({ check = lookup, now = Date.now, gap = 1000, hourly = 600, pause = 600000 } = {}) {
  let next = 0;
  const recent = [];
  const cache = new Map();
  return createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    const json = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/healthz') return json(200, { ok: true });
    if (req.method === 'GET' && assets.has(url.pathname)) {
      const [type, body] = assets.get(url.pathname);
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
      return res.end(body);
    }
    if (req.method !== 'GET' || url.pathname !== '/check') return json(404, { status: 'missing' });
    const name = normalize(url.searchParams.get('name'));
    if (!name) return json(400, { status: 'invalid' });
    const at = now();
    const hit = cache.get(name);
    if (hit && hit.until > at) return json(200, hit.result);
    while (recent.length && recent[0] <= at - 3600000) recent.shift();
    if (recent.length >= hourly) next = Math.max(next, recent[0] + 3600000);
    if (next > at) return json(429, { status: 'wait', retry: Math.ceil((next - at) / 1000) });
    next = at + gap;
    recent.push(at);
    const result = await check(name);
    console.log('check', name, result.status, result.detail);
    if (result.status === 'blocked') next = now() + pause;
    if (result.status === 'taken' || result.status === 'candidate') {
      if (cache.size >= 2000) cache.delete(cache.keys().next().value);
      cache.set(name, { result, until: at + 600000 });
    }
    json(200, result);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildServer().listen(process.env.PORT || 3000, '0.0.0.0', async () => {
    console.log('listening');
    // Startup self-test: one known account and one random unused-looking name.
    for (const name of ['tiktok', 'zq' + Date.now().toString(36) + 'x_q']) {
      console.log('selftest', name, JSON.stringify(await lookup(name)));
    }
  });
}
