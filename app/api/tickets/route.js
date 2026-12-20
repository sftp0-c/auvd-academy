import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { isStaff, isAdmin } from '@/lib/access';
import { can } from '@/lib/permissions';
import { audit } from '@/lib/audit';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  TICKET_ALLOWED_STATUSES,
  TICKET_CLOSED_STATUSES,
  TICKET_STATUS_LABELS,
  appendSystemMessage,
  memberDisplayName,
  nextTicketNumber,
  ticketDetail,
  ticketSummary,
  upsertTicketNotification,
} from '@/lib/tickets';

const err = (error, status = 400) => NextResponse.json({ error }, { status });

function canManage(role, db) {
  return isAdmin(role) || (isStaff(role) && can(role, 'applications:respond', db));
}

function buildUsersMap(db) {
  return new Map((db.users || []).map(u => [u.id, u]));
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  const staff = isStaff(user.role);
  const manage = canManage(user.role, db);
  const usersMap = buildUsersMap(db);
  const id = request.nextUrl.searchParams.get('id');
  const markRead = request.nextUrl.searchParams.get('markRead') === '1';

  const visible = (db.applications || []).filter(a => staff || a.memberId === user.id);

  if (id) {
    const app = visible.find(a => a.id === id);
    if (!app) return err('Тикет не найден', 404);
    if (markRead) {
      app.readBy = app.readBy || {};
      app.readBy[user.id] = Date.now();
      saveDb(db);
    }
    return NextResponse.json({
      ticket: ticketDetail(app, user, staff, usersMap),
      canManage: manage,
      isAdmin: isAdmin(user.role),
      staff,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const tickets = visible
    .map(a => ticketSummary(a, user, staff, usersMap))
    .sort((a, b) => {
      if (a.closed !== b.closed) return a.closed ? 1 : -1;
      return (b.lastMessageAt || 0) - (a.lastMessageAt || 0);
    });

  const staffList = staff
    ? (db.users || [])
        .filter(u => isStaff(u.role))
        .map(u => ({ id: u.id, name: memberDisplayName(u), role: u.role }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    : [];

  return NextResponse.json({
    tickets,
    staffList,
    courses: (db.settings && db.settings.courses) || ['Вводный курс АУВД'],
    canManage: manage,
    isAdmin: isAdmin(user.role),
    staff,
    totalUnread: tickets.reduce((s, t) => s + (t.unreadCount || 0), 0),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }

  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  const staff = isStaff(user.role);
  const manage = canManage(user.role, db);
  const usersMap = buildUsersMap(db);
  const action = body.action;
  const now = Date.now();
  const actorName = memberDisplayName(user);

  if (action === 'ticket:create') {
    const rl = checkRateLimit(`ticket:create:${user.id}`, { windowMs: 15 * 60_000, max: 10 });
    if (!rl.ok) return err(`Слишком много заявок. Повторите через ${rl.retryAfterSec} сек.`, 429);

    const course = String(body.course || '').trim().slice(0, 200);
    const note = String(body.note || '').trim().slice(0, 2000);
    const medium = String(body.medium || '').trim().slice(0, 80);
    if (!course) return err('Выберите курс');

    const num = nextTicketNumber(db.applications);
    const messages = [];
    if (note) {
      messages.push({
        id: uid(),
        authorId: user.id,
        authorName: actorName,
        authorRole: user.role,
        text: note,
        kind: 'message',
        internal: false,
        createdAt: now,
      });
    }

    const app = {
      id: uid(),
      ticketNumber: num,
      memberId: user.id,
      memberName: user.name,
      memberNick: user.characterName || '',
      course,
      note: note.slice(0, 500),
      medium,
      status: 'pending',
      answer: '',
      scheduledAt: 0,
      answeredBy: '',
      answeredAt: 0,
      assignedTo: '',
      assignedName: '',
      messages,
      readBy: { [user.id]: now },
      createdAt: now,
      updatedAt: now,
      lastMessageAt: now,
    };
    db.applications = db.applications || [];
    db.applications.push(app);

    for (const u of db.users || []) {
      if (isStaff(u.role) && u.id !== user.id) {
        upsertTicketNotification(
          db,
          u.id,
          app.id,
          `Новая заявка #${num}`,
          `${actorName}: ${course}${medium ? ` (${medium})` : ''}`
        );
      }
    }
    audit(db, user, 'application:create', `#${num} ${course}`);
    saveDb(db);
    return NextResponse.json({
      ok: true,
      message: `Заявка #${num} создана`,
      id: app.id,
      ticket: ticketDetail(app, user, staff, usersMap),
    }, { status: 201 });
  }

  const app = (db.applications || []).find(a => a.id === body.id);
  if (!app) return err('Тикет не найден', 404);
  const isOwner = app.memberId === user.id;
  if (!staff && !isOwner) return err('Недостаточно прав', 403);

  if (action === 'ticket:read') {
    app.readBy = app.readBy || {};
    app.readBy[user.id] = now;
    saveDb(db);
    return NextResponse.json({ ok: true });
  }

  if (action === 'ticket:message') {
    const rl = checkRateLimit(`ticket:msg:${user.id}`, { windowMs: 60_000, max: 30 });
    if (!rl.ok) return err(`Слишком частая отправка. Подождите ${rl.retryAfterSec} сек.`, 429);

    const text = String(body.text || '').trim().slice(0, 2000);
    if (!text) return err('Введите сообщение');
    const internal = Boolean(body.internal) && staff;

    if (TICKET_CLOSED_STATUSES.has(app.status) && !internal) {
      if (!manage) {
        return err('Тикет закрыт. Создайте новую заявку, если остались вопросы.', 409);
      }
    }

    app.messages = app.messages || [];
    const msg = {
      id: uid(),
      authorId: user.id,
      authorName: actorName,
      authorRole: user.role,
      text,
      kind: 'message',
      internal,
      createdAt: now,
    };
    app.messages.push(msg);
    if (app.messages.length > 300) app.messages = app.messages.slice(-300);

    app.updatedAt = now;
    app.lastMessageAt = now;
    app.readBy = app.readBy || {};
    app.readBy[user.id] = now;

    if (staff && !internal) {
      app.answer = text.slice(0, 1000);
      app.answeredBy = actorName;
      app.answeredAt = now;
    }

    const preview = text.length > 100 ? text.slice(0, 100) + '…' : text;
    if (internal) {
      for (const u of db.users || []) {
        if (isStaff(u.role) && u.id !== user.id) {
          upsertTicketNotification(
            db,
            u.id,
            app.id,
            `Заметка в тикете #${app.ticketNumber}`,
            `${actorName}: ${preview}`
          );
        }
      }
    } else if (staff && !isOwner) {
      upsertTicketNotification(
        db,
        app.memberId,
        app.id,
        `Ответ по заявке #${app.ticketNumber}`,
        `${actorName} (${app.course}): ${preview}`
      );
    } else {
      const recipients = app.assignedTo && app.assignedTo !== user.id
        ? [app.assignedTo]
        : (db.users || []).filter(u => isStaff(u.role) && u.id !== user.id).map(u => u.id);
      for (const rid of recipients) {
        upsertTicketNotification(
          db,
          rid,
          app.id,
          `Новое сообщение в тикете #${app.ticketNumber}`,
          `${actorName}: ${preview}`
        );
      }
    }

    saveDb(db);
    return NextResponse.json({
      ok: true,
      ticket: ticketDetail(app, user, staff, usersMap),
    });
  }

  if (action === 'ticket:claim') {
    if (!manage) return err('Недостаточно прав', 403);
    const unassign = Boolean(body.unassign);
    if (unassign) {
      app.assignedTo = '';
      app.assignedName = '';
      appendSystemMessage(app, actorName, `${actorName} снял(а) с себя заявку`, now);
    } else {
      app.assignedTo = user.id;
      app.assignedName = actorName;
      appendSystemMessage(app, actorName, `${actorName} взял(а) заявку в работу`, now);
    }
    app.readBy = app.readBy || {};
    app.readBy[user.id] = now;
    audit(db, user, 'application:claim', `#${app.ticketNumber} ${unassign ? 'unassign' : actorName}`);
    saveDb(db);
    return NextResponse.json({
      ok: true,
      message: unassign ? 'Ответственный снят' : 'Заявка взята в работу',
      ticket: ticketDetail(app, user, staff, usersMap),
    });
  }

  if (action === 'ticket:update') {
    if (!manage) return err('Недостаточно прав', 403);
    const changes = [];

    if ('status' in body && body.status !== undefined) {
      if (!TICKET_ALLOWED_STATUSES.includes(body.status)) return err('Недопустимый статус');
      if (app.status !== body.status) {
        app.status = body.status;
        app.answeredBy = actorName;
        app.answeredAt = now;
        changes.push(`статус: ${TICKET_STATUS_LABELS[body.status]}`);
      }
    }

    if ('scheduledAt' in body && body.scheduledAt !== undefined) {
      const nextTs = Number(body.scheduledAt) || 0;
      if ((Number(app.scheduledAt) || 0) !== nextTs) {
        app.scheduledAt = nextTs;
        if (nextTs > 0) {
          const whenStr = new Date(nextTs).toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
          });
          changes.push(`назначено время: ${whenStr}`);
        } else {
          changes.push('время снято');
        }
      }
    }

    if ('assignedTo' in body && body.assignedTo !== undefined) {
      const nextAssigneeId = String(body.assignedTo || '').trim();
      if ((app.assignedTo || '') !== nextAssigneeId) {
        if (!nextAssigneeId) {
          app.assignedTo = '';
          app.assignedName = '';
          changes.push('ответственный снят');
        } else {
          const assignee = usersMap.get(nextAssigneeId);
          if (!assignee || !isStaff(assignee.role)) return err('Ответственный не найден');
          app.assignedTo = assignee.id;
          app.assignedName = memberDisplayName(assignee);
          changes.push(`ответственный: ${app.assignedName}`);
        }
      }
    }

    if (changes.length) {
      appendSystemMessage(app, actorName, `${actorName} обновил(а) заявку: ${changes.join(', ')}`, now);
      if (app.memberId !== user.id) {
        upsertTicketNotification(
          db,
          app.memberId,
          app.id,
          `Заявка #${app.ticketNumber} обновлена`,
          `Курс «${app.course}» — ${changes.join(', ')}.`
        );
      }
      audit(db, user, 'application:status', `#${app.ticketNumber} ${changes.join('; ')}`);
    }

    app.readBy = app.readBy || {};
    app.readBy[user.id] = now;
    saveDb(db);
    return NextResponse.json({
      ok: true,
      message: changes.length ? 'Изменения сохранены' : 'Без изменений',
      ticket: ticketDetail(app, user, staff, usersMap),
    });
  }

  if (action === 'ticket:delete') {
    if (!isAdmin(user.role)) return err('Недостаточно прав', 403);
    const idx = db.applications.findIndex(a => a.id === app.id);
    if (idx >= 0) db.applications.splice(idx, 1);
    audit(db, user, 'application:delete', `#${app.ticketNumber} ${app.course}`);
    saveDb(db);
    return NextResponse.json({ ok: true, message: `Тикет #${app.ticketNumber} удалён` });
  }

  return err('Неизвестное действие');
}
