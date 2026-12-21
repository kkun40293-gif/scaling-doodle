import http from 'node:http';
import { readFileSync } from 'node:fs';
import { lookup } from './lookup.mjs';

const assets = new Map([
  ['/demo','demo.html','text/html'], ['/demo.js','demo.js','text/javascript'],
  ['/demo.css','demo.css','text/css'],
  ['/', 'index.html','text/html'], ['/app.js','app.js','text/javascript'],
  ['/style.css','style.css','text/css'], ['/bot.svg','bot.svg','image/svg+xml']
].map(([path,file,mime])=>[path,[mime,readFileSync(new URL('./public/'+file,import.meta.url))]]));

let attempts = [];

const server = http.createServer(async (req,res)=>{
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; connect-src ${req.url === '/demo' ? "'none'" : "'self'"}; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`);
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const reply = (code, data) => {
    res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(data));
  };
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (req.url === '/healthz') return reply(200,{ok:true});
    const asset = assets.get(req.url);
    if (asset) {
      res.writeHead(200, {'Content-Type':asset[0]+'; charset=utf-8'});
      return res.end(asset[1]);
    }
  }
  if (req.url !== '/check' || req.method !== 'POST') return reply(404,{status:'missing'});
  const origin = process.env.RENDER_EXTERNAL_URL || ('http://' + req.headers.host);
  if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json' ||
      req.headers['x-rollkit'] !== 'check' || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin'))
    return reply(403,{status:'blocked'});
  let data;
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 256) return reply(413,{status:'blocked'});
    }
    data = JSON.parse(body);
  } catch { return reply(400,{status:'blocked'}); }
  if (typeof data?.name !== 'string' || !/^[a-zA-Z]{9}[0-9]{5}$/.test(data.name) || Object.keys(data).length !== 1)
    return reply(400,{status:'blocked'});
  const now = Date.now();
  attempts = attempts.filter(time => now-time < 60000);
  if (attempts.length >= 30) return reply(429,{status:'limited'});
  attempts.push(now);
  reply(200,await lookup(data.name));
});
server.listen(Number(process.env.PORT || 3000),'0.0.0.0');
