import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, publicMember, uid } from '@/lib/auth';
import { isStaff, isAdmin } from '@/lib/access';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';

function ok(message = 'Сохранено') { return NextResponse.json({ ok: true, message }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 2000) { return String(v ?? '').slice(0, max); }

function eventView(db, ev, user) {
  const rsvps = db.eventRsvps || {};
  const mine = (rsvps[ev.id] && rsvps[ev.id][user?.id]) || '';
  const going = Object.values(rsvps[ev.id] || {}).filter(v => v === 'going').length;
  const maybe = Object.values(rsvps[ev.id] || {}).filter(v => v === 'maybe').length;
  return { ...ev, my: mine, going, maybe };
}

function canCreate(role, db) {
  return isStaff(role) || can(role, 'events:edit', db);
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  const role = user?.role || 'guest';
  const events = (db.events || [])
    .filter(ev => ev.published !== false || isStaff(role))
    .sort((a, b) => (a.startsAt || 0) - (b.startsAt || 0))
    .map(ev => eventView(db, ev, user));

  const rsvps = db.eventRsvps || {};
  const members = isStaff(role) ? (db.users || []).map(publicMember) : [];

  // кому что пришло (для панели «Мои ответы»)
  const myRsvps = user ? events.filter(e => e.my).map(e => ({ eventId: e.id, value: e.my })) : [];

  return NextResponse.json({
    events,
    myRsvps,
    canCreate: !!user && canCreate(role, db),
    canEdit: !!user && (isAdmin(role) || can(role, 'events:edit', db) || isStaff(role)),
    staff: isStaff(role),
    members,
    now: Date.now(),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const role = user.role;

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

  /* ---------- СОЗДАНИЕ / РЕДАКТИРОВАНИЕ СОБЫТИЯ ---------- */
  if (action === 'event:save') {
    if (!canCreate(role, db)) return err('Недостаточно прав', 403);
    const title = str(body.title, 160).trim();
    const description = str(body.description, 3000).trim();
    const type = ['сбор', 'построение', 'лекция', 'тренировка', 'аттестация', 'поставка', 'мероприятие', 'другое'].includes(body.type) ? body.type : 'сбор';
    const startsAt = Number(body.startsAt) || 0;
    const durationMin = Math.max(0, Math.min(600, Math.round(Number(body.durationMin) || 0)));
    const place = str(body.place, 160).trim();
    const limit = Math.max(0, Math.min(500, Math.round(Number(body.limit) || 0)));
    const published = body.published !== false;
    if (!title) return err('Укажите название события');
    if (!startsAt) return err('Укажите дату и время начала');

    const data = { title, description, type, startsAt, durationMin, place, limit, published };

    if (body.id) {
      const existing = (db.events || []).find(e => e.id === body.id);
      if (!existing) return err('Событие не найдено', 404);
      if (!isAdmin(role) && existing.createdBy !== user.id && !can(role, 'events:edit', db)) return err('Можно редактировать только свои события', 403);
      Object.assign(existing, data, { updatedAt: Date.now() });
      audit(db, user, 'event:edit', title);
      saveDb(db);
      return ok('Событие обновлено');
    }

    const ev = {
      id: uid(), ...data,
      createdBy: user.id, createdByName: user.characterName || user.name || user.login || '',
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    db.events = db.events || [];
    db.events.push(ev);

    // уведомляем всех о новом сборе/построении
    if (published) {
      const when = new Date(startsAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const targets = (db.users || []).filter(u => !u.archived && (['cadet', 'cadet1', 'cadet2'].includes(u.role) || isStaff(u.role) || u.role === 'leadership'));
      for (const u of targets) {
        if (u.id !== user.id) notify(db, u.id, `Новое событие: ${type}`, `${title} — ${when}${place ? ', ' + place : ''}`, 'events:' + ev.id);
      }
    }
    audit(db, user, 'event:create', title);
    saveDb(db);
    return ok('Событие создано');
  }

  if (action === 'event:delete') {
    const idx = (db.events || []).findIndex(e => e.id === body.id);
    if (idx < 0) return err('Событие не найдено', 404);
    const ev = db.events[idx];
    if (!isAdmin(role) && ev.createdBy !== user.id && !can(role, 'events:edit', db)) return err('Недостаточно прав', 403);
    db.events.splice(idx, 1);
    if (db.eventRsvps) delete db.eventRsvps[ev.id];
    audit(db, user, 'event:delete', ev.title);
    saveDb(db);
    return ok('Событие удалено');
  }

  /* ---------- ОТВЕТ НА СОБЫТИЕ: БУДУ / НЕ СМОГУ ---------- */
  if (action === 'event:rsvp') {
    const ev = (db.events || []).find(e => e.id === body.id);
    if (!ev) return err('Событие не найдено', 404);
    const value = ['going', 'maybe', 'no'].includes(body.value) ? body.value : '';
    db.eventRsvps = db.eventRsvps || {};
    const map = db.eventRsvps[ev.id] = db.eventRsvps[ev.id] || {};
    const prev = map[user.id] || '';

    if (!value) {
      delete map[user.id];
      saveDb(db);
      return ok('Ответ убран');
    }

    // лимит мест
    if (value === 'going' && ev.limit > 0 && prev !== 'going') {
      const going = Object.values(map).filter(v => v === 'going').length;
      if (going >= ev.limit) return err(`Мест больше нет: лимит ${ev.limit}`);
    }
    map[user.id] = value;
    audit(db, user, 'event:rsvp', `${ev.title} → ${value}`);
    saveDb(db);
    return ok(value === 'going' ? 'Вы записаны' : value === 'maybe' ? 'Ответ сохранён' : 'Ответ сохранён');
  }

  /* ---------- НАПОМИНАНИЕ О СОБЫТИИ ---------- */
  if (action === 'event:remind') {
    if (!canCreate(role, db)) return err('Недостаточно прав', 403);
    const ev = (db.events || []).find(e => e.id === body.id);
    if (!ev) return err('Событие не найдено', 404);
    const when = new Date(ev.startsAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const rsvps = (db.eventRsvps || {})[ev.id] || {};
    let sent = 0;
    for (const u of db.users || []) {
      if (rsvps[u.id] === 'no') continue; // кто отказался — не тревожим
      if (u.id === user.id) continue;
      notify(db, u.id, `Напоминание: ${ev.type}`, `${ev.title} — ${when}${ev.place ? ', ' + ev.place : ''}`);
      sent++;
    }
    audit(db, user, 'event:remind', ev.title);
    saveDb(db);
    return ok(`Напоминание отправлено: ${sent}`);
  }

  /* ---------- СПИСОК ОТВЕТИВШИХ (ДЛЯ ШТАБА) ---------- */
  if (action === 'event:rsvps') {
    if (!isStaff(role)) return err('Недостаточно прав', 403);
    const ev = (db.events || []).find(e => e.id === body.id);
    if (!ev) return err('Событие не найдено', 404);
    const map = (db.eventRsvps || {})[ev.id] || {};
    const users = new Map((db.users || []).map(u => [u.id, u]));
    const list = Object.entries(map).map(([uid, value]) => {
      const u = users.get(uid);
      return { userId: uid, value, name: u?.characterName || u?.name || u?.login || 'Сотрудник', staticId: u?.staticId || '', rank: u?.rank || '' };
    });
    return NextResponse.json({ ok: true, list });
  }

  return err('Неизвестное действие');
}
