import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { normalize } from './core.mjs';

const endpoint = 'https://discord.com/api/v10/unique-username/username-attempt-unauthed';
const assets = new Map(['index.html','style.css','client.mjs','core.mjs'].map(file => [
  file === 'index.html' ? '/' : '/' + file,
  [file.endsWith('.mjs') ? 'text/javascript' : file.endsWith('css') ? 'text/css' : 'text/html',
   readFileSync(new URL(file, import.meta.url))]
]));

export async function lookup(username, request = fetch, cooldown = () => {}) {
  try {
    const res = await request(endpoint, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json', 'User-Agent':'Namewatch/1.0 (+https://github.com/kkun40293-gif/scaling-doodle/tree/namewatch)'},
      body:JSON.stringify({username})
    });
    const data = await res.json().catch(() => null);
    const reset = res.headers.get('x-ratelimit-remaining') === '0'
      ? Math.ceil(Number(res.headers.get('x-ratelimit-reset-after')) || 0) : 0;
    if (reset > 0) cooldown(reset);
    if (res.status === 429) {
      const header = res.headers.get('retry-after');
      const seconds = Number.isFinite(Number(header)) ? Number(header) : (Date.parse(header) - Date.now()) / 1000;
      const retry = Math.max(60, reset, Math.ceil(Number(data?.retry_after) || 0), Math.ceil(seconds || 0));
      return {status:'limited', retry};
    }
    if (res.status === 401 || res.status === 403 || data?.captcha_key || data?.captcha_sitekey) return {status:'blocked'};
    if (res.status === 400 && data?.errors?.username) return {status:'invalid'};
    if (res.status !== 200 || data?.code || data?.errors || typeof data?.taken !== 'boolean') return {status:'unknown'};
    return {status:data.taken ? 'taken' : 'available'};
  } catch { return {status:'offline'}; }
}

// One name per request. Share a cooldown across the service and respect longer upstream limits.
export function buildServer(request = fetch, now = Date.now) {
  let next = 0;
  const recent = [];
  return createServer({requestTimeout:15000, headersTimeout:10000}, async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' https://discord.com/api/v10/webhooks/; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    function json(code, data) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    }
    if (['GET','HEAD'].includes(req.method)) {
      if (req.url === '/healthz') return json(200,{ok:true});
      if (assets.has(req.url)) {
        const [type, file] = assets.get(req.url);
        res.writeHead(200,{'Content-Type':type + '; charset=utf-8'});
        return res.end(file);
      }
    }
    if (req.url !== '/check' || req.method !== 'POST') return json(404,{status:'missing'});
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return json(403,{status:'blocked'});
    if (req.headers['content-type'] !== 'application/json') return json(415,{status:'invalid'});
    let username;
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 200) return json(413,{status:'invalid'});
      }
      const parsed = JSON.parse(body);
      if (Object.keys(parsed).length === 1) username = normalize(parsed.username);
    } catch {}
    if (!username) return json(400,{status:'invalid'});
    const at = now();
    while (recent.length && recent[0] <= at - 3600000) recent.shift();
    if (recent.length >= 12) next = Math.max(next, recent[0] + 3600000);
    if (next > at) {
      const retry = Math.ceil((next - at) / 1000);
      res.setHeader('Retry-After', String(retry));
      return json(429,{status:'limited',retry});
    }
    recent.push(at);
    next = at + 20000;
    const result = await lookup(username, request, seconds => {
      next = Math.max(next, now() + seconds * 1000);
    });
    if (result.status === 'limited') {
      next = Math.max(next, now() + result.retry * 1000);
      res.setHeader('Retry-After', String(result.retry));
      return json(429,result);
    }
    if (result.status === 'blocked') next = Math.max(next, now() + 3600000);
    return json(200,result);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildServer().listen(Number(process.env.PORT || 3000),'0.0.0.0',()=>console.log('Namewatch ready'));
}
