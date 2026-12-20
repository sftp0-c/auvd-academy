import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';
import { deleteOrphanUploads } from '@/lib/uploads';

function ok(message = 'Сохранено') { return NextResponse.json({ ok: true, message }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 2000) { return String(v ?? '').slice(0, max); }

const REQ_STATUS = { pending: 'Ожидает', approved: 'Одобрена', rejected: 'Отклонена', done: 'Проведена' };

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  const staff = can(user.role, 'reports:view', db) || user.role === 'admin' || user.role === 'instructor' || user.role === 'leadership';
  const canCreate = can(user.role, 'reports:create', db) || user.role === 'admin';
  const canEdit = can(user.role, 'reports:edit', db) || user.role === 'admin';

  const allRequests = db.lectureRequests || [];
  const requests = staff ? allRequests : allRequests.filter(r => r.memberId === user.id);

  const reports = staff
    ? [...(db.reports || [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    : [];

  return NextResponse.json({
    reports,
    requests: [...requests].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    staff,
    canEdit,
    canCreate,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

  /* ---------- ОТЧЁТ ИНСТРУКТОРА ---------- */
  if (action === 'report:save') {
    if (!can(user.role, 'reports:create', db) && user.role !== 'admin') return err('Недостаточно прав', 403);
    const conducted = str(body.conducted, 200).trim();   // 1. Что провёл
    const lecturer = str(body.lecturer, 200).trim();      // 2. Кто провёл
    const audience = str(body.audience, 200).trim();      // 3. Кому провёл
    const date = str(body.date, 40).trim();               // 4. Дата
    const media = Array.isArray(body.media) ? body.media.slice(0, 12) : []; // 5. фото/видео

    if (!conducted) return err('Укажите, что провёл (тема/лекция)');
    if (!lecturer) return err('Укажите, кто провёл');
    if (!audience) return err('Укажите, кому провёл');
    if (!date) return err('Укажите дату');

    const data = { conducted, lecturer, audience, date, media, notes: str(body.notes, 4000) };

    if (body.id) {
      const canEdit = can(user.role, 'reports:edit', db) || user.role === 'admin';
      const existing = (db.reports || []).find(r => r.id === body.id);
      if (!existing) return err('Отчёт не найден', 404);
      if (!canEdit && existing.createdBy !== user.id) return err('Можно редактировать только свои отчёты', 403);
      const prevMedia = Array.isArray(existing.media) ? [...existing.media] : [];
      Object.assign(existing, data, { updatedAt: Date.now() });
      deleteOrphanUploads(db, prevMedia);
      audit(db, user, 'report:edit', conducted);
    } else {
      db.reports = db.reports || [];
      db.reports.push({
        id: uid(),
        ...data,
        createdBy: user.id,
        createdByName: user.name,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      audit(db, user, 'report:create', conducted);
    }
    saveDb(db);
    return ok(body.id ? 'Отчёт обновлён' : 'Отчёт сохранён');
  }

  if (action === 'report:delete') {
    const canDelete = can(user.role, 'reports:edit', db) || user.role === 'admin';
    const idx = (db.reports || []).findIndex(r => r.id === body.id);
    if (idx < 0) return err('Отчёт не найден', 404);
    const rep = db.reports[idx];
    if (!canDelete && rep.createdBy !== user.id) return err('Можно удалять только свои отчёты', 403);
    db.reports.splice(idx, 1);
    deleteOrphanUploads(db, rep.media);
    audit(db, user, 'report:delete', rep.conducted);
    saveDb(db);
    return ok('Отчёт удалён');
  }

  /* ---------- ЗАПРОС ЛЕКЦИИ КУРСАНТОМ ---------- */
  if (action === 'request:create') {
    const nick = str(body.nick, 80).trim();
    const topic = str(body.topic, 200).trim();
    const when = str(body.when, 80).trim();
    if (!nick) return err('Укажите, кто вы (ник)');
    if (!topic) return err('Укажите, что пройти');
    if (!when) return err('Укажите, когда пройти');
    db.lectureRequests = db.lectureRequests || [];
    db.lectureRequests.push({
      id: uid(),
      memberId: user.id,
      memberName: user.name,
      nick,
      topic,
      when,
      status: 'pending',
      answer: '',
      answeredBy: '',
      answeredAt: 0,
      createdAt: Date.now(),
    });
    audit(db, user, 'request:create', topic);
    // уведомление инструкторам
    for (const u of db.users || []) {
      if (['instructor', 'leadership', 'admin'].includes(u.role)) {
        notify(db, u.id, 'Новый запрос лекции', `${nick}: ${topic} — ${when}`);
      }
    }
    saveDb(db);
    return ok('Запрос отправлен');
  }

  if (action === 'request:status') {
    if (!can(user.role, 'reports:view', db) && user.role !== 'admin') return err('Недостаточно прав', 403);
    const req = (db.lectureRequests || []).find(r => r.id === body.id);
    if (!req) return err('Запрос не найден', 404);
    const allowed = ['pending', 'approved', 'rejected', 'done'];
    if (!allowed.includes(body.status)) return err('Недопустимый статус');
    req.status = body.status;
    if ('answer' in body) req.answer = str(body.answer, 1000);
    req.answeredBy = user.name;
    req.answeredAt = Date.now();
    notify(db, req.memberId, 'Статус запроса лекции',
      `${req.topic}: ${REQ_STATUS[body.status]}${req.answer ? ' · ' + req.answer : ''}`);
    audit(db, user, 'request:status', `${req.topic} → ${body.status}`);
    saveDb(db);
    return ok('Статус запроса обновлён');
  }

  if (action === 'request:delete') {
    const idx = (db.lectureRequests || []).findIndex(r => r.id === body.id);
    if (idx < 0) return err('Запрос не найден', 404);
    const req = db.lectureRequests[idx];
    const staff = can(user.role, 'reports:edit', db) || user.role === 'admin';
    if (!staff && req.memberId !== user.id) return err('Недостаточно прав', 403);
    db.lectureRequests.splice(idx, 1);
    saveDb(db);
    return ok('Запрос удалён');
  }

  return err('Неизвестное действие');
}
