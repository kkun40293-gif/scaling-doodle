'use strict';
const $ = id => document.getElementById(id);
const date = new URLSearchParams(location.hash.slice(1)).get('date');
if (location.hash) history.replaceState(null,'',location.pathname);
if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date) {
  $('birthday').textContent = new Date(date).toLocaleDateString('ja-JP',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
  $('birthday').parentElement.hidden = false;
}
function log(text,mode='') {
  const row = document.createElement('div'), stamp = document.createElement('time');
  row.className = 'entry ' + mode;
  stamp.textContent = new Date().toLocaleTimeString('ja-JP',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const message = document.createElement('span');
  message.textContent = text;
  row.append(stamp,message);
  $('lines').append(row);
  if ($('lines').childElementCount>5) $('lines').firstElementChild.remove();
}
function state(text,mode='') {
  $('state').textContent = text;
  $('state').dataset.mode = mode;
}
function draw(chars,n) {
  const byte=new Uint8Array(1);
  return Array.from({length:n},()=>{
    do {crypto.getRandomValues(byte);} while (byte[0]>=256-256%chars.length);
    return chars[byte[0]%chars.length];
  }).join('');
}
let started=0, checking=false, done=false, last=0;
const letters='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
function generate(){
  $('username').value=draw(letters,9)+draw('0123456789',5);
  do { $('secret').value=draw(letters+'23456789',20); }
  while(!/[A-Z]/.test($('secret').value)||!/[a-z]/.test($('secret').value)||!/[0-9]/.test($('secret').value));
  hide();
  $('lines').replaceChildren();
  log('ユーザー名とパスワードを生成しました。');
}
function hide(){ $('secret').type='password'; $('reveal').textContent='表示'; }
$('reroll').onclick=generate;
$('reveal').onclick=()=>{
  if ($('secret').type==='text') return hide();
  $('secret').type='text'; $('reveal').textContent='隠す';
};
for(const button of document.querySelectorAll('[data-copy]')) {
  button.onclick=async()=>{
    const input=$(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(input.value);
      button.textContent='完了';
      setTimeout(()=>button.textContent='コピー',1400);
    } catch {
      if(input.type==='password') $('reveal').click();
      input.select(); log('選択した文字を手動でコピーしてください。');
    }
  };
}
function target(){
  const raw=$('target').value.trim();
  const match=raw.match(/^(?:https:\/\/www\.roblox\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?users\/([1-9]\d{0,15})\/profile\/?(?:[?#].*)?|([1-9]\d{0,15}))$/i);
  const id=match?.[1]||match?.[2];
  $('profile').hidden=!id;
  $('profile').removeAttribute('href');
  if(id) $('profile').href='https://www.roblox.com/ja/users/'+id+'/profile';
  $('targethelp').textContent=id?'フォロー先 ID  '+id:raw?'正しいユーザーIDか公式プロフィールURLを入力してください。':'';
  $('target').setAttribute('aria-invalid',String(Boolean(raw && !id)));
}
$('target').addEventListener('input',target);
$('create').addEventListener('click',()=>{
  if (started) return;
  started=Date.now();
  $('reroll').disabled=true;
  $('check').hidden=false;
  state('登録待ち');
  log('公式サイトで新規登録を完了してください。');
});
async function check(){
  if (!started || done || checking || document.hidden || Date.now()-last<2000) return;
  checking=true; last=Date.now(); $('check').disabled=true;
  state('確認中','working');
  try {
    const r=await fetch('/check',{method:'POST',headers:{'Content-Type':'application/json','X-Rollkit':'check'},
      body:JSON.stringify({name:$('username').value}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(16000)});
    const info=await r.json();
    if (r.ok && info.status==='found' && Number.isSafeInteger(info.id) && info.id>0 &&
        Number.isFinite(info.created) && info.created>=started-2000 && info.created<=info.now+2000) {
      done=true;
      state('確認済み','created'); log('作成完了','created');
      $('check').hidden=true;
      $('create').href='https://www.roblox.com/ja/users/'+info.id+'/profile';
      $('create').textContent='作成したプロフィールを開く ↗';
    } else if(info.status==='pending'||info.status==='found'){
      state('未確認'); log('新しいアカウントはまだ確認できません。登録後に再確認してください。');
    } else throw Error();
  } catch {
    state('確認できません','error');
    log('Robloxの公開情報を取得できませんでした。時間をおいて再確認してください。','error');
  } finally {checking=false; setTimeout(()=>$('check').disabled=false,2000);}
}
$('check').onclick=check;
document.addEventListener('visibilitychange',()=>{if(document.hidden) hide(); else check();});
window.addEventListener('focus',()=>{if(started && Date.now()-started>2000) check();});
window.addEventListener('pagehide',()=>{ $('username').value=''; $('secret').value=''; $('target').value=''; });
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
generate();target();
