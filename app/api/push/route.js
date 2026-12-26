import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { pushCountFor, normalizeKeys, ensureVapid } from '@/lib/push';

function err(error, status = 400) { return NextResponse.json({ error }, { status }); }

// GET: публичный ключ VAPID + количество подписок пользователя
export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const keys = ensureVapid(db);
  return NextResponse.json({
    enabled: db.settings?.pushEnabled !== false,
    publicKey: keys?.publicKey || '',
    subscriptions: pushCountFor(db, user.id),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

// POST: сохранить подписку или отписаться
export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action || 'subscribe';

  if (action === 'subscribe') {
    const sub = normalizeKeys(body.subscription);
    if (!sub) return err('Некорректная подписка');
    db.pushSubs = db.pushSubs || [];
    const existing = db.pushSubs.find(s => s.endpoint === sub.endpoint);
    if (existing) {
      existing.userId = user.id;
      existing.keys = sub.keys;
      existing.updatedAt = Date.now();
    } else {
      db.pushSubs.push({ id: 'sub-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), userId: user.id, endpoint: sub.endpoint, keys: sub.keys, createdAt: Date.now(), updatedAt: Date.now() });
    }
    saveDb(db);
    return NextResponse.json({ ok: true, count: pushCountFor(db, user.id), message: 'Уведомления включены' });
  }

  if (action === 'unsubscribe') {
    const endpoint = String(body.endpoint || '');
    const before = (db.pushSubs || []).length;
    db.pushSubs = (db.pushSubs || []).filter(s => !(s.userId === user.id && (!endpoint || s.endpoint === endpoint)));
    saveDb(db);
    return NextResponse.json({ ok: true, removed: before - db.pushSubs.length, message: 'Уведомления отключены' });
  }

  if (action === 'test') {
    const { schedulePush } = await import('@/lib/push');
    schedulePush(db, user.id, 'Академия УВД', 'Тестовое уведомление — пуши работают!', '');
    return NextResponse.json({ ok: true, message: 'Тестовое уведомление отправлено' });
  }

  return err('Неизвестное действие');
}
