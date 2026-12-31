// Shared by browser and server.
export function normalize(input) {
  if (typeof input !== 'string') return null;
  const name = input.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_.]{2,24}$/.test(name) && !name.endsWith('.') ? name : null;
}

const letters = 'abcdefghijklmnopqrstuvwxyz';
export function generate(length, kind, random = Math.random) {
  const chars = kind === 'alnum' ? letters + '0123456789' : letters;
  return Array.from({ length }, () => chars[Math.floor(random() * chars.length)]).join('');
}
