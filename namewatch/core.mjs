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
