'use client';

import { useMemo, useState } from 'react';
import { Check, Search, UserRound, Users } from 'lucide-react';
import { USER_ROLES } from './constants';

export default function UsersAdmin({ data, postAction, onOpenDossier }) {
  const members = data.members || [];
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [bulk, setBulk] = useState({ role: '', rank: '', department: '' });
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return members.filter(m => {
      if (roleFilter === 'archived' && !m.archived) return false;
      if (roleFilter !== 'all' && roleFilter !== 'archived' && m.role !== roleFilter) return false;
      if (roleFilter !== 'archived' && m.archived) return false;
      if (!s) return true;
      return `${m.characterName} ${m.name} ${m.login} ${m.staticId} ${m.rank} ${m.department}`.toLowerCase().includes(s);
    });
  }, [members, q, roleFilter]);

  const toggle = id => setSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const allSelected = filtered.length > 0 && filtered.every(m => selected.has(m.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(filtered.map(m => m.id)));

  const applyBulk = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    const payload = { ids };
    if (bulk.role) payload.role = bulk.role;
    if (bulk.rank.trim()) payload.rank = bulk.rank.trim();
    if (bulk.department.trim()) payload.department = bulk.department.trim();
    if (Object.keys(payload).length === 1) return;
    setBusy(true);
    const ok = await postAction('member:bulk', payload);
    setBusy(false);
    if (ok) { setSelected(new Set()); setBulk({ role: '', rank: '', department: '' }); }
  };

  return (
    <div className="panel">
      <div className="panel-title">
        <h2>Состав академии <span className="count">{members.length}</span></h2>
      </div>

      <div className="users-toolbar">
        <label className="searchbox" style={{ flex: 1, minWidth: 180 }}>
          <Search size={15} />
          <input placeholder="Поиск: имя, ник, статик, звание, отдел..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} aria-label="Фильтр по роли">
          <option value="all">Все активные</option>
          {USER_ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          <option value="archived">Архив</option>
        </select>
        <span className="muted" style={{ fontSize: 11.5 }}>Найдено: {filtered.length}</span>
      </div>

      {selected.size > 0 && (
        <div className="bulk-bar">
          <b><Users size={14} /> Выбрано: {selected.size}</b>
          <select value={bulk.role} onChange={e => setBulk({ ...bulk, role: e.target.value })}>
            <option value="">Роль не менять</option>
            {USER_ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <input placeholder="Звание (если менять)" value={bulk.rank} onChange={e => setBulk({ ...bulk, rank: e.target.value })} />
          <input placeholder="Отдел (если менять)" value={bulk.department} onChange={e => setBulk({ ...bulk, department: e.target.value })} />
          <button className="btn-mini btn-primary" disabled={busy || (!bulk.role && !bulk.rank.trim() && !bulk.department.trim())} onClick={applyBulk}>
            <Check size={13} /> Применить к выбранным
          </button>
          <button className="btn-mini" onClick={() => setSelected(new Set())}>Сбросить выбор</button>
        </div>
      )}

      <div className="users-table">
        <div className="users-head">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Выбрать всех" />
          <span>Сотрудник</span><span>Роль · звание · отдел</span>
        </div>
        {filtered.map(m => (
          <div className="member-editor users-row" key={m.id}>
            <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} aria-label={`Выбрать ${m.name}`} />
            <span className="avatar">{String(m.characterName || m.name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
            <span className="who">
              <b>{m.characterName || m.name}{m.archived ? ' · архив' : ''}</b>
              <small>{(m.login || m.email) || '—'}{m.staticId ? ' · ' + m.staticId : ''}{m.course ? ` · ${m.course} курс` : ''}</small>
            </span>
            <div className="member-inputs">
              <select defaultValue={m.role} aria-label="Роль">
                {USER_ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <input aria-label="Звание" defaultValue={m.rank || ''} placeholder="Звание" />
              <input aria-label="Отдел" defaultValue={m.department || ''} placeholder="Отдел" />
              <button className="btn-mini" onClick={e => {
                const row = e.currentTarget.closest('.member-editor');
                const sel = row.querySelector('select').value;
                const [rank, department] = [...row.querySelectorAll('input:not([type=checkbox])')].map(i => i.value);
                postAction('member:update', { id: m.id, role: sel, rank, department });
              }}>Сохранить</button>
              {onOpenDossier && (
                <button className="btn-mini" onClick={() => onOpenDossier(m.id)} title="Открыть досье">
                  <UserRound size={13} /> Досье
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {!filtered.length && <div className="empty">Пользователей не найдено.</div>}
    </div>
  );
}
