'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/basePath';

export default function AuditAdmin() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/admin?what=audit', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { setRows(j.audit || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="panel">
      <h2>Журнал действий администраторов</h2>
      {loading ? <div className="empty">Загрузка...</div> : rows.length ? rows.map(a => (
        <div className="list-row" key={a.id}>
          <span className="grow">
            <b>{a.action} — {a.target}</b>
            <small>{a.userName} · {new Date(a.createdAt).toLocaleString('ru-RU')} {a.details ? `· ${a.details}` : ''}</small>
          </span>
        </div>
      )) : <div className="empty">Записей пока нет.</div>}
    </div>
  );
}
