import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lookup} from './lookup.mjs';
const name='Sampleabc12345';
const profile={name,id:123,created:'2026-01-01T12:00:00Z'};
const mock=(...items)=>async()=>Response.json(items.shift());
test('requires a matching current name, id and date',async()=>{
 const user=await lookup(name,mock({data:[profile]},profile));
 assert.equal(user.status,'found');
 assert.equal(user.created,Date.parse(profile.created));
 for(const variant of [{name:'Other'},{id:9},{created:'bad'}])
  assert.equal((await lookup(name,mock({data:[profile]},{...profile,...variant}))).status,'unavailable');
});
test('no confirmation on an old name, empty list or network failure',async()=>{
 for(const data of [[],[{...profile,name:'Old'}]])
  assert.equal((await lookup(name,mock({data}))).status,'pending');
 assert.equal((await lookup(name,async()=>{throw Error()})).status,'unavailable');
});
