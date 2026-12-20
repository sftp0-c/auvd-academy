'use client';

import { X } from 'lucide-react';

export default function NotificationsPanel({ notifications, onClose, onRead, onOpen }) {
  return (
    <>
      <button className="backdrop" style={{ zIndex: 55 }} onClick={onClose} aria-label="Закрыть" />
      <aside className="notif-panel" role="dialog" aria-label="Уведомления">
        <div className="notif-head">
          <b>Уведомления</b>
          <button className="ghost-btn" onClick={onClose} aria-label="Закрыть"><X size={14} /></button>
        </div>
        <div className="notif-body">
          {notifications.length ? notifications.map(n => (
            <div
              className={`notif-item ${n.read ? '' : 'is-unread'} ${n.link && onOpen ? 'is-clickable' : ''}`}
              key={n.id}
              onClick={() => { if (n.link && onOpen) onOpen(n); }}
              role={n.link && onOpen ? 'button' : undefined}
              tabIndex={n.link && onOpen ? 0 : undefined}
              onKeyDown={e => { if (n.link && onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(n); } }}
            >
              <span className="notif-bullet" />
              <div>
                <b>{n.title}</b>
                {n.text && <p>{n.text}</p>}
                <small>{new Date(n.createdAt).toLocaleString('ru-RU')}</small>
              </div>
            </div>
          )) : <div className="empty">Пока нет уведомлений.</div>}
        </div>
        {notifications.some(n => !n.read) && (
          <button className="btn-mini" style={{ margin: '0 16px 14px' }} onClick={onRead}>Отметить прочитанными</button>
        )}
      </aside>
    </>
  );
}
