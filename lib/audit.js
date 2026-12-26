import { uid } from './auth';
import { schedulePush } from './push';

export function audit(db, user, action, target, details = '') {
  db.audit = db.audit || [];
  db.audit.push({
    id: uid(),
    userId: user?.id || '',
    userName: user?.name || 'Система',
    action,
    target: String(target || '').slice(0, 160),
    details: String(details || '').slice(0, 300),
    createdAt: Date.now(),
  });
  if (db.audit.length > 500) db.audit = db.audit.slice(-500);
}

export function notify(db, userId, title, text, link = '') {
  db.notifications = db.notifications || [];
  db.notifications.push({ id: uid(), userId, title, text, link, read: false, createdAt: Date.now() });
  if (db.notifications.length > 1000) db.notifications = db.notifications.slice(-1000);
  try { schedulePush(db, userId, title, text, link); } catch {}
}
