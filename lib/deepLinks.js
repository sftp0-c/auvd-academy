import { withBase } from './basePath';

/**
 * Builds a relative deep link (with basePath) for the portal.
 * Example: buildDeepPath({ tab: 'cheat', id: '1:37.1' }) -> '/academy?tab=cheat&id=1%3A37.1'
 */
export function buildDeepPath(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  const root = withBase('/');
  return qs ? `${root}?${qs}` : root;
}

/**
 * Builds a full absolute URL (browser only). Falls back to relative path on SSR.
 */
export function buildDeepUrl(params = {}) {
  const rel = buildDeepPath(params);
  if (typeof window === 'undefined') return rel;
  return `${window.location.origin}${rel}`;
}

export async function copyDeepLink(params = {}) {
  if (typeof window === 'undefined' || !navigator?.clipboard) return false;
  try {
    await navigator.clipboard.writeText(buildDeepUrl(params));
    return true;
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\//i.test(url.trim());
}
