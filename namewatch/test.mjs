import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize, webhookURL, notify, suggestions} from './core.mjs';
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

test('respect the longest limit even if a successful reply consumed the last request',async()=>{
  const headers = {'X-RateLimit-Remaining':'0','X-RateLimit-Reset-After':'200.25','Retry-After':'350'};
  let wait = 0;
  const result = await lookup('sample',async()=>Response.json({taken:false},{headers}),s=>wait=s);
  assert.equal(wait,201);
  assert.equal(result.status,'available');
  const rate = await lookup('sample',async()=>Response.json({retry_after:300},{headers,status:429}));
  assert.equal(rate.retry,350);
});

test('a tab waits for rate limits, stops on availability and sends one webhook',async t=>{
  const fields = {};
  function el(id) {
    return fields[id] ??= {id,value:'',classList:{toggle(){}},dataset:{},focus(){}};
  }
  const button = kind => ({dataset:{kind},setAttribute(k,v){this[k]=v}});
  const formats = ['5L','4L','5C','4C','5N'].map(button);
  el('picker').querySelectorAll=()=>formats;
  el('ideas').replaceChildren=(...items)=>{el('ideas').children=items};
  globalThis.document={getElementById:el,createElement:()=>button('')};
  globalThis.window={addEventListener(){}};
  globalThis.matchMedia=()=>({matches:false});
  let timer=null, delay, results=['taken','limited','available','taken','unknown','blocked'], notifyCount=0;
  window.setTimeout=(fn,ms)=>{timer=fn;delay=ms;return 1};
  window.clearTimeout=()=>{timer=null};
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url==='/check') {
      assert.deepEqual(JSON.parse(opts.body),{username:'demo_42'});
      const status = results.shift();
      if(status==='limited') return Response.json({status,retry:800},{status:429});
      return Response.json({status});
    }
    notifyCount++;
    return Response.json({id:'1'});
  });
  t.after(()=>{delete globalThis.document;delete globalThis.window;delete globalThis.matchMedia});
  await import('./client.mjs');
  const submit=async()=>{el('form').onsubmit({preventDefault(){}});await new Promise(setImmediate)};
  const prev = el('ideas').children.map(item=>item.textContent);
  assert.ok(prev.length===6 && prev.every(s=>/^[a-z]{5}$/.test(s)));
  formats[3].onclick();
  assert.equal(el('symbolOption').hidden,false);
  el('symbols').checked=true;
  el('symbols').onchange();
  const pick = el('ideas').children[2];
  pick.onclick();
  assert.match(el('handle').value,/[._]/);
  assert.equal(el('handle').value.length,4);
  assert.equal(pick['aria-pressed'],'true');
  el('shuffle').onclick();
  assert.equal(el('handle').value,'');
  formats[4].onclick();
  assert.equal(el('symbolOption').hidden,true);
  assert.equal(results.length,6);
  assert.equal(globalThis.fetch.mock.callCount(),0);
  el('handle').value='@Demo_42';
  el('handle').oninput();
  el('interval').value='10';
  el('hook').value='https://discord.com/api/webhooks/123456789012345678/'+'b'.repeat(64);
  await submit();
  assert.equal(el('status').textContent,'空きなし');
  assert.equal(delay,600000);
  assert.equal(el('picker').disabled,true);
  await timer();
  assert.equal(delay,801000);
  assert.ok(el('detail').textContent.includes(el('next').textContent));
  assert.equal(notifyCount,0);
  await timer();
  assert.equal(el('status').textContent,'空きあり');
  assert.equal(el('picker').disabled,false);
  assert.equal(el('delivery').textContent,'Webhook通知を送信しました。');
  assert.equal(timer,null);
  assert.equal(notifyCount,1);
  await submit();
  el('stop').onclick();
  assert.equal(timer,null);
  await submit();
  assert.equal(el('status').textContent,'判定できません');
  assert.equal(timer,null);
  await submit();
  assert.equal(timer,null);
  assert.equal(notifyCount,1);
  assert.equal(results.length,0);
});

test('six distinct local names, respecting every format and symbol option',()=>{
  for (const kind of ['5L','4L','5C','4C','5N']) {
    let previous = [];
    for (let round=0;round<100;round++) {
      const symbols = !!(round%2);
      const items = suggestions(kind,symbols,previous);
      assert.equal(items.length,6);
      assert.equal(new Set([...previous,...items]).size, previous.length+6);
      for(const name of items) {
        assert.equal(name.length,Number(kind[0]));
        assert.equal(normalize(name),name);
        if (kind[1]==='L') assert.match(name,/^[a-z]+$/);
        if (kind[1]==='N') assert.match(name,/^[0-9]+$/);
        if (kind[1]==='C') {
          assert.match(name,/[a-z]/);
          assert.match(name,/[0-9]/);
          assert.equal(name.match(/[._]/g)?.length || 0,Number(symbols));
        }
      }
      previous = items;
    }
  }
  assert.throws(()=>suggestions('6L'),RangeError);
});
