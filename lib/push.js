// Web Push (VAPID) для уведомлений о заявках, событиях, ответах и результатах.
// Ключи VAPID хранятся в db.settings (генерируются автоматически при первом использовании).
import { generateVAPIDKeys, setVapidDetails, sendNotification } from 'web-push';
import { saveDb } from './store';

function normalizeKeys(keys) {
  if (!keys || typeof keys !== 'object') return null;
  if (!keys.endpoint || !keys.keys?.p256dh || !keys.keys?.auth) return null;
  return { endpoint: keys.endpoint, keys: { p256dh: keys.keys.p256dh, auth: keys.keys.auth } };
}

// Возвращает (и при необходимости создаёт) ключи VAPID.
export function ensureVapid(db) {
  if (!db || !db.settings) return null;
  const s = db.settings;
  const envPub = process.env.VAPID_PUBLIC_KEY;
  const envPriv = process.env.VAPID_PRIVATE_KEY;
  if (envPub && envPriv) return { publicKey: envPub, privateKey: envPriv };
  if (s.vapidPublicKey && s.vapidPrivateKey) return { publicKey: s.vapidPublicKey, privateKey: s.vapidPrivateKey };
  const generated = generateVAPIDKeys();
  s.vapidPublicKey = generated.publicKey;
  s.vapidPrivateKey = generated.privateKey;
  try { saveDb(db); } catch {}
  return generated;
}

function linkToUrl(link) {
  const raw = String(link || '');
  if (!raw) return '/';
  if (raw.startsWith('http')) return raw;
  const [kind, ...rest] = raw.split(':');
  const id = rest.join(':');
  if (kind === 'requests' && id) return `/?tab=requests&id=${encodeURIComponent(id)}`;
  if (kind === 'events' && id) return `/?tab=events&id=${encodeURIComponent(id)}`;
  if (kind === 'polls' && id) return `/?tab=polls&id=${encodeURIComponent(id)}`;
  return '/';
}

// Отправка пуша конкретному пользователю по его подпискам (fire-and-forget).
export function schedulePush(db, userId, title, text, link = '') {
  if (!db || db.settings?.pushEnabled === false) return;
  const subs = (db.pushSubs || []).filter(s => s.userId === userId);
  if (!subs.length) return;
  const keys = ensureVapid(db);
  if (!keys) return;
  const payload = JSON.stringify({ title: String(title || 'Академия УВД'), body: String(text || ''), url: linkToUrl(link), tag: `auvd-${link || title}` });
  setImmediate(async () => {
    try {
      setVapidDetails('mailto:admin@auvd.local', keys.publicKey, keys.privateKey);
      let dirty = false;
      for (const sub of subs) {
        try {
          await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 3600, urgency: 'normal' });
        } catch (e) {
          const code = Number(e?.statusCode) || 0;
          if (code === 404 || code === 410) {
            // подписка больше недействительна — удаляем
            db.pushSubs = (db.pushSubs || []).filter(s => s.endpoint !== sub.endpoint);
            dirty = true;
          }
        }
      }
      if (dirty) { try { saveDb(db); } catch {} }
    } catch {}
  });
}

export function pushCountFor(db, userId) {
  return (db.pushSubs || []).filter(s => s.userId === userId).length;
}

export { normalizeKeys };
