import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import {
  COOKIE_NAME, hashPassword, verifyPassword, createSession, destroySession,
  uid, publicMember, cookieOptions, isHttpsRequest, getSessionUser, revokeOtherSessions,
} from '@/lib/auth';
import { getClientIp, checkRateLimit, resetRateLimit } from '@/lib/rateLimit';
import { serverBasePath } from '@/lib/basePath';

function normLogin(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function GET() {
  const db = getDb();
  const inviteRequired = (db.users || []).length > 0 && Boolean(String(db.settings?.inviteCode || '').trim());
  return NextResponse.json({ inviteRequired }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }

  const db = getDb();
  const action = body.action;
  const ip = getClientIp(request);

  if (action === 'logout') {
    const token = request.cookies?.get(COOKIE_NAME)?.value;
    destroySession(db, token);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_NAME, '', cookieOptions(request, 0));
    if (serverBasePath()) {
      res.cookies.set(COOKIE_NAME, '', { httpOnly: true, sameSite: 'lax', secure: isHttpsRequest(request), path: '/', maxAge: 0 });
    }
    return res;
  }

  if (action === 'register') {
    const rl = checkRateLimit(`reg:${ip}`, { windowMs: 15 * 60_000, max: 10 });
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Слишком много попыток регистрации. Повторите через ${rl.retryAfterSec} сек.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const expectedInvite = String(db.settings?.inviteCode || '').trim();
    if (expectedInvite && (db.users || []).length > 0) {
      const provided = String(body.inviteCode || '').trim();
      if (provided !== expectedInvite) {
        return NextResponse.json({ error: 'Неверный или отсутствующий инвайт-код' }, { status: 403 });
      }
    }

    const login = normLogin(body.login || body.nick || body.name);
    const password = String(body.password || '');
    const staticId = String(body.staticId || '').trim();

    if (login.length < 2 || login.length > 40) {
      return NextResponse.json({ error: 'Ник должен содержать от 2 до 40 символов' }, { status: 400 });
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json({ error: 'Пароль должен содержать от 6 до 128 символов' }, { status: 400 });
    }
    if (!/^\d{3}-\d{3}$/.test(staticId)) {
      return NextResponse.json({ error: 'Статик должен быть в формате 478-975' }, { status: 400 });
    }

    const existing = (db.users || []).find(u => normLogin(u.login || u.email) === login);
    if (existing) {
      return NextResponse.json({ error: 'Такой ник уже занят' }, { status: 409 });
    }

    const now = Date.now();
    const user = {
      id: uid(),
      login,
      email: '',
      name: login,
      staticId,
      passwordHash: hashPassword(password),
      role: db.users.length === 0 ? 'admin' : (['cadet1', 'cadet2'].includes(body.role) ? body.role : 'cadet'),
      course: ['cadet1', 'cadet2'].includes(body.role) ? Number(String(body.role).slice(-1)) : 0,
      rank: 'Курсант',
      department: 'АУВД',
      characterName: '',
      avatarData: '',
      createdAt: now,
      lastActiveAt: now,
    };
    db.users.push(user);
    saveDb(db);
    const token = createSession(db, user.id, request);
    const res = NextResponse.json({ ok: true, message: 'Аккаунт создан', member: publicMember(user) }, { status: 201 });
    res.cookies.set(COOKIE_NAME, token, cookieOptions(request));
    return res;
  }

  if (action === 'login') {
    const login = normLogin(body.login || body.nick || body.email || body.name);
    const password = String(body.password || '');

    const rlIp = checkRateLimit(`login:${ip}`, { windowMs: 15 * 60_000, max: 30 });
    if (!rlIp.ok) {
      return NextResponse.json(
        { error: `Слишком много попыток входа. Повторите через ${rlIp.retryAfterSec} сек.` },
        { status: 429, headers: { 'Retry-After': String(rlIp.retryAfterSec) } }
      );
    }
    const rlAcct = checkRateLimit(`login:${ip}:${login}`, { windowMs: 15 * 60_000, max: 10 });
    if (!rlAcct.ok) {
      return NextResponse.json(
        { error: `Слишком много неудачных попыток для этого аккаунта. Повторите через ${rlAcct.retryAfterSec} сек.` },
        { status: 429, headers: { 'Retry-After': String(rlAcct.retryAfterSec) } }
      );
    }

    const user = (db.users || []).find(u => normLogin(u.login || u.email) === login);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Неверный ник или пароль' }, { status: 401 });
    }
    if (user.archived) {
      return NextResponse.json({ error: 'Аккаунт находится в архиве. Обратитесь к руководству.' }, { status: 403 });
    }

    resetRateLimit(`login:${ip}:${login}`);
    user.lastActiveAt = Date.now();
    saveDb(db);
    const token = createSession(db, user.id, request);
    const res = NextResponse.json({ ok: true, message: 'Выполнен вход', member: publicMember(user) });
    res.cookies.set(COOKIE_NAME, token, cookieOptions(request));
    return res;
  }

  if (action === 'password:change') {
    const user = getSessionUser(db, request, { touch: false });
    if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
    const rl = checkRateLimit(`pw:${user.id}`, { windowMs: 15 * 60_000, max: 10 });
    if (!rl.ok) {
      return NextResponse.json({ error: `Слишком много попыток. Повторите через ${rl.retryAfterSec} сек.` }, { status: 429 });
    }
    const current = String(body.currentPassword || '');
    const nextPw = String(body.newPassword || '');
    if (!verifyPassword(current, user.passwordHash)) {
      return NextResponse.json({ error: 'Текущий пароль указан неверно' }, { status: 400 });
    }
    if (nextPw.length < 6 || nextPw.length > 128) {
      return NextResponse.json({ error: 'Новый пароль должен содержать от 6 до 128 символов' }, { status: 400 });
    }
    if (nextPw === current) {
      return NextResponse.json({ error: 'Новый пароль должен отличаться от текущего' }, { status: 400 });
    }
    user.passwordHash = hashPassword(nextPw);
    db.sessions = (db.sessions || []).filter(s => s.userId !== user.id);
    const token = createSession(db, user.id, request);
    const res = NextResponse.json({ ok: true, message: 'Пароль обновлён. Остальные сессии завершены.' });
    res.cookies.set(COOKIE_NAME, token, cookieOptions(request));
    return res;
  }

  if (action === 'sessions:revoke-others') {
    const user = getSessionUser(db, request, { touch: false });
    if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
    const currentToken = request.cookies?.get(COOKIE_NAME)?.value || '';
    const removed = revokeOtherSessions(db, user.id, currentToken);
    return NextResponse.json({
      ok: true,
      removed,
      message: removed > 0 ? `Завершено других сессий: ${removed}` : 'Других активных сессий нет',
    });
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}
