const base = 'https://users.roblox.com/v1/';
export async function lookup(name, send = fetch) {
  const opts = { credentials:'omit', redirect:'error', signal:AbortSignal.timeout(10000) };
  try {
    const res = await send(base+'usernames/users', {
      ...opts,method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({usernames:[name],excludeBannedUsers:true})
    });
    if (!res.ok) return {status:'unavailable'};
    const {data} = await res.json();
    if (!Array.isArray(data)) return {status:'unavailable'};
    const found = data.find(item=>item.name === name);
    if (!found || !Number.isSafeInteger(found.id) || found.id < 1) return {status:'pending'};
    const profile = await send(base+'users/'+found.id,opts);
    if (!profile.ok) return {status:'unavailable'};
    const user = await profile.json();
    const created = Date.parse(user.created);
    if (user.name !== name || user.id !== found.id || !Number.isFinite(created) || user.isBanned)
      return {status:'unavailable'};
    return {status:'found',id:user.id,created,now:Date.now()};
  } catch { return {status:'unavailable'}; }
}
