import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, publicMember, uid } from '@/lib/auth';
import { isStaff, isAdmin } from '@/lib/access';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';
import { deleteOrphanUploads } from '@/lib/uploads';
import {
  getRanks, computeProgress, nextRank, journalSummary, activityMeta, DEFAULT_RANKS,
} from '@/lib/ranks';

function ok(message = 'Сохранено') { return NextResponse.json({ ok: true, message }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 2000) { return String(v ?? '').slice(0, max); }

function entryView(ranks, e) {
  const meta = activityMeta(ranks, e.activityId);
  return {
    ...e,
    activityTitle: meta?.title || e.activityTitle || 'Деятельность',
    category: meta?.category || 'other',
    metric: meta?.metric || 'other',
  };
}

function buildRanksPayload(db, user) {
  const ranks = getRanks(db);
  const staff = isStaff(user?.role);
  const all = db.rankEntries || [];
  const my = all.filter(e => e.memberId === user?.id).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));

  const checks = (db.rankChecks && user?.id && db.rankChecks[user.id]) || {};
  const summary = journalSummary(ranks, my);
  // курсант без звания (или со значением по умолчанию «Курсант») начинает с «Рядовой»
  const defaultRankForRole = user?.role === 'cadet2' ? 'Младший Сержант' : 'Рядовой';
  const effectiveRank = (['cadet', 'cadet1', 'cadet2'].includes(user?.role) && (!user?.rank || user.rank === 'Курсант')) ? defaultRankForRole : (user?.rank || '');
  const nr = nextRank(ranks, effectiveRank);
  const nextProgress = nr ? computeProgress(ranks, nr, { entries: my, checks: checks[nr.id] || {}, user }) : null;

  const payload = {
    ranks: staff ? ranks : {
      courses: ranks.courses || [],
      ranks: ranks.ranks || [],
      instructorLadder: ranks.instructorLadder || [],
      activities: ranks.activities || [],
    },
    me: {
      rank: user?.rank || '',
      effectiveRank,
      next: nr,
      progress: nextProgress,
      totals: summary.totals,
      entries: my.map(e => entryView(ranks, e)),
      checks,
      staff,
      canJournal: staff || can(user?.role, 'reports:create', db) || user?.role === 'admin',
    },
    journal: (staff ? all : my).map(e => entryView(ranks, e)),
    members: staff ? (db.users || []).map(publicMember) : [],
    promotions: staff ? (db.promotions || []).slice(-100).reverse() : [],
    canEditAll: isAdmin(user?.role) || can(user?.role, 'reports:edit', db),
    canEditRanks: isAdmin(user?.role) || can(user?.role, 'ranks:edit', db),
    defaultRanks: isAdmin(user?.role) || can(user?.role, 'ranks:edit', db) ? DEFAULT_RANKS : null,
  };
  return payload;
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  return NextResponse.json(buildRanksPayload(db, user), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const role = user.role;
  const staff = isStaff(role);
  const admin = isAdmin(role);

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;
  const ranks = getRanks(db);

  /* ---------- ЖУРНАЛ БАЛЛОВ ---------- */
  if (action === 'entry:save') {
    const canJournal = staff || can(role, 'reports:create', db);
    if (!canJournal) return err('Недостаточно прав', 403);
    const meta = activityMeta(ranks, body.activityId);
    if (!meta) return err('Выберите вид деятельности');

    // 1. Что принимали — вид деятельности из справочника
    const activityId = meta.id;
    const activityTitle = meta.title;
    // 2. Кто принимал (ваш тег)
    const whoAccepted = str(body.whoAccepted, 120).trim();
    // 3. У кого принимали (тег)
    const whoFrom = str(body.whoFrom, 120).trim();
    // 4. Дата
    const date = str(body.date, 40).trim();
    // 5. Фото/видео фиксация
    const media = Array.isArray(body.media) ? body.media.slice(0, 12) : [];
    const link = str(body.link, 600).trim();
    const notes = str(body.notes, 2000).trim();
    const count = Math.max(1, Math.min(50, Math.round(Number(body.count) || 1)));
    const points = (Number(body.points) || Number(meta.points) || 0) * count;

    if (!whoAccepted) return err('Укажите, кто принимал (ваш тег)');
    if (!whoFrom) return err('Укажите, у кого принимали (тег)');
    if (!date) return err('Укажите дату');

    const data = {
      activityId, activityTitle, category: meta.category, metric: meta.metric,
      whoAccepted, whoFrom, date, media, link, notes, count, points,
    };

    if (body.id) {
      const canEdit = admin || can(role, 'reports:edit', db);
      const existing = (db.rankEntries || []).find(e => e.id === body.id);
      if (!existing) return err('Запись не найдена', 404);
      if (!canEdit && existing.createdBy !== user.id) return err('Можно редактировать только свои записи', 403);
      const prevMedia = Array.isArray(existing.media) ? [...existing.media] : [];
      Object.assign(existing, data, { updatedAt: Date.now() });
      deleteOrphanUploads(db, prevMedia);
      audit(db, user, 'rank:edit', activityTitle);
      saveDb(db);
      return ok('Запись обновлена');
    }

    db.rankEntries = db.rankEntries || [];
    db.rankEntries.push({
      id: uid(),
      memberId: user.id,
      memberName: user.characterName || user.name || user.login || '',
      memberLogin: user.login || '',
      ...data,
      createdBy: user.id,
      createdByName: user.characterName || user.name || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    audit(db, user, 'rank:create', `${activityTitle} +${points}`);
    saveDb(db);
    return ok(`Запись добавлена: +${points} баллов`);
  }

  if (action === 'entry:delete') {
    const idx = (db.rankEntries || []).findIndex(e => e.id === body.id);
    if (idx < 0) return err('Запись не найдена', 404);
    const e = db.rankEntries[idx];
    const canEdit = admin || can(role, 'reports:edit', db);
    if (!canEdit && e.createdBy !== user.id) return err('Можно удалять только свои записи', 403);
    db.rankEntries.splice(idx, 1);
    deleteOrphanUploads(db, e.media);
    audit(db, user, 'rank:delete', e.activityTitle);
    saveDb(db);
    return ok('Запись удалена');
  }

  /* ---------- ПРОГРЕСС: ГАЛОЧКИ ТРЕБОВАНИЙ ---------- */
  if (action === 'check:toggle') {
    const stepId = str(body.stepId, 80);
    const key = str(body.key, 80);
    if (!stepId || !key) return err('Не указан пункт');
    db.rankChecks = db.rankChecks || {};
    db.rankChecks[user.id] = db.rankChecks[user.id] || {};
    const mine = db.rankChecks[user.id][stepId] = db.rankChecks[user.id][stepId] || {};
    mine[key] = !mine[key];
    saveDb(db);
    return NextResponse.json({ ok: true, checked: mine[key] });
  }

  /* ---------- ПОВЫШЕНИЕ СОТРУДНИКА ---------- */
  if (action === 'promote') {
    if (!admin && !can(role, 'reports:edit', db)) return err('Недостаточно прав', 403);
    const target = (db.users || []).find(u => u.id === body.memberId);
    if (!target) return err('Сотрудник не найден', 404);
    const newRank = str(body.rank, 80).trim();
    if (!newRank) return err('Укажите новое звание');
    const prev = target.rank || '';
    target.rank = newRank;
    db.promotions = db.promotions || [];
    db.promotions.push({
      id: uid(),
      memberId: target.id,
      memberName: target.characterName || target.name || target.login || '',
      from: prev,
      to: newRank,
      note: str(body.note, 500).trim(),
      byId: user.id,
      byName: user.name || user.login || '',
      createdAt: Date.now(),
    });
    notify(db, target.id, 'Повышение в звании', `${prev ? prev + ' → ' : ''}${newRank}`);
    audit(db, user, 'promote', `${target.login}: ${prev} → ${newRank}`);
    saveDb(db);
    return ok(`Звание изменено: ${newRank}`);
  }

  if (action === 'promote:delete') {
    if (!admin) return err('Недостаточно прав', 403);
    const idx = (db.promotions || []).findIndex(p => p.id === body.id);
    if (idx < 0) return err('Запись не найдена', 404);
    db.promotions.splice(idx, 1);
    saveDb(db);
    return ok('Запись о повышении удалена');
  }

  /* ---------- СПРАВОЧНИК ЗВАНИЙ И ДЕЯТЕЛЬНОСТИ (АДМИН) ---------- */
  if (action === 'ranks:save') {
    if (!admin && !can(role, 'ranks:edit', db)) return err('Недостаточно прав', 403);
    const next = body.ranks;
    if (!next || typeof next !== 'object') return err('Некорректные данные');
    const cleanStep = (s, idx) => ({
      id: str(s.id, 80) || `step-${idx}`,
      title: str(s.title, 120) || '',
      from: str(s.from, 80),
      to: str(s.to, 80),
      requirements: Array.isArray(s.requirements) ? s.requirements.map(r => {
        if (typeof r === 'string') return str(r, 300);
        return {
          key: str(r.key, 60),
          label: str(r.label, 200),
          need: Math.max(1, Number(r.need) || 1),
          ...(r.boolean ? { boolean: true } : {}),
        };
      }).slice(0, 30) : [],
    });
    db.ranks = {
      courses: Array.isArray(next.courses) ? next.courses.map(cleanStep).slice(0, 20) : [],
      ranks: Array.isArray(next.ranks) ? next.ranks.map(cleanStep).slice(0, 40) : [],
      instructorLadder: Array.isArray(next.instructorLadder) ? next.instructorLadder.map(cleanStep).slice(0, 20) : [],
      activities: Array.isArray(next.activities) ? next.activities.map((a, i) => ({
        id: str(a.id, 80) || `act-${i}`,
        title: str(a.title, 200),
        category: a.category === 'other' ? 'other' : 'instructor',
        points: Math.max(0, Math.round(Number(a.points) || 0)),
        metric: str(a.metric, 40) || 'other',
      })).filter(a => a.title).slice(0, 80) : [],
    };
    audit(db, user, 'ranks:save', 'Справочник званий и баллов');
    saveDb(db);
    return ok('Справочник сохранён');
  }

  if (action === 'ranks:reset') {
    if (!admin && !can(role, 'ranks:edit', db)) return err('Недостаточно прав', 403);
    db.ranks = DEFAULT_RANKS;
    audit(db, user, 'ranks:reset', 'Сброс справочника');
    saveDb(db);
    return ok('Справочник сброшен к стандартному');
  }

  return err('Неизвестное действие');
}
