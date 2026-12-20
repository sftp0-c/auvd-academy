'use client';

import { UserRound } from 'lucide-react';

export default function UsersAdmin({ data, postAction, onOpenDossier }) {
  const members = data.members || [];
  return (
    <div className="panel">
      <h2>Состав академии <span className="count">{members.length}</span></h2>
      {members.map(m => (
        <div className="member-editor" key={m.id}>
          <span className="avatar">{String(m.name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
          <span className="who">
            <b>{m.characterName || m.name}</b>
            <small>{(m.login || m.email) || '—'}{m.staticId ? ' · ' + m.staticId : ''}</small>
          </span>
          <div className="member-inputs">
            <select defaultValue={m.role}>
              <option value="cadet">Курсант</option>
              <option value="instructor">Инструктор</option>
              <option value="leadership">Руководство</option>
              <option value="admin">Администратор</option>
            </select>
            <input aria-label="Звание" defaultValue={m.rank || ''} placeholder="Звание" />
            <input aria-label="Отдел" defaultValue={m.department || ''} placeholder="Отдел" />
            <button className="btn-mini" onClick={e => {
              const row = e.currentTarget.closest('.member-editor');
              const sel = row.querySelector('select').value;
              const [rank, department] = [...row.querySelectorAll('input')].map(i => i.value);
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
      {!members.length && <div className="empty">Пользователей нет.</div>}
    </div>
  );
}
