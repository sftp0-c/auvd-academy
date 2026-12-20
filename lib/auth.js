import crypto from 'node:crypto';
import { saveDb } from './store';
import { serverBasePath } from './basePath';

export const COOKIE_NAME = 'auvd_session';
export const SESSION_TTL = 14 * 24 * 60 * 60 * 1000;
const ACTIVITY_TOUCH_MS = 5 * 60 * 1000;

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

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.sessions = (db.sessions || []).filter(s => s.expiresAt > now);
  db.sessions.push({ token: hashToken(token), userId, expiresAt: now + SESSION_TTL, createdAt: now });
  saveDb(db);
  return token;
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
    createdAt: user.createdAt || 0,
    lastActiveAt: user.lastActiveAt || user.createdAt || 0,
  };
}

export function uid() {
  return crypto.randomUUID();
}
