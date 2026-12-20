import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { COOKIE_NAME, hashPassword, verifyPassword, createSession, destroySession, uid, publicMember } from '@/lib/auth';

function normLogin(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function POST(request) {
  const db = getDb();
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }

  const action = body.action;

  if (action === 'logout') {
    const token = request.cookies?.get(COOKIE_NAME)?.value;
    destroySession(db, token);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_NAME, '', { path: '/', maxAge: 0 });
    return res;
  }

  if (action === 'register') {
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

    const user = {
      id: uid(),
      login,
      email: '',
      name: login,
      staticId,
      passwordHash: hashPassword(password),
      role: db.users.length === 0 ? 'admin' : 'cadet',
      rank: 'Курсант',
      department: 'АУВД',
      characterName: '',
      avatarData: '',
      createdAt: Date.now(),
    };
    db.users.push(user);
    saveDb(db);
    const token = createSession(db, user.id);
    const res = NextResponse.json({ ok: true, message: 'Аккаунт создан', member: publicMember(user) }, { status: 201 });
    res.cookies.set(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 14 });
    return res;
  }

  if (action === 'login') {
    const login = normLogin(body.login || body.nick || body.email || body.name);
    const password = String(body.password || '');

    const user = (db.users || []).find(u => normLogin(u.login || u.email) === login);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Неверный ник или пароль' }, { status: 401 });
    }
    const token = createSession(db, user.id);
    const res = NextResponse.json({ ok: true, message: 'Выполнен вход', member: publicMember(user) });
    res.cookies.set(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 14 });
    return res;
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}
