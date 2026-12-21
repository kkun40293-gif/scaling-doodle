import {normalize, webhookURL, notify, suggestions} from './core.mjs';

const el = id => document.getElementById(id);
const handle = el('handle'), hook = el('hook'), interval = el('interval');
const start = el('start'), stop = el('stop'), test = el('test');
const clock = ms => new Date(ms).toLocaleTimeString('ja-JP',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const due = ms => (new Date(ms).toDateString() === new Date().toDateString() ? '' : '翌日 ') + clock(ms);
let active, testing = false, sending = false;
function controls() {
  start.hidden = !!active;
  start.disabled = testing;
  stop.hidden = !active;
  stop.disabled = sending;
  for (const input of [handle,hook,interval,el('picker')]) input.disabled = !!active || testing;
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
    window.clearTimeout(active.timer);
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
let kind = '5L', choices = [], selected = '';
const formats = el('picker').querySelectorAll('[data-kind]');
function highlight() {
  for (const button of el('ideas').children) {
    button.setAttribute('aria-pressed', String(button.textContent === selected));
  }
}
function refreshIdeas() {
  if (active || testing) return;
  if (selected) {
    handle.value = '';
    selected = '';
    reset();
  }
  const mixed = kind[1] === 'C';
  el('symbolOption').hidden = !mixed;
  const symbols = mixed && el('symbols').checked;
  el('kindNote').textContent = ({L:'英字',N:'数字',C:symbols?'英数字＋記号':'英数字'})[kind[1]] + kind[0] + '文字';
  for (const button of formats) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
  choices = suggestions(kind, symbols, choices);
  el('ideas').replaceChildren(...choices.map(name => {
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = name;
    item.onclick = () => {
      if (active || testing) return;
      selected = name;
      handle.value = name;
      highlight();
      reset();
      el('detail').textContent = '@' + name + ' を選択しました。開始すると空きを確認します。';
    };
    return item;
  }));
  highlight();
}
for (const button of formats) button.onclick = () => {
  if (active || testing || kind === button.dataset.kind) return;
  kind = button.dataset.kind;
  refreshIdeas();
};
el('symbols').onchange = refreshIdeas;
el('shuffle').onclick = refreshIdeas;
handle.oninput = () => {selected = ''; highlight(); reset();};
refreshIdeas();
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
    announce('testResult','Discordがテスト通知を受け付けました。');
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
  const badge = again ? (limited ? '再開待ち' : '定期確認中') : taken ? '完了' : '停止中';
  const delay = Math.max(job.interval, limited && validRetry ? retry * 1000 + 1000 : 0);
  if (taken) render('taken',badge,'空きなし',name + ' は現在利用できません。');
  else if (limited) {
    const info = again ? due(now + delay) + ' に自動で再確認します。タブを開いたままにしてください。'
      : validRetry ? due(now + delay) + ' 以降にもう一度お試しください。'
      : '時間をおいてから再度お試しください。';
    render('limited',badge,'照会回数の制限中',info);
  }
  else {
    const detail = {offline:'通信できませんでした。ネットワークを確認してください。',invalid:'Discordがこの名前を受け付けませんでした。',blocked:'Discordが照会を制限したため、チェックを停止しました。'}[data?.status];
    render('unknown',badge,'判定できません',detail || 'Discordから明確な結果を取得できず、停止しました。');
  }
  if (!again) return finish();
  el('next').textContent = due(now+delay);
  job.timer = window.setTimeout(()=>check(job),delay);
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
