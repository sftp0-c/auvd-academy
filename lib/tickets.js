import crypto from 'node:crypto';
import { schedulePush } from './push';

export const TICKET_STATUS_LABELS = {
  pending: 'Ожидает',
  approved: 'Одобрена',
  rejected: 'Отклонена',
  completed: 'Завершена',
};

export const TICKET_ALLOWED_STATUSES = ['pending', 'approved', 'rejected', 'completed'];
export const TICKET_CLOSED_STATUSES = new Set(['rejected', 'completed']);

function newId() {
  return crypto.randomUUID();
}

export function memberDisplayName(user, fallback = 'Пользователь') {
  return user?.characterName || user?.name || user?.login || fallback;
}

export function nextTicketNumber(apps) {
  let max = 0;
  for (const a of apps || []) {
    const n = Number(a?.ticketNumber) || 0;
    if (n > max) max = n;
  }
  return max + 1;
}

export function ensureTicketFields(a, fallbackNum) {
  let changed = false;
  if (!('medium' in a)) { a.medium = ''; changed = true; }
  if (!('answer' in a)) { a.answer = ''; changed = true; }
  if (!('scheduledAt' in a)) { a.scheduledAt = 0; changed = true; }
  if (!('answeredBy' in a)) { a.answeredBy = ''; changed = true; }
  if (!('answeredAt' in a)) { a.answeredAt = 0; changed = true; }
  if (!Number.isInteger(a.ticketNumber) || a.ticketNumber <= 0) {
    a.ticketNumber = fallbackNum;
    changed = true;
  }
  if (!('assignedTo' in a)) { a.assignedTo = ''; changed = true; }
  if (!('assignedName' in a)) { a.assignedName = ''; changed = true; }
  if (!a.readBy || typeof a.readBy !== 'object' || Array.isArray(a.readBy)) {
    a.readBy = {};
    if (a.memberId && a.createdAt) a.readBy[a.memberId] = a.createdAt;
    changed = true;
  }
  if (!Array.isArray(a.messages)) {
    const msgs = [];
    if (String(a.note || '').trim()) {
      msgs.push({
        id: newId(),
        authorId: a.memberId || '',
        authorName: a.memberNick || a.memberName || 'Курсант',
        authorRole: 'cadet',
        text: String(a.note).trim(),
        kind: 'message',
        internal: false,
        createdAt: a.createdAt || Date.now(),
      });
    }
    if (String(a.answer || '').trim()) {
      msgs.push({
        id: newId(),
        authorId: '',
        authorName: a.answeredBy || 'Инструктор',
        authorRole: 'instructor',
        text: String(a.answer).trim(),
        kind: 'message',
        internal: false,
        createdAt: a.answeredAt || a.updatedAt || (a.createdAt ? a.createdAt + 1 : Date.now()),
      });
    }
    a.messages = msgs;
    changed = true;
  }
  if (!a.lastMessageAt) {
    const last = a.messages.length ? a.messages[a.messages.length - 1] : null;
    a.lastMessageAt = last?.createdAt || a.updatedAt || a.answeredAt || a.createdAt || Date.now();
    changed = true;
  }
  if (!a.updatedAt) {
    a.updatedAt = a.lastMessageAt || a.createdAt || Date.now();
    changed = true;
  }
  return changed;
}

export function visibleMessages(app, staff) {
  return (app?.messages || []).filter(m => staff || !m.internal);
}

export function ticketUnreadCount(app, userId, staff) {
  if (!userId || !app) return 0;
  const lastRead = Number(app.readBy?.[userId]) || 0;
  const msgs = visibleMessages(app, staff);
  const unreadMsgs = msgs.filter(
    m => m.kind !== 'system' && m.authorId !== userId && (m.createdAt || 0) > lastRead
  ).length;
  if (unreadMsgs > 0) return unreadMsgs;
  // New ticket without initial comment still appears unread to staff until opened
  if (staff && app.memberId !== userId && lastRead === 0 && app.status === 'pending') {
    return 1;
  }
  return 0;
}

