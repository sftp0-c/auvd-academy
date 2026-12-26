import { NextResponse } from 'next/server';
import { getDb, saveDb, publicSettings } from '@/lib/store';
import { COOKIE_NAME, applySlidingSession, getSessionUser, listUserSessions, publicMember, uid } from '@/lib/auth';
import { canSee, isStaff, isAdmin } from '@/lib/access';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';
import { appendSystemMessage, memberDisplayName, nextTicketNumber, ticketSummary, totalUnreadTickets } from '@/lib/tickets';

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  const role = user?.role || 'guest';

  const content = (db.content || [])
    .filter(c => c.type !== 'hidden' && c.published !== false && canSee(role, c.access))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      const ao = a.order ?? 0, bo = b.order ?? 0;
      if (ao !== bo) return ao - bo;
      return (b.createdAt || 0) - (a.createdAt || 0) || String(a.title).localeCompare(String(b.title), 'ru');
    });

  const payload = {
    member: publicMember(user),
    content: content.map(c => ({ ...c, attachments: c.attachments || [], cover: c.cover || '' })),
    signedIn: !!user,
    configured: { gemini: false, forms: true, database: true },
    settings: publicSettings(db),
    announcement: (db.settings && db.settings.announcement) || '',
    applications: (() => {
      const uMap = new Map((db.users || []).map(u => [u.id, u]));
      return (db.applications || [])
        .filter(a => (isStaff(role) ? true : a.memberId === user?.id))
        .map(a => ticketSummary(a, user, isStaff(role), uMap));
    })(),
    ticketsUnread: totalUnreadTickets(db, user, isStaff(role)),
    lectureRequestsPending: isStaff(role) ? (db.lectureRequests || []).filter(r => r.status === 'pending').length : 0,
    results: (db.results || []).filter(r => (isStaff(role) ? true : r.memberId === user?.id)),
    bookmarks: (db.bookmarks || []).filter(b => b.userId === user?.id),
    views: (db.views || []).filter(v => v.userId === user?.id),
    examState: user ? Object.fromEntries(
      Object.entries(db.examState || {})
        .filter(([k]) => k.startsWith(user.id + ':'))
        .map(([k, v]) => [k.slice(user.id.length + 1), { attempts: v.attempts, passed: v.passed, nextAt: v.nextAt }])
    ) : {},
    notifications: (db.notifications || []).filter(n => n.userId === user?.id).slice(-30).reverse(),
    sessions: user ? listUserSessions(db, user.id, request.cookies?.get(COOKIE_NAME)?.value || '') : [],
  };

  if (isStaff(role)) {
    payload.members = (db.users || []).map(publicMember);
    payload.interviews = (db.interviews || []).slice(-50).reverse();
    payload.interviewQuestions = db.interviewQuestions || [];
    payload.criteria = db.criteria || [];
    payload.can = {
      newsEdit: can(role, 'news:edit', db),
      contentEdit: can(role, 'content:edit', db),
      interviewsEdit: can(role, 'interviews:edit', db),
      examsEdit: can(role, 'exams:edit', db),
      glossaryEdit: can(role, 'glossary:edit', db),
      reportsView: can(role, 'reports:view', db),
      reportsCreate: can(role, 'reports:create', db),
      reportsEdit: can(role, 'reports:edit', db),
      applicationsRespond: can(role, 'applications:respond', db),
      settingsEdit: can(role, 'settings:edit', db) || role === 'admin',
    };
  }
  if (isAdmin(role)) {
    payload.allContent = db.content || [];
    payload.permissions = db.permissions || {};
    payload.trash = db.trash || [];
    payload.glossaryCount = (db.glossary || []).length;
    payload.criteria = db.criteria || [];
    payload.adminInviteCode = (db.settings && db.settings.inviteCode) || '';
  }

  const res = NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  if (user) applySlidingSession(db, request, res);
  return res;
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  const role = user.role;
  const staff = isStaff(role);
  const admin = isAdmin(role);

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }
  const action = body.action;

  if (action === 'member:profile') {
    const characterName = String(body.characterName || '').trim();
    const staticId = String(body.staticId || '').trim();
    const avatarData = String(body.avatarData || '');
    if (characterName.split(/\s+/).filter(Boolean).length < 2) {
      return NextResponse.json({ error: 'Укажите игровое имя и фамилию' }, { status: 400 });
    }
    if (staticId && !/^\d{3}-\d{3}$/.test(staticId)) {
      return NextResponse.json({ error: 'Статик должен быть в формате 478-975' }, { status: 400 });
    }
    if (avatarData && avatarData.length > 400000) {
      return NextResponse.json({ error: 'Фото получилось слишком большим' }, { status: 400 });
    }
    user.characterName = characterName;
    user.staticId = staticId;
    user.avatarData = avatarData;
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Профиль персонажа сохранён' });
  }

  if (action === 'application:create') {
    const course = String(body.course || '').trim();
    const note = String(body.note || '').trim().slice(0, 500);
    const medium = String(body.medium || '').trim().slice(0, 40);
    if (!course) return NextResponse.json({ error: 'Выберите курс' }, { status: 400 });
    const nowTs = Date.now();
    const tNum = nextTicketNumber(db.applications);
    db.applications.push({
      id: uid(),
      ticketNumber: tNum,
      memberId: user.id,
      memberName: user.name,
      memberNick: user.characterName || '',
      course,
      note,
      medium,
      status: 'pending',
      answer: '',
      scheduledAt: 0,
      answeredBy: '',
      answeredAt: 0,
      assignedTo: '',
      assignedName: '',
      messages: note ? [{
        id: uid(), authorId: user.id, authorName: memberDisplayName(user),
        authorRole: user.role, text: note, kind: 'message', internal: false, createdAt: nowTs,
      }] : [],
      readBy: { [user.id]: nowTs },
      createdAt: nowTs,
      updatedAt: nowTs,
      lastMessageAt: nowTs,
    });
    audit(db, user, 'application:create', course);
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Заявка отправлена' });
  }

  if (action === 'application:status') {
    if (!staff || !(can(role, 'applications:respond', db) || role === 'admin')) {
      return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    }
    const app = (db.applications || []).find(a => a.id === body.id);
    if (!app) return NextResponse.json({ error: 'Заявка не найдена' }, { status: 404 });
    const allowed = ['pending', 'approved', 'rejected', 'completed'];
    if (!allowed.includes(body.status)) return NextResponse.json({ error: 'Недопустимый статус' }, { status: 400 });
    app.status = body.status;
    app.updatedAt = Date.now();
    if ('answer' in body) app.answer = String(body.answer || '').slice(0, 1000);
    if ('scheduledAt' in body) app.scheduledAt = Number(body.scheduledAt) || 0;
    app.answeredBy = user.name;
    app.answeredAt = Date.now();
    const statusText = ({ pending: 'ожидает', approved: 'одобрена', rejected: 'отклонена', completed: 'завершена' })[body.status];
    const whenText = app.scheduledAt ? ` Время: ${new Date(app.scheduledAt).toLocaleString('ru-RU')}.` : '';
    notify(db, app.memberId, 'Ответ по заявке на курс',
      `Курс «${app.course}»: ${statusText}.${whenText}${app.answer ? ' Комментарий: ' + app.answer : ''}`);
    appendSystemMessage(app, memberDisplayName(user), `${memberDisplayName(user)} изменил(а) статус: ${statusText}`);
    audit(db, user, 'application:status', `${app.course} → ${body.status}`);
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Ответ по заявке сохранён' });
  }

  if (action === 'application:answer') {
    if (!staff || !(can(role, 'applications:respond', db) || role === 'admin')) {
      return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    }
    const app = (db.applications || []).find(a => a.id === body.id);
    if (!app) return NextResponse.json({ error: 'Заявка не найдена' }, { status: 404 });
    app.answer = String(body.answer || '').slice(0, 1000);
    app.scheduledAt = Number(body.scheduledAt) || 0;
    app.answeredBy = user.name;
    app.answeredAt = Date.now();
    if (body.status && ['approved', 'rejected', 'completed', 'pending'].includes(body.status)) app.status = body.status;
    app.updatedAt = Date.now();
    const whenText = app.scheduledAt
      ? ` Назначено время: ${new Date(app.scheduledAt).toLocaleString('ru-RU')}.`
      : '';
    notify(db, app.memberId, 'Ответ инструктора по заявке',
      `Курс «${app.course}».${whenText}${app.answer ? ' ' + app.answer : ''}`);
    if (app.answer) {
      app.messages = app.messages || [];
      app.messages.push({ id: uid(), authorId: user.id, authorName: memberDisplayName(user), authorRole: user.role, text: app.answer, kind: 'message', internal: false, createdAt: Date.now() });
      app.lastMessageAt = Date.now();
    }
    audit(db, user, 'application:answer', app.course);
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Ответ отправлен' });
  }

  if (action === 'interview:add') {
    if (!staff) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const candidate = String(body.candidate || '').trim();
    const scores = Array.isArray(body.scores) ? body.scores.map(Number) : [];
    const notes = String(body.notes || '').trim().slice(0, 1000);
    if (!candidate) return NextResponse.json({ error: 'Укажите ФИО или ник кандидата' }, { status: 400 });
    const total = scores.reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    if (total <= 0) return NextResponse.json({ error: 'Выставьте оценки по критериям' }, { status: 400 });
    const maxTotal = (db.criteria && db.criteria.length ? db.criteria : []).reduce((s, c) => s + (Number(c.max) || 5), 0) || 25;
    db.interviews.push({
      id: uid(),
      candidate,
      scores,
      total,
      maxTotal,
      notes,
      authorId: user.id,
      authorName: user.name,
      createdAt: Date.now(),
    });
    saveDb(db);
    return NextResponse.json({ ok: true, total, message: `Протокол сохранён · ${total}/${maxTotal}` });
  }

  if (action === 'member:update') {
    if (!admin) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const target = (db.users || []).find(u => u.id === body.id);
    if (!target) return NextResponse.json({ error: 'Пользователь не найден' }, { status: 404 });
    const roles = ['cadet', 'instructor', 'leadership', 'admin'];
    if (roles.includes(body.role)) target.role = body.role;
    target.rank = String(body.rank || '').trim().slice(0, 60);
    target.department = String(body.department || '').trim().slice(0, 60);
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Изменения сохранены' });
  }

  if (action === 'post:save') {
    if (!admin) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const types = ['lecture', 'exam', 'news', 'guide', 'junior'];
    const access = ['public', 'cadet', 'instructor', 'leadership', 'admin'];
    const title = String(body.title || '').trim();
    if (!title) return NextResponse.json({ error: 'Укажите название' }, { status: 400 });
    const data = {
      type: types.includes(body.type) ? body.type : 'lecture',
      title,
      description: String(body.description || '').trim().slice(0, 500),
      body: String(body.body || ''),
      url: String(body.url || '').trim(),
      access: access.includes(body.access) ? body.access : 'cadet',
    };
    if (body.id) {
      const item = db.content.find(c => c.id === body.id);
      if (!item) return NextResponse.json({ error: 'Материал не найден' }, { status: 404 });
      Object.assign(item, data, { updatedAt: Date.now() });
    } else {
      db.content.push({ id: uid(), ...data, createdBy: user.id, createdAt: Date.now(), updatedAt: Date.now() });
    }
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Публикация сохранена' });
  }

  if (action === 'post:hide') {
    if (!admin) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const item = db.content.find(c => c.id === body.id);
    if (!item) return NextResponse.json({ error: 'Материал не найден' }, { status: 404 });
    item.type = 'hidden';
    item.updatedAt = Date.now();
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Публикация скрыта' });
  }

  if (action === 'result:add') {
    if (!staff) return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
    const target = (db.users || []).find(u => u.id === body.memberId);
    if (!target) return NextResponse.json({ error: 'Выберите курсанта' }, { status: 400 });
    const score = Number(body.score);
    const maxScore = Number(body.maxScore);
    if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0 || score < 0 || score > maxScore) {
      return NextResponse.json({ error: 'Укажите корректные баллы' }, { status: 400 });
    }
    const exam = (db.exams || []).find(e => e.spec.title === body.examTitle);
    const passed = body.leadershipOverride ? true : exam ? score >= exam.spec.minScore : score / maxScore >= 0.7;
    db.results.push({
      id: uid(),
      memberId: target.id,
      examTitle: String(body.examTitle || 'Экзамен'),
      score,
      maxScore,
      status: passed ? 'passed' : 'failed',
      source: 'manual',
      leadershipOverride: !!body.leadershipOverride,
      createdAt: Date.now(),
    });
    notify(db, target.id, 'Записан результат экзамена', `${body.examTitle || 'Экзамен'}: ${score}/${maxScore} — ${passed ? 'Зачёт' : 'Незачёт'}.`);
    saveDb(db);
    return NextResponse.json({ ok: true, message: queuedResultMessage(score, maxScore, passed) });
  }

  /* ---------- BOOKMARKS ---------- */
  if (action === 'bookmark:toggle') {
    db.bookmarks = db.bookmarks || [];
    const kind = String(body.kind || 'content');
    const ref = String(body.ref || '');
    if (!ref) return NextResponse.json({ error: 'Не указан объект' }, { status: 400 });
    const idx = db.bookmarks.findIndex(b => b.userId === user.id && b.kind === kind && b.ref === ref);
    if (idx >= 0) {
      db.bookmarks.splice(idx, 1);
      saveDb(db);
      return NextResponse.json({ ok: true, saved: false });
    }
    db.bookmarks.push({ id: uid(), userId: user.id, kind, ref, title: String(body.title || ''), meta: body.meta || {}, createdAt: Date.now() });
    saveDb(db);
    return NextResponse.json({ ok: true, saved: true });
  }

  /* ---------- VIEW TRACKING / PROGRESS ---------- */
  if (action === 'content:view') {
    db.views = db.views || [];
    const id = String(body.id || '');
    if (!id) return NextResponse.json({ error: 'Не указан материал' }, { status: 400 });
    const existing = db.views.find(v => v.userId === user.id && v.contentId === id);
    if (existing) existing.count = (existing.count || 1) + 1, existing.updatedAt = Date.now();
    else db.views.push({ userId: user.id, contentId: id, count: 1, createdAt: Date.now() });
    saveDb(db);
    return NextResponse.json({ ok: true });
  }

  /* ---------- SELF DEADLINES / REMINDERS ---------- */
  if (action === 'reminder:add') {
    db.reminders = db.reminders || [];
    db.reminders.push({
      id: uid(), userId: user.id,
      title: String(body.title || '').slice(0, 120),
      at: Number(body.at) || Date.now() + 24 * 3600 * 1000,
      createdAt: Date.now(),
    });
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Напоминание добавлено' });
  }

  if (action === 'reminder:remove') {
    db.reminders = (db.reminders || []).filter(r => !(r.id === body.id && r.userId === user.id));
    saveDb(db);
    return NextResponse.json({ ok: true });
  }

  /* ---------- NOTIFICATIONS ---------- */
  if (action === 'notifications:read') {
    db.notifications = (db.notifications || []).map(n => (n.userId === user.id ? { ...n, read: true } : n));
    saveDb(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}

function queuedResultMessage(score, maxScore, passed) {
  return `Результат: ${score}/${maxScore} — ${passed ? 'Зачёт' : 'Незачёт'}`;
}
