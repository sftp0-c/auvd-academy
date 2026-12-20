import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';

function ok(message = 'Сохранено') { return NextResponse.json({ ok: true, message }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 2000) { return String(v ?? '').slice(0, max); }

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  if (!can(user.role, 'reports:view', db) && user.role !== 'admin') return err('Недостаточно прав', 403);

  const reports = [...(db.reports || [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return NextResponse.json({
    reports,
    canEdit: can(user.role, 'reports:edit', db) || user.role === 'admin',
    canCreate: can(user.role, 'reports:create', db) || user.role === 'admin',
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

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
      Object.assign(existing, data, { updatedAt: Date.now() });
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
    audit(db, user, 'report:delete', rep.conducted);
    saveDb(db);
    return ok('Отчёт удалён');
  }

  return err('Неизвестное действие');
}
