export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');

export function withBase(p) {
  if (!p) return BASE_PATH || '/';
  const s = String(p);
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(s)) return s;
  const clean = s.startsWith('/') ? s : '/' + s;
  if (!BASE_PATH) return clean;
  if (clean === BASE_PATH || clean.startsWith(BASE_PATH + '/')) return clean;
  return BASE_PATH + clean;
}

export function apiFetch(p, init) {
  return fetch(withBase(p), init);
}

export function serverBasePath() {
  return (process.env.BASE_PATH || process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
}
