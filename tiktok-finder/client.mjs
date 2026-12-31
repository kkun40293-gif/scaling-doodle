import { normalize, generate } from './core.mjs';

const $ = id => document.getElementById(id);
const labels = { candidate: '空き候補', taken: '使用中', unknown: '判定不能', blocked: 'TikTok側で制限', invalid: '形式エラー' };
const found = [];
let running = false;

const sleep = seconds => new Promise(done => setTimeout(done, seconds * 1000));
const say = text => { $('status').textContent = text; };

function row(list, name, status) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = 'https://www.tiktok.com/@' + encodeURIComponent(name);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = '@' + name;
  const label = document.createElement('span');
  label.className = status;
  label.textContent = labels[status];
  item.append(link, label);
  list.prepend(item);
}

$('make').onclick = () => {
  const names = new Set();
  while (names.size < 20) names.add(generate(Number($('length').value), $('kind').value));
  $('names').value = [...names].join('\n');
};

$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(found.join('\n')); say(found.length + '件コピーしました'); }
  catch { say('コピーできませんでした'); }
};

$('stop').onclick = () => { running = false; say('停止します…'); };

$('start').onclick = async () => {
  const queue = [...new Set($('names').value.split(/[\s,、]+/).filter(Boolean))].slice(0, 50);
  if (!queue.length) return say('IDを入力するか、生成してください');
  running = true;
  $('start').disabled = true;
  $('stop').disabled = false;
  let done = 0;
  let message = '';
  while (running && queue.length) {
    const name = normalize(queue[0]);
    if (!name) { row($('all'), queue.shift(), 'invalid'); continue; }
    say(`確認中 ${done + 1}件目（残り${queue.length}件）`);
    let data;
    try { data = await (await fetch('/check?name=' + encodeURIComponent(name))).json(); }
    catch { message = 'サーバーに接続できません'; break; }
    if (data.status === 'wait') {
      for (let left = data.retry; running && left > 0; left--) { say(`待機中 ${left}秒`); await sleep(1); }
      continue;
    }
    queue.shift();
    done++;
    row($('all'), name, data.status);
    if (data.status === 'candidate' && !found.includes(name)) { found.push(name); row($('found'), name, 'candidate'); }
    if (data.status === 'blocked') { message = 'TikTokに制限されたので停止しました。時間をおいてください'; break; }
  }
  running = false;
  $('start').disabled = false;
  $('stop').disabled = true;
  say(message || `終了：${done}件確認、空き候補は累計${found.length}件`);
};