export function totalUnreadTickets(db, user, staff) {
  if (!user) return 0;
  let sum = 0;
  for (const a of db.applications || []) {
    if (!staff && a.memberId !== user.id) continue;
    sum += ticketUnreadCount(a, user.id, staff);
  }
  return sum;
}

export function ticketSummary(app, user, staff, usersMap) {
  const owner = usersMap?.get(app.memberId);
  const assignee = app.assignedTo ? usersMap?.get(app.assignedTo) : null;
  const msgs = visibleMessages(app, staff);
  const last = msgs.length ? msgs[msgs.length - 1] : null;
  return {
    id: app.id,
    ticketNumber: app.ticketNumber || 0,
    memberId: app.memberId,
    memberName: app.memberName || '',
    memberNick: app.memberNick || '',
    memberDisplayName: memberDisplayName(owner, app.memberNick || app.memberName || 'Курсант'),
    memberStaticId: owner?.staticId || '',
    memberRank: owner?.rank || '',
    memberRole: owner?.role || 'cadet',
    memberAvatar: owner?.avatarData || '',
    course: app.course || '',
    note: app.note || '',
    medium: app.medium || '',
    status: app.status || 'pending',
    closed: TICKET_CLOSED_STATUSES.has(app.status),
    scheduledAt: Number(app.scheduledAt) || 0,
    answer: app.answer || '',
    answeredBy: app.answeredBy || '',
    answeredAt: Number(app.answeredAt) || 0,
    assignedTo: app.assignedTo || '',
    assignedName: assignee ? memberDisplayName(assignee, app.assignedName) : (app.assignedName || ''),
    createdAt: app.createdAt || 0,
    updatedAt: app.updatedAt || app.createdAt || 0,
    lastMessageAt: last?.createdAt || app.lastMessageAt || app.createdAt || 0,
    messagesCount: msgs.filter(m => m.kind !== 'system').length,
    unreadCount: ticketUnreadCount(app, user?.id, staff),
    lastMessage: last ? {
      text: String(last.text || '').slice(0, 140),
      authorName: last.authorName || '',
      authorRole: last.authorRole || '',
      kind: last.kind || 'message',
      internal: Boolean(last.internal),
      createdAt: last.createdAt || 0,
    } : null,
  };
}

export function ticketDetail(app, user, staff, usersMap) {
  return {
    ...ticketSummary(app, user, staff, usersMap),
    messages: visibleMessages(app, staff).map(m => ({
      id: m.id,
      authorId: m.authorId || '',
      authorName: m.authorName || '',
      authorRole: m.authorRole || '',
      text: m.text || '',
      kind: m.kind || 'message',
      internal: Boolean(m.internal),
      createdAt: m.createdAt || 0,
    })),
  };
}

export function appendSystemMessage(app, actorName, text, now = Date.now()) {
  app.messages = app.messages || [];
  app.messages.push({
    id: newId(),
    authorId: '',
    authorName: actorName || 'Система',
    authorRole: 'system',
    text: String(text || '').slice(0, 500),
    kind: 'system',
    internal: false,
    createdAt: now,
  });
  app.updatedAt = now;
  app.lastMessageAt = now;
}

export function upsertTicketNotification(db, userId, ticketId, title, text) {
  if (!userId) return;
  db.notifications = db.notifications || [];
  const link = `requests:${ticketId}`;
  const now = Date.now();
  const existing = [...db.notifications].reverse().find(n => n.userId === userId && !n.read && n.link === link);
  if (existing) {
    existing.title = title;
    existing.text = text;
    existing.createdAt = now;
  } else {
    db.notifications.push({ id: newId(), userId, title, text, link, read: false, createdAt: now });
  }
  if (db.notifications.length > 1000) db.notifications = db.notifications.slice(-1000);
  try { schedulePush(db, userId, title, text, link); } catch {}
}
