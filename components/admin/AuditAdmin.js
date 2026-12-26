'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';

function toCsv(rows) {
  const esc = v => {
    let s = String(v ?? '').replace(/\r?\n/g, ' ');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[;",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = ['Дата', 'Пользователь', 'Действие', 'Объект', 'Детали'];
  const lines = [head.join(';')];
  for (const a of rows) {
    lines.push([new Date(a.createdAt).toLocaleString('ru-RU'), a.userName, a.action, a.target, a.details].map(esc).join(';'));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export default function AuditAdmin() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(100);

  const load = useCallback(() => {
    setLoading(true);
    apiFetch('/api/admin?what=audit', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { setRows(j.audit || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter(a => `${a.action} ${a.target} ${a.userName} ${a.details || ''}`.toLowerCase().includes(s));
  }, [rows, q]);

  const shown = filtered.slice(0, limit);

  const download = () => {
    const blob = new Blob([toCsv(filtered)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `auvd-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="panel">
      <div className="panel-title">
        <h2>Журнал действий <span className="count">{filtered.length}</span></h2>
        <div className="row-buttons">
          <button className="btn-mini" onClick={load}>Обновить</button>
          <button className="btn-mini" onClick={download}><Download size={13} /> Скачать CSV</button>
        </div>
      </div>
      <div className="users-toolbar">
        <label className="searchbox" style={{ flex: 1, minWidth: 180 }}>
          <Search size={15} />
          <input placeholder="Поиск по журналу: действие, объект, пользователь..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
      </div>
      {loading ? <div className="empty">Загрузка...</div> : shown.length ? shown.map(a => (
        <div className="list-row" key={a.id}>
          <span className="grow">
            <b>{a.action} — {a.target}</b>
            <small>{a.userName} · {new Date(a.createdAt).toLocaleString('ru-RU')} {a.details ? `· ${a.details}` : ''}</small>
          </span>
        </div>
      )) : <div className="empty">Записей пока нет.</div>}
      {filtered.length > shown.length && (
        <button className="btn-mini" style={{ marginTop: 10 }} onClick={() => setLimit(l => l + 100)}>Показать ещё ({filtered.length - shown.length})</button>
      )}
    </div>
  );
}
