const g = globalThis;
const buckets = (g.__auvdRateBuckets ||= new Map());
let lastCleanup = 0;

function cleanup(now) {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [k, list] of buckets.entries()) {
    const alive = list.filter(ts => now - ts < 3_600_000);
    if (alive.length) buckets.set(k, alive);
    else buckets.delete(k);
  }
}

export function getClientIp(request) {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first.slice(0, 64);
  }
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim().slice(0, 64);
  return 'local';
}

export function checkRateLimit(key, { windowMs = 15 * 60_000, max = 20 } = {}) {
  const now = Date.now();
  cleanup(now);
  const prev = buckets.get(key) || [];
  const recent = prev.filter(ts => now - ts < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    return { ok: false, remaining: 0, retryAfterSec };
  }
  recent.push(now);
  buckets.set(key, recent);
  return { ok: true, remaining: max - recent.length, retryAfterSec: 0 };
}

export function resetRateLimit(key) {
  buckets.delete(key);
}
