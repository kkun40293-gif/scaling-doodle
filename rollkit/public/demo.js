'use strict';
const byId = id => document.getElementById(id);
const input = byId('target'), play = byId('play'), lines = byId('lines');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const hint = byId('hint').textContent;
const prompt = lines.firstElementChild;
function state(label, mode) {
  byId('state').textContent = label;
  byId('state').dataset.mode = mode;
}
function log(message, success=false) {
  const item = document.createElement('div');
  item.className = success ? 'entry created' : 'entry';
  const stamp = document.createElement('time');
  stamp.textContent = new Date().toLocaleTimeString('ja-JP', {hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const text = document.createElement('span');
  text.textContent = message;
  item.append(stamp,text);
  lines.append(item);
}
function reset() {
  const target = input.value.trim();
  const valid = /^[1-9][0-9]{0,15}$/.test(target);
  input.setAttribute('aria-invalid',String(!valid));
  byId('hint').textContent = valid ? hint : '先頭が0ではない16桁以内の数字を入力してください。';
  play.disabled = !valid;
  play.querySelector('span').textContent = 'デモを実行';
  state('待機中','');
  lines.replaceChildren(prompt);
  byId('account').textContent = '未作成';
  byId('destination').textContent = valid ? target : '未設定';
  byId('edge').textContent = '未フォロー';
  byId('edge').classList.remove('done');
}
input.addEventListener('input',reset);
play.addEventListener('click',async()=>{
  if (input.disabled) return;
  reset();
  if (play.disabled) return;
  const target = input.value.trim();
  input.disabled = play.disabled = true;
  play.querySelector('span').textContent = 'デモ実行中…';
  state('実行中','working');
  lines.replaceChildren();
  log('デモを開始しました');
  await delay(550);
  const account = {name:'Demo_' + Math.floor(100000 + Math.random()*900000),following:new Set()};
  byId('account').textContent = account.name;
  log('作成完了 · ' + account.name,true);
  await delay(650);
  log('ID ' + target + ' をフォロー中');
  await delay(700);
  account.following.add(target);
  byId('edge').textContent = 'フォロー済み';
  byId('edge').classList.add('done');
  log('フォロー完了 · ' + account.following.size + '件',true);
  state('デモ完了','created');
  input.disabled = play.disabled = false;
  play.querySelector('span').textContent = 'もう一度試す';
});
reset();
