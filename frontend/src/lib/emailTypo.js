const DOMAINS = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.it', 'outlook.com', 'outlook.it', 'live.com', 'live.it', 'yahoo.com', 'yahoo.it',
  'icloud.com', 'me.com', 'libero.it', 'virgilio.it', 'alice.it', 'tiscali.it', 'tim.it', 'fastwebnet.it', 'email.it', 'protonmail.com', 'proton.me', 'msn.com'];
// Real domains close to the ones above: never "corrected".
const KNOWN = new Set([...DOMAINS, 'gmx.com', 'gmx.it', 'gmx.de', 'gmx.net', 'tin.it', 'live.ie', 'live.fr', 'live.de', 'aol.com', 'aol.it', 'mail.com',
  'yahoo.fr', 'yahoo.de', 'yahoo.es', 'hotmail.fr', 'hotmail.de', 'hotmail.es', 'outlook.fr', 'outlook.de', 'libero.com', 'mac.com', 'pec.it']);

const dist = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
};

// "mario@gmai.com" → "mario@gmail.com"; null when the domain is known or nothing is close.
export const suggestEmail = (email) => {
  const at = (email || '').trim().lastIndexOf('@');
  if (at < 1) return null;
  const local = email.trim().slice(0, at);
  const domain = email.trim().slice(at + 1).toLowerCase();
  if (!domain || KNOWN.has(domain)) return null;
  const max = domain.length <= 6 ? 1 : 2;
  let best = null;
  DOMAINS.forEach((d) => {
    const n = dist(domain, d);
    if (n <= max && (!best || n < best.n)) best = { d, n };
  });
  return best ? `${local}@${best.d}` : null;
};
