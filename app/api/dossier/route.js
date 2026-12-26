import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, hashPassword, publicMember, uid } from '@/lib/auth';
import { isStaff, isAdmin } from '@/lib/access';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';
import { getRanks, computeProgress, nextRank, journalSummary } from '@/lib/ranks';

const BASE_ATTEMPTS = 3;
const err = (error, status = 400) => NextResponse.json({ error }, { status });
const ok = (message, extra = {}) => NextResponse.json({ ok: true, message, ...extra });

function norm(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function effectiveRankOf(user) {
  const def = user?.role === 'cadet2' ? 'Младший Сержант' : 'Рядовой';
  return (['cadet', 'cadet1', 'cadet2'].includes(user?.role) && (!user?.rank || user.rank === 'Курсант'))
    ? def
    : (user?.rank || '');
}

function progressPct(progress) {
  if (!progress) return 0;
  if (typeof progress.percent === 'number') return progress.percent;
  const items = Array.isArray(progress.items) ? progress.items : [];
  if (!items.length) return 0;
  const done = items.filter(i => i.done).length;
  return Math.round((done / items.length) * 100);
}

function buildExamSummary(db, userId, now) {
  const exams = db.exams || [];
  const results = (db.results || []).filter(r => r.memberId === userId);
  return exams.map(ex => {
    const st = (db.examState || {})[`${userId}:${ex.spec.id}`] || { attempts: 0, extraAttempts: 0, nextAt: 0, passed: false, lastAt: 0 };
    const attemptLimit = BASE_ATTEMPTS + (Number(st.extraAttempts) || 0);
    const blocked = st.passed ? false : (st.attempts >= attemptLimit || (st.nextAt || 0) > now);
    const exResults = results.filter(r => r.examId === ex.spec.id || r.examTitle === ex.spec.title);
    const best = exResults.reduce((m, r) => Math.max(m, Number(r.score) || 0), 0);
    return {
      id: ex.spec.id,
      title: ex.spec.title,
      minScore: ex.spec.minScore,
      maxScore: ex.questions.length,
      timeLimitMin: Number(ex.spec.timeLimitMin) || 0,
      attempts: st.attempts || 0,
      extraAttempts: st.extraAttempts || 0,
      attemptLimit,
      attemptsLeft: Math.max(0, attemptLimit - (st.attempts || 0)),
      nextAt: st.nextAt || 0,
      lastAt: st.lastAt || 0,
      passed: Boolean(st.passed),
      blocked,
      bestScore: exResults.length ? best : null,
      resultsCount: exResults.length,
    };
  });
}

function matchesMember(text, user) {
  const hay = norm(text);
  if (!hay) return false;
  const needles = [user.login, user.name, user.characterName, user.staticId].map(norm).filter(s => s.length >= 2);
  return needles.some(n => hay.includes(n));
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  if (!isStaff(user.role)) return err('Недостаточно прав', 403);

  const now = Date.now();
  const ranks = getRanks(db);
  const targetId = request.nextUrl.searchParams.get('id');

  const canObj = {
    promote: isAdmin(user.role) || can(user.role, 'reports:edit', db) || user.role === 'leadership',
    grantAttempt: isAdmin(user.role) || user.role === 'leadership' || can(user.role, 'exams:edit', db),
    editRole: isAdmin(user.role),
    resetExam: isAdmin(user.role) || user.role === 'leadership',
  };

  if (!targetId) {
    const members = (db.users || []).map(u => {
      const exList = buildExamSummary(db, u.id, now);
      const entries = (db.rankEntries || []).filter(e => e.memberId === u.id);
      const summary = journalSummary(ranks, entries);
      const eff = effectiveRankOf(u);
      const nr = nextRank(ranks, eff);
      const checks = (db.rankChecks && db.rankChecks[u.id]) || {};
      const prog = nr ? computeProgress(ranks, nr, { entries, checks: checks[nr.id] || {}, user: u }) : null;
      const apps = (db.applications || []).filter(a => a.memberId === u.id);
      const rsvps = db.eventRsvps || {};
      let eventsGoing = 0;
      for (const evMap of Object.values(rsvps)) {
        if (evMap && evMap[u.id] === 'going') eventsGoing++;
      }
      return {
        ...publicMember(u),
        effectiveRank: eff,
        examsPassed: exList.filter(e => e.passed).length,
        examsTotal: exList.length,
        blockedExams: exList.filter(e => e.blocked).length,
        appsPending: apps.filter(a => a.status === 'pending').length,
        appsTotal: apps.length,
        eventsGoing,
        points: summary?.totals?.all || 0,
        nextRankTitle: nr?.to || nr?.title || '',
        nextRankPct: progressPct(prog),
      };
    });
    members.sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0));
    return NextResponse.json({ members, can: canObj }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const target = (db.users || []).find(u => u.id === targetId);
  if (!target) return err('Сотрудник не найден', 404);

  const entries = (db.rankEntries || [])
    .filter(e => e.memberId === target.id)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  const summary = journalSummary(ranks, entries);
  const eff = effectiveRankOf(target);
  const nr = nextRank(ranks, eff);
  const checks = (db.rankChecks && db.rankChecks[target.id]) || {};
  const progress = nr ? computeProgress(ranks, nr, { entries, checks: checks[nr.id] || {}, user: target }) : null;

  const promotions = (db.promotions || [])
    .filter(p => p.memberId === target.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const results = (db.results || [])
    .filter(r => r.memberId === target.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const applications = (db.applications || [])
    .filter(a => a.memberId === target.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const lectureRequests = (db.lectureRequests || [])
    .filter(r => r.memberId === target.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const reports = (db.reports || [])
    .filter(r => r.createdBy === target.id || matchesMember(r.audience, target) || matchesMember(r.lecturer, target))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 30);

  const interviews = (db.interviews || [])
    .filter(iv => matchesMember(iv.candidate, target))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const rsvps = db.eventRsvps || {};
  const events = (db.events || [])
    .map(ev => ({ ...ev, rsvp: (rsvps[ev.id] && rsvps[ev.id][target.id]) || '' }))
    .filter(ev => ev.rsvp)
    .sort((a, b) => (b.startsAt || 0) - (a.startsAt || 0));
  const eventCounts = {
    going: events.filter(e => e.rsvp === 'going').length,
    maybe: events.filter(e => e.rsvp === 'maybe').length,
    no: events.filter(e => e.rsvp === 'no').length,
  };

  const totalLectures = (db.content || []).filter(c => c.type === 'lecture' && c.published !== false).length;
  const viewsCount = (db.views || []).filter(v => v.userId === target.id).length;
  const bookmarksCount = (db.bookmarks || []).filter(b => b.userId === target.id).length;

  const allRankNames = [
    ...new Set([
      ...(ranks.ranks || []).flatMap(r => [r.from, r.to]).filter(Boolean),
      ...(ranks.instructorLadder || []).flatMap(r => [r.from, r.to]).filter(Boolean),
    ]),
  ];

  return NextResponse.json({
    member: publicMember(target),
    rankProgress: {
      effectiveRank: eff,
      next: nr,
      progress,
      percent: progressPct(progress),
      totals: summary?.totals || { all: 0 },
      entries: entries.slice(0, 30),
      promotions,
      allRankNames,
    },
    exams: buildExamSummary(db, target.id, now),
    results,
    applications,
    lectureRequests,
    reports,
    interviews,
    events,
    eventCounts,
    notes: ((db.memberNotes && db.memberNotes[target.id]) || []).slice().reverse(),
    viewsCount,
    bookmarksCount,
    totalLectures,
    can: canObj,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }

  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  if (!isStaff(user.role)) return err('Недостаточно прав', 403);

  const action = body.action;
  const target = (db.users || []).find(u => u.id === body.memberId);
  if (!target) return err('Сотрудник не найден', 404);

  if (action === 'exam:grant-attempt' || action === 'exam:reset-cooldown' || action === 'exam:reset') {
    const canGrant = isAdmin(user.role) || user.role === 'leadership' || can(user.role, 'exams:edit', db);
    if (!canGrant) return err('Недостаточно прав', 403);
    if (action === 'exam:reset' && !isAdmin(user.role) && user.role !== 'leadership') {
      return err('Полный сброс доступен только руководству и администратору', 403);
    }
    const exam = (db.exams || []).find(e => e.spec.id === body.examId);
    if (!exam) return err('Экзамен не найден', 404);
    db.examState = db.examState || {};
    const key = `${target.id}:${exam.spec.id}`;
    const st = (db.examState[key] = db.examState[key] || { attempts: 0, extraAttempts: 0, nextAt: 0, passed: false, lastAt: 0 });
    if (action === 'exam:grant-attempt') {
      st.extraAttempts = (Number(st.extraAttempts) || 0) + 1;
      st.nextAt = 0;
      notify(db, target.id, 'Выдана доп. попытка', `По экзамену «${exam.spec.title}» добавлена +1 попытка и снято ожидание.`);
      audit(db, user, 'exam:grant-attempt', `${target.login}: ${exam.spec.title}`);
      saveDb(db);
      return ok('Добавлена +1 попытка');
    }
    if (action === 'exam:reset-cooldown') {
      st.nextAt = 0;
      notify(db, target.id, 'Ожидание снято', `По экзамену «${exam.spec.title}» снята задержка перед повторной попыткой.`);
      audit(db, user, 'exam:reset-cooldown', `${target.login}: ${exam.spec.title}`);
      saveDb(db);
      return ok('Кулдаун сброшен');
    }
    st.attempts = 0;
    st.extraAttempts = 0;
    st.nextAt = 0;
    st.passed = false;
    if (db.attemptSessions) delete db.attemptSessions[key];
    audit(db, user, 'exam:reset', `${target.login}: ${exam.spec.title}`);
    saveDb(db);
    return ok('Состояние экзамена сброшено');
  }

  if (action === 'member:promote') {
    const canPromote = isAdmin(user.role) || can(user.role, 'reports:edit', db) || user.role === 'leadership';
    if (!canPromote) return err('Недостаточно прав', 403);
    const newRank = String(body.rank || '').trim().slice(0, 80);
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
      note: String(body.note || '').trim().slice(0, 500),
      byId: user.id,
      byName: user.name || user.login || '',
      createdAt: Date.now(),
    });
    notify(db, target.id, 'Повышение в звании', `${prev ? prev + ' → ' : ''}${newRank}`);
    audit(db, user, 'promote', `${target.login}: ${prev} → ${newRank}`);
    saveDb(db);
    return ok(`Звание изменено: ${newRank}`);
  }

  if (action === 'member:role') {
    if (!isAdmin(user.role)) return err('Недостаточно прав', 403);
    const roles = ['cadet', 'cadet1', 'cadet2', 'instructor', 'leadership', 'admin'];
    if (!roles.includes(body.role)) return err('Недопустимая роль');
    const prev = target.role;
    target.role = body.role;
    audit(db, user, 'member:role', `${target.login}: ${prev} → ${body.role}`);
    saveDb(db);
    return ok('Роль обновлена');
  }

  if (action === 'member:reset-password') {
    if (!isAdmin(user.role)) return err('Недостаточно прав', 403);
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const bytes = crypto.randomBytes(10);
    let tempPassword = '';
    for (let i = 0; i < 10; i++) tempPassword += alphabet[bytes[i] % alphabet.length];
    target.passwordHash = hashPassword(tempPassword);
    db.sessions = (db.sessions || []).filter(s => s.userId !== target.id);
    audit(db, user, 'member:reset-password', target.login || target.name);
    saveDb(db);
    return ok('Пароль сброшен. Все сессии пользователя завершены.', { tempPassword });
  }

  if (action === 'member:archive') {
    if (!isAdmin(user.role)) return err('Недостаточно прав', 403);
    if (target.id === user.id) return err('Нельзя отправить в архив собственный аккаунт');
    const archived = Boolean(body.archived);
    target.archived = archived;
    if (archived) {
      db.sessions = (db.sessions || []).filter(s => s.userId !== target.id);
    }
    audit(db, user, archived ? 'member:archive' : 'member:restore', target.login || target.name);
    saveDb(db);
    return ok(archived ? 'Сотрудник перенесён в архив' : 'Сотрудник восстановлен из архива');
  }

  if (action === 'note:add') {
    const text = String(body.text || '').trim().slice(0, 1000);
    if (!text) return err('Введите текст заметки');
    db.memberNotes = db.memberNotes || {};
    db.memberNotes[target.id] = db.memberNotes[target.id] || [];
    db.memberNotes[target.id].push({
      id: uid(),
      text,
      authorId: user.id,
      authorName: user.characterName || user.name || user.login || 'Штаб',
      authorRole: user.role,
      createdAt: Date.now(),
    });
    if (db.memberNotes[target.id].length > 50) {
      db.memberNotes[target.id] = db.memberNotes[target.id].slice(-50);
    }
    saveDb(db);
    return ok('Заметка добавлена');
  }

  if (action === 'note:delete') {
    const list = (db.memberNotes && db.memberNotes[target.id]) || [];
    const idx = list.findIndex(n => n.id === body.noteId);
    if (idx < 0) return err('Заметка не найдена', 404);
    const note = list[idx];
    if (!isAdmin(user.role) && user.role !== 'leadership' && note.authorId !== user.id) {
      return err('Можно удалять только свои заметки', 403);
    }
    list.splice(idx, 1);
    saveDb(db);
    return ok('Заметка удалена');
  }

  return err('Неизвестное действие');
}
