import {normalize, webhookURL, notify} from './core.mjs';

const el = id => document.getElementById(id);
const handle = el('handle'), hook = el('hook'), interval = el('interval');
const start = el('start'), stop = el('stop'), test = el('test');
const clock = ms => new Date(ms).toLocaleTimeString('ja-JP',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
let active, testing = false, sending = false;
function controls() {
  start.hidden = !!active;
  start.disabled = testing;
  stop.hidden = !active;
  stop.disabled = sending;
  for (const input of [handle,hook,interval]) input.disabled = !!active || testing;
  test.disabled = !!active || testing || !hook.value.trim();
  el('result').dataset.running = String(!!active && !sending);
  el('startText').textContent = +interval.value ? 'チェックを開始' : '今すぐチェック';
  el('modeHint').textContent = +interval.value ? 'このタブを開いている間、空きが出るまで確認します。' : '1回だけ確認します。空きがあれば通知できます。';
}
function render(state, badge, title, description) {
  el('result').dataset.state = state;
  el('badge').textContent = badge;
  el('status').textContent = title;
  el('detail').textContent = description;
}
function announce(id, text, failed = false) {
  el(id).textContent = text;
  el(id).classList.toggle('fail', failed);
}
function finish() {
  if (active) {
    clearTimeout(active.timer);
    active.controller.abort();
    active = null;
  }
  sending = false;
  el('next').textContent = '—';
  controls();
}
function reset() {
  el('length').textContent = handle.value.trim().replace(/^@/,'').length + ' / 32';
  el('error').textContent = '';
  el('last').textContent = '—';
  announce('delivery','');
  render('idle','未開始','待機中','確認したいユーザー名を入力してください。');
}
handle.oninput = reset;
interval.onchange = controls;
hook.oninput = () => { announce('testResult',''); el('error').textContent = ''; controls(); };
el('help').onclick = () => el('guide').showModal();
el('closeHelp').onclick = () => el('guide').close();
function invalid(input, text) {
  el('error').textContent = text;
  input.focus();
}
const invalidURL = 'DiscordのWebhook URLを https://discord.com/api/webhooks/ から入力してください。';
test.onclick = async () => {
  if (testing || active) return;
  const url = webhookURL(hook.value);
  if (!url) return invalid(hook,invalidURL);
  testing = true;
  controls();
  announce('testResult','テスト送信中…');
  try {
    await notify(url, '');
    announce('testResult','テスト通知が届きました。');
  } catch { announce('testResult','送信を確認できません。URLとチャンネルを確認してください。',true); }
  testing = false;
  controls();
};

async function check(job) {
  if (active !== job) return;
  el('next').textContent = '—';
  render('checking','照会中','チェック中…','@' + job.name);
  let data;
  try {
    const response = await fetch('/check', {
      method:'POST', headers:{'Content-Type':'application/json'}, redirect:'error',
      credentials:'omit', body:JSON.stringify({username:job.name}),
      signal:AbortSignal.any([job.controller.signal,AbortSignal.timeout(90000)])
    });
    data = await response.json();
    if (!response.ok && data.status !== 'limited') data = {status:'unknown'};
  } catch { data = {status:'offline'}; }
  if (active !== job) return;
  const now = Date.now();
  el('last').textContent = clock(now);
  const name = '@' + job.name;
  if (data?.status === 'available') {
    render('available','完了','空きあり',name + ' は登録可能と判定されました。取得はDiscordで行ってください。');
    if (job.url) {
      sending = true;
      controls();
      announce('delivery','通知を送信中…');
      try {
        await notify(job.url, job.name);
        announce('delivery','Webhook通知を送信しました。');
      } catch { announce('delivery','通知の到達を確認できません。送信先を確認してください。',true); }
    }
    return finish();
  }
  const limited = data?.status === 'limited';
  const taken = data?.status === 'taken';
  const offline = data?.status === 'offline';
  const retry = Number(data?.retry);
  const validRetry = retry > 0 && retry <= 86400;
  const again = job.interval && (taken || offline || (limited && validRetry));
  const badge = again ? '定期確認中' : taken ? '完了' : '停止中';
  if (taken) render('taken',badge,'空きなし',name + ' は現在利用できません。');
  else if (limited) render('limited',badge,'確認回数の制限中',validRetry ? 'あと約' + Math.ceil(retry) + '秒は照会できません。' : '時間をおいてから再度お試しください。');
  else {
    const detail = {offline:'通信できませんでした。ネットワークを確認してください。',invalid:'Discordがこの名前を受け付けませんでした。',blocked:'Discordが照会を制限したため、チェックを停止しました。'}[data?.status];
    render('unknown',badge,'判定できません',detail || 'Discordから明確な結果を取得できず、停止しました。');
  }
  if (!again) return finish();
  const delay = Math.max(job.interval, limited ? retry * 1000 + 1000 : 0);
  el('next').textContent = clock(now+delay);
  job.timer = setTimeout(()=>check(job),delay);
}

el('form').onsubmit = event => {
  event.preventDefault();
  if (active || testing) return;
  const name = normalize(handle.value);
  if (!name) return invalid(handle,'半角英数字・「.」「_」で2〜32文字にしてください。「..」は使えません。');
  const url = webhookURL(hook.value);
  if (hook.value.trim() && !url) return invalid(hook, invalidURL);
  handle.value = name;
  reset();
  active = {name,url,interval:+interval.value*60000,controller:new AbortController()};
  controls();
  check(active);
  if (matchMedia('(max-width:820px)').matches) {
    handle.blur(); hook.blur();
    el('result').scrollIntoView({block:'nearest'});
  }
};
stop.onclick = () => {
  if (sending || !active) return;
  finish();
  render('idle','停止中','停止しました','再開するにはもう一度チェックを開始してください。');
};
window.addEventListener('pagehide',()=>{stop.onclick();hook.value='';controls();});
controls();
