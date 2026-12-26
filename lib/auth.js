import crypto from 'node:crypto';
import { saveDb } from './store';
import { serverBasePath } from './basePath';

export const COOKIE_NAME = 'auvd_session';
export const SESSION_TTL = 14 * 24 * 60 * 60 * 1000;
export const SESSION_RENEW_AFTER = 24 * 60 * 60 * 1000;
const ACTIVITY_TOUCH_MS = 5 * 60 * 1000;

export function parseUserAgent(ua) {
  const s = String(ua || '');
  if (!s) return 'Браузер';
  let browser = 'Браузер';
  if (/YaBrowser/i.test(s)) browser = 'Яндекс';
  else if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(s)) browser = 'Opera';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Chrome\//i.test(s)) browser = 'Chrome';
  else if (/Safari\//i.test(s)) browser = 'Safari';
  let os = '';
  if (/Windows/i.test(s)) os = 'Windows';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';
  return (os ? `${browser} · ${os}` : browser).slice(0, 64);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const calc = crypto.scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, 'hex');
  if (orig.length !== calc.length) return false;
  return crypto.timingSafeEqual(orig, calc);
}

export function isHttpsRequest(request) {
  if (process.env.COOKIE_SECURE === '1') return true;
  if (process.env.COOKIE_SECURE === '0') return false;
  const proto = request?.headers?.get('x-forwarded-proto') || '';
  if (proto.split(',')[0].trim().toLowerCase() === 'https') return true;
  const url = String(request?.url || '');
  return url.toLowerCase().startsWith('https:');
}

export function cookieOptions(request, maxAge = 60 * 60 * 24 * 14) {
  const bp = serverBasePath();
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: bp || '/',
    maxAge,
  };
}

export function createSession(db, userId, request = null) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const ua = request ? parseUserAgent(request.headers?.get('user-agent')) : '';
  db.sessions = (db.sessions || []).filter(s => s.expiresAt > now);
  db.sessions.push({
    token: hashToken(token),
    userId,
    ua,
    expiresAt: now + SESSION_TTL,
    createdAt: now,
    lastSeenAt: now,
  });
  saveDb(db);
  return token;
}

export function applySlidingSession(db, request, response) {
  const token = request.cookies?.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const hashed = hashToken(token);
  const now = Date.now();
  const session = (db.sessions || []).find(s => s.token === hashed && s.expiresAt > now);
  if (!session) return false;
  if (session.expiresAt - now < SESSION_TTL - SESSION_RENEW_AFTER) {
    session.expiresAt = now + SESSION_TTL;
    session.lastSeenAt = now;
    if (!session.ua) session.ua = parseUserAgent(request.headers?.get('user-agent'));
    try { saveDb(db); } catch {}
    response.cookies.set(COOKIE_NAME, token, cookieOptions(request));
    return true;
  }
  return false;
}

export function listUserSessions(db, userId, currentToken = '') {
  if (!userId) return [];
  const now = Date.now();
  const curHash = currentToken ? hashToken(currentToken) : '';
  return (db.sessions || [])
    .filter(s => s.userId === userId && s.expiresAt > now)
    .map(s => ({
      id: String(s.token || '').slice(0, 12),
      ua: s.ua || 'Браузер',
      createdAt: s.createdAt || 0,
      lastSeenAt: s.lastSeenAt || s.createdAt || 0,
      expiresAt: s.expiresAt || 0,
      current: Boolean(curHash && s.token === curHash),
    }))
    .sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
}

export function revokeOtherSessions(db, userId, currentToken) {
  const curHash = currentToken ? hashToken(currentToken) : '';
  const before = (db.sessions || []).length;
  db.sessions = (db.sessions || []).filter(s => s.userId !== userId || (curHash && s.token === curHash));
  const removed = before - db.sessions.length;
  if (removed > 0) saveDb(db);
  return removed;
}

export function destroySession(db, token) {
  if (!token) return;
  const hashed = hashToken(token);
  db.sessions = (db.sessions || []).filter(s => s.token !== hashed);
  saveDb(db);
}

export function getSessionUser(db, request, { touch = true } = {}) {
  const token = request.cookies?.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const hashed = hashToken(token);
  const now = Date.now();
  const session = (db.sessions || []).find(s => s.token === hashed && s.expiresAt > now);
  if (!session) return null;
  const user = (db.users || []).find(u => u.id === session.userId) || null;
  if (user?.archived) return null;
  if (user && touch && now - (user.lastActiveAt || 0) > ACTIVITY_TOUCH_MS) {
    user.lastActiveAt = now;
    try { saveDb(db); } catch {}
  }
  return user;
}

export function publicMember(user) {
  if (!user) return null;
  return {
    id: user.id,
    login: user.login || user.email || '',
    email: user.email || '',
    name: user.name,
    role: user.role,
    rank: user.rank || '',
    department: user.department || '',
    characterName: user.characterName || '',
    staticId: user.staticId || '',
    avatarData: user.avatarData || '',
    archived: Boolean(user.archived),
    course: user.course || (user.role === 'cadet2' ? 2 : user.role === 'cadet1' ? 1 : 0),
    tourSeen: user.tourSeen || '',
    createdAt: user.createdAt || 0,
    lastActiveAt: user.lastActiveAt || user.createdAt || 0,
  };
}

export function uid() {
  return crypto.randomUUID();
}
