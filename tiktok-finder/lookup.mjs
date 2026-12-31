const headers = {
  'User-Agent': 'Mozilla/5.0 (compatible; TikTokIdFinder/1.0; +https://github.com/kkun40293-gif/scaling-doodle/tree/tiktok-finder)',
  'Accept-Language': 'ja,en;q=0.8'
};

// Returns TikTok's user-detail statusCode, or null when the page has no readable data.
export function parseProfile(html, name) {
  const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return null;
  try {
    const detail = JSON.parse(match[1]).__DEFAULT_SCOPE__['webapp.user-detail'];
    if (detail.statusCode === 0) {
      return detail.userInfo?.user?.uniqueId?.toLowerCase() === name ? 0 : null;
    }
    return detail.statusCode;
  } catch { return null; }
}

async function get(url, request) {
  return request(url, { headers, signal: AbortSignal.timeout(10000) });
}

// status: taken | candidate | blocked | unknown
export async function lookup(name, request = fetch) {
  try {
    // Official oEmbed endpoint: a creator card means the name is in use.
    const embed = await get('https://www.tiktok.com/oembed?url=' + encodeURIComponent('https://www.tiktok.com/@' + name), request);
    if (embed.status === 429) return { status: 'blocked', detail: 'oembed 429' };
    const card = embed.status === 200 ? await embed.json().catch(() => null) : null;
    if (card?.author_url?.toLowerCase().endsWith('/@' + name)) return { status: 'taken', detail: 'oembed' };

    const page = await get('https://www.tiktok.com/@' + name, request);
    if (page.status === 403 || page.status === 429) return { status: 'blocked', detail: 'page ' + page.status };
    const code = parseProfile(await page.text(), name);
    const detail = `oembed ${embed.status}, page ${page.status}, code ${code}`;
    if (code === 0 || code === 10222) return { status: 'taken', detail };
    // Candidate only when both sources agree that nothing is there.
    if (code === 10221 && embed.status !== 200) return { status: 'candidate', detail };
    return { status: 'unknown', detail };
  } catch (error) {
    return { status: 'unknown', detail: error.name };
  }
}
