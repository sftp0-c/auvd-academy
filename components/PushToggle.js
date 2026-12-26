'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing, Check, X } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

// Регистрирует service worker и отдаёт регистрацию (используется также для офлайн-кэша).
export async function ensureServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register(withBase('/sw.js'), { scope: withBase('/') });
    return reg;
  } catch { return null; }
}

export default function PushToggle({ member, compact = false }) {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState('default');
  const [subs, setSubs] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [message, setMessage] = useState('');
  const regRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!member) return;
    try {
      const res = await apiFetch('/api/push', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) {
        setEnabled(j.enabled !== false);
        setSubs(j.subscriptions || 0);
      }
    } catch {}
  }, [member]);

  useEffect(() => {
    const ok = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setSupported(ok);
    if (ok) setPermission(Notification.permission);
    if (member && ok) {
      ensureServiceWorker().then(reg => {
        regRef.current = reg;
        return reg?.pushManager?.getSubscription?.();
      }).then(sub => { if (sub) setSubs(1); refresh(); }).catch(() => {});
    } else if (member) {
      refresh();
    }
    // перехват навигации из пуша
    const onSwMessage = e => {
      if (e.data?.type === 'auvd:navigate' && e.data.url) {
        try { window.location.href = withBase(e.data.url); } catch {}
      }
    };
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [member, refresh]);

  if (!member) return null;
  if (!supported) {
    if (compact) return null;
    return (
      <div className="push-box">
        <div className="push-box-icon"><BellOff size={18} /></div>
        <div className="push-box-main">
          <b>Push-уведомления</b>
          <small>
            {isIos() && !isStandalone()
              ? 'На iPhone: откройте сайт в Safari → «Поделиться» → «На экран Домой», затем включите уведомления в установленном приложении.'
              : 'Этот браузер не поддерживает push-уведомления. Используйте Chrome, Яндекс или Edge.'}
          </small>
        </div>
      </div>
    );
  }

  const subscribe = async () => {
    setBusy(true); setMessage(''); setMsg('');
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') { setMessage('Разрешение на уведомления отклонено в браузере'); setBusy(false); return; }
      const reg = regRef.current || await ensureServiceWorker();
      if (!reg) throw new Error('Service worker не зарегистрирован');
      const keyRes = await apiFetch('/api/push', { cache: 'no-store' });
      const keyJson = await keyRes.json();
      if (!keyRes.ok || !keyJson.publicKey) throw new Error(keyJson.error || 'Сервер не выдал ключ push');
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
        });
      }
      const res = await apiFetch('/api/push', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'subscribe', subscription: sub.toJSON() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка подписки');
      setSubs(j.count || 1);
      setMessage('Уведомления включены на этом устройстве');
      // тестовое уведомление сразу
      apiFetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test' }) }).catch(() => {});
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Не удалось включить уведомления');
    } finally { setBusy(false); }
  };

  const unsubscribe = async () => {
    setBusy(true); setMessage('');
    try {
      const reg = regRef.current || await ensureServiceWorker();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint || '';
      if (sub) await sub.unsubscribe().catch(() => {});
      const res = await apiFetch('/api/push', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unsubscribe', endpoint }),
      });
      const j = await res.json();
      setSubs(0);
      setMessage(j.message || 'Уведомления отключены');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Ошибка отключения');
    } finally { setBusy(false); }
  };

  if (compact) {
    return (
      <button
        type="button"
        className={`push-mini ${subs > 0 ? 'is-on' : ''}`}
        disabled={busy}
        onClick={subs > 0 ? unsubscribe : subscribe}
        title={subs > 0 ? 'Push-уведомления включены — нажмите, чтобы отключить' : 'Включить push-уведомления'}
      >
        {subs > 0 ? <BellRing size={14} /> : <Bell size={14} />}
      </button>
    );
  }

  return (
    <div className={`push-box ${subs > 0 ? 'is-on' : ''}`}>
      <div className="push-box-icon">{subs > 0 ? <BellRing size={18} /> : <Bell size={18} />}</div>
      <div className="push-box-main">
        <b>Push-уведомления {subs > 0 ? <span className="pill approved">включены</span> : null}</b>
        <small>
          Приходят даже при закрытой вкладке: ответы по заявкам, новые события, результаты экзаменов, повышения{enabled ? '' : ' (рассылка отключена администратором)'}.
        </small>
        {message && <div className="push-box-msg">{message}</div>}
      </div>
      <button type="button" className={`btn-mini ${subs > 0 ? 'danger' : 'btn-primary'}`} disabled={busy || !enabled} onClick={subs > 0 ? unsubscribe : subscribe}>
        {subs > 0 ? <><BellOff size={13} /> Отключить</> : <><Bell size={13} /> Включить</>}
      </button>
    </div>
  );
}
