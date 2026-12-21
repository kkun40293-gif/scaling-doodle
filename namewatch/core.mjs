export function normalize(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_.]{2,32}$/.test(name) && !name.includes('..') ? name.toLowerCase() : '';
}

// Never accept arbitrary destinations, query parameters, or userinfo.
export function webhookURL(input) {
  const match = input.trim().match(/^https:\/\/discord\.com\/api\/(?:v10\/)?webhooks\/(\d{16,21})\/([a-zA-Z0-9_.-]{30,180})\/?$/);
  return match ? 'https://discord.com/api/v10/webhooks/' + match[1] + '/' + match[2] + '?wait=true' : '';
}

export async function notify(url, name, request = fetch) {
  const message = name ? '🟢 Discordの登録画面で `@' + name + '` が空いています。取得前に再確認してください。'
                       : '🔔 Namewatch のテスト通知です。空きが見つかるとこのチャンネルに届きます。';
  const response = await request(url, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({content:message, allowed_mentions:{parse:[]}}),
    credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok || !(await response.json())?.id) throw Error('unconfirmed');
}

export function maxRun(kind, symbols = false) {
  if (!['5L','4L','5C','4C','5N'].includes(kind)) throw new RangeError('Unknown format');
  // Mixed names reserve a slot for the other character class and optionally a symbol.
  return Number(kind[0]) - (kind[1] === 'C' ? (symbols ? 2 : 1) : 0);
}

// One name per start. Scheduled checks reuse that same name.
export function generateName(kind, symbols = false, run = 0) {
  const limit = maxRun(kind, symbols);
  if (![0,2,3,4,5].includes(run) || run > limit) throw new RangeError('Unsupported repeat length');
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const pick = set => set[Math.floor(Math.random()*set.length)];
  const mixed = kind[1] === 'C';
  const alphabet = mixed ? letters + digits : kind[1] === 'L' ? letters : digits;
  const repeat = pick(alphabet);
  const parts = [repeat.repeat(run || 1)];
  let pool = run ? alphabet.replace(repeat,'') : alphabet;
  const add = char => {
    parts.push(char);
    if (run) pool = pool.replace(char,'');
  };
  if (mixed) {
    add(pick(letters.includes(repeat) ? digits : letters));
    if (symbols) add(pick('._'));
  }
  const size = Number(kind[0]) - (run || 1) + 1;
  while (parts.length < size) add(pick(pool));
  // Shuffle the contiguous group as one unit.
  for(let i = parts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [parts[i],parts[j]] = [parts[j],parts[i]];
  }
  return parts.join('');
}
