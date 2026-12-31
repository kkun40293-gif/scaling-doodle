import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, generate } from './core.mjs';
import { lookup } from './lookup.mjs';
import { buildServer } from './server.mjs';

const page = (statusCode, userInfo) => `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { 'webapp.user-detail': { statusCode, userInfo } } })}</script>`;
const fake = (embed, html, status = 200) => async url => url.includes('/oembed')
  ? new Response(JSON.stringify(embed ?? {}), { status: embed ? 200 : 400 })
  : new Response(html, { status });

test('normalize and generate', () => {
  assert.equal(normalize(' @Ab_c.d '), 'ab_c.d');
  for (const bad of ['a', 'abc.', 'a b', 'x'.repeat(25), 'あい', 5]) assert.equal(normalize(bad), null);
  assert.match(generate(5, 'alpha'), /^[a-z]{5}$/);
});

test('lookup classifies', async () => {
  const run = async request => (await lookup('abcd', request)).status;
  assert.equal(await run(fake({ author_url: 'https://www.tiktok.com/@abcd' }, '')), 'taken');
  assert.equal(await run(fake(null, page(10221))), 'candidate');
  assert.equal(await run(fake(null, page(10222))), 'taken');
  assert.equal(await run(fake(null, page(0, { user: { uniqueId: 'abcd' } }))), 'taken');
  assert.equal(await run(fake(null, '<html>captcha</html>')), 'unknown');
  assert.equal(await run(fake(null, '', 403)), 'blocked');
});

test('server validates, caches and throttles', async () => {
  let calls = 0;
  const server = buildServer({ check: async () => (calls++, { status: 'taken' }) });
  await new Promise(done => server.listen(0, done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const code = async path => (await fetch(base + path)).status;
  assert.equal(await code('/'), 200);
  assert.equal(await code('/check?name=!'), 400);
  assert.equal(await code('/check?name=abcd'), 200);
  assert.equal(await code('/check?name=abcd'), 200);
  assert.equal(await code('/check?name=efgh'), 429);
  assert.equal(calls, 1);
  server.close();
});
