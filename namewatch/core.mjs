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

// Generate a small set of ideas locally. No availability checks or network calls.
export function suggestions(kind, symbols = false, previous = []) {
  if (!['5L','4L','5C','4C','5N'].includes(kind)) throw new RangeError('Unknown format');
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const pick = set => set[Math.floor(Math.random()*set.length)];
  const count = Number(kind[0]);
  const seen = new Set(previous);
  const result = [];
  while (result.length < 6) {
    let letters = [];
    if (kind[1] === 'C') {
      letters.push(pick(chars),pick(digits));
      if (symbols) letters.push(pick('._'));
      while (letters.length < count) letters.push(pick(chars + digits));
      for(let i = count - 1; i > 0; i--) {
        const j = Math.floor(Math.random()*(i+1));
        [letters[i],letters[j]] = [letters[j],letters[i]];
      }
    } else {
      const alphabet = kind[1] === 'L' ? chars : digits;
      letters = Array.from({length:count},()=>pick(alphabet));
    }
    const name = letters.join('');
    if (!seen.has(name)) {
      seen.add(name);
      result.push(name);
    }
  }
  return result;
}
