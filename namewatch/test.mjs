import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize, webhookURL, notify} from './core.mjs';
import {buildServer,lookup} from './server.mjs';

test('single valid username only',()=>{
  assert.equal(normalize('@MoChi._12'),'mochi._12');
  for (const item of ['a','abc..def','a'.repeat(33),'hey hi','foo,bar','ユーザー','a\nb',null,['ok']]) assert.equal(normalize(item),'');
});
test('only explicit boolean on success is conclusive',async()=>{
  for(const [payload,code,status] of [
    [{taken:false},200,'available'],[{taken:true},200,'taken'],[{taken:null},200,'unknown'],
    [{taken:'false'},200,'unknown'],[{},200,'unknown'],[{taken:false,errors:{}},200,'unknown'],
    [{taken:false},500,'unknown'],[{captcha_key:[],taken:false},400,'blocked'],[{},403,'blocked'],
    [{errors:{username:{}}},400,'invalid'],[{retry_after:50},429,'limited']
  ]) {
    const result = await lookup('sample',async(url,opts)=>{
      assert.equal(url.startsWith('https://discord.com/'),true);
      assert.deepEqual(JSON.parse(opts.body),{username:'sample'});
      return Response.json(payload,{status:code});
    });
    assert.equal(result.status,status);
  }
  assert.equal((await lookup('sample',async()=>new Response('html'))).status,'unknown');
  assert.equal((await lookup('sample',async()=>{throw new Error()})).status,'offline');
});
test('webhook destination, no mentions, require confirmation',async()=>{
  const base = 'https://discord.com/api/webhooks/123456789012345678/'+'a'.repeat(64);
  const url = webhookURL(base);
  assert.ok(url.endsWith('?wait=true'));
  for(const s of ['http:'+base.slice(6),base.replace('.com','.com.bad'),base+'?x=1','',base+'#']) assert.equal(webhookURL(s),'');
  await notify(url,'everyone',async (target,opts)=>{
    assert.equal(target,url);
    assert.deepEqual(JSON.parse(opts.body).allowed_mentions,{parse:[]});
    assert.equal(opts.credentials,'omit');
    return Response.json({id:'1'});
  });
  await assert.rejects(()=>notify(url,'',async()=>new Response(null,{status:204})));
});
test('HTTP validation, health check and rate limits',async t=>{
  let now=1000, calls=0;
  const server = buildServer(async()=>++calls===1 ? Response.json({retry_after:260},{status:429}) : Response.json({taken:true}),()=>now);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin = 'http://127.0.0.1:'+server.address().port;
  const post = body=>fetch(origin+'/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  for(const path of ['/','/style.css','/core.mjs','/client.mjs','/healthz']) assert.equal((await fetch(origin+path)).status,200);
  assert.equal((await fetch(origin+'/server.mjs')).status,404);
  assert.equal((await post({username:'hello',url:'test'})).status,400);
  assert.equal((await post({username:['user']})).status,400);
  assert.equal(calls,0);
  const q={username:'sample'};
  assert.equal((await post(q)).status,429);
  now+=220000;
  assert.equal((await post(q)).headers.get('retry-after'),'40');
  assert.equal(calls,1);
  now+=41000;
  assert.deepEqual(await (await post(q)).json(),{status:'taken'});
  assert.equal((await post(q)).status,429);
  assert.equal(calls,2);
});
