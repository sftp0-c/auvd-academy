import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { isAdmin } from '@/lib/roles';
import { audit } from '@/lib/audit';
import { DEFAULT_MAP_IMAGE } from '@/lib/mapPoints';

function ok(message = 'Сохранено') { return NextResponse.json({ ok: true, message }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 200) { return String(v ?? '').slice(0, max); }

const COLORS = ['blue', 'green', 'pink', 'cyan', 'red', 'amber', 'purple'];

function canEditMap(role, db) {
  return isAdmin(role) || can(role, 'settings:edit', db) || can(role, 'content:edit', db);
}

export async function GET() {
  const db = getDb();
  const s = db.settings || {};
  return NextResponse.json({
    image: s.mapImage || DEFAULT_MAP_IMAGE,
    title: s.mapTitle || 'Карта Таганского округа',
    note: s.mapNote || '',
    points: Array.isArray(db.mapPoints) ? db.mapPoints : [],
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const role = user.role;
  if (!canEditMap(role, db)) return err('Недостаточно прав', 403);

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

  if (action === 'point:save') {
    const title = str(body.title, 160).trim();
    if (!title) return err('Укажите название метки');
    const x = Math.max(0, Math.min(100, Number(body.x)));
    const y = Math.max(0, Math.min(100, Number(body.y)));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return err('Укажите координаты метки');
    const data = {
      title,
      short: str(body.short, 24).trim(),
      x, y,
      color: COLORS.includes(body.color) ? body.color : 'blue',
      kind: str(body.kind, 40).trim() || 'объект',
      description: str(body.description, 2000).trim(),
    };
    db.mapPoints = Array.isArray(db.mapPoints) ? db.mapPoints : [];
    if (body.id) {
      const p = db.mapPoints.find(m => m.id === body.id);
      if (!p) return err('Метка не найдена', 404);
      Object.assign(p, data);
      audit(db, user, 'map:edit', title);
    } else {
      db.mapPoints.push({ id: 'mp-' + uid().slice(0, 8), ...data });
      audit(db, user, 'map:create', title);
    }
    saveDb(db);
    return ok('Метка сохранена');
  }

  if (action === 'point:delete') {
    const idx = (db.mapPoints || []).findIndex(m => m.id === body.id);
    if (idx < 0) return err('Метка не найдена', 404);
    const [p] = db.mapPoints.splice(idx, 1);
    audit(db, user, 'map:delete', p.title);
    saveDb(db);
    return ok('Метка удалена');
  }

  if (action === 'map:settings') {
    const s = db.settings || {};
    if ('mapImage' in body) s.mapImage = str(body.mapImage, 500).trim() || DEFAULT_MAP_IMAGE;
    if ('mapTitle' in body) s.mapTitle = str(body.mapTitle, 200).trim();
    if ('mapNote' in body) s.mapNote = str(body.mapNote, 1000).trim();
    db.settings = s;
    audit(db, user, 'map:settings', 'Настройки карты');
    saveDb(db);
    return ok('Настройки карты сохранены');
  }

  if (action === 'points:reset') {
    if (!isAdmin(role)) return err('Недостаточно прав', 403);
    const { DEFAULT_MAP_POINTS } = await import('@/lib/mapPoints');
    db.mapPoints = DEFAULT_MAP_POINTS;
    saveDb(db);
    return ok('Метки сброшены к стандартным');
  }

  return err('Неизвестное действие');
}
