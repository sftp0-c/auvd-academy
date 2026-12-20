import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { COOKIE_NAME, hashPassword, verifyPassword, createSession, destroySession, uid, publicMember } from '@/lib/auth';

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

  if (action === 'register' || action === 'login') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Укажите корректную электронную почту' }, { status: 400 });
    }
    if (password.length < 10 || password.length > 128) {
      return NextResponse.json({ error: 'Пароль должен содержать от 10 до 128 символов' }, { status: 400 });
    }

    const existing = db.users.find(u => u.email === email);

    if (action === 'register') {
      if (name.length < 2 || name.length > 80) {
        return NextResponse.json({ error: 'Укажите имя (от 2 до 80 символов)' }, { status: 400 });
      }
      if (existing) {
        return NextResponse.json({ error: 'Аккаунт с этой почтой уже существует' }, { status: 409 });
      }
      const user = {
        id: uid(),
        email,
        name,
        passwordHash: hashPassword(password),
        role: db.users.length === 0 ? 'admin' : 'cadet',
        rank: 'Курсант',
        department: 'АУВД',
        characterName: '',
        staticId: '',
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

    // login
    if (!existing || !verifyPassword(password, existing.passwordHash)) {
      return NextResponse.json({ error: 'Неверная почта или пароль' }, { status: 401 });
    }
    const token = createSession(db, existing.id);
    const res = NextResponse.json({ ok: true, message: 'Выполнен вход', member: publicMember(existing) });
    res.cookies.set(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 14 });
    return res;
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}
