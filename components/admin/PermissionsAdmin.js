'use client';

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { PERMISSION_LABELS } from './constants';

export default function PermissionsAdmin({ data, adminAction, reload }) {
  const [perms, setPerms] = useState(data.permissions || {});
  useEffect(() => { setPerms(data.permissions || {}); }, [data.permissions]);

  const toggle = (role, id) => {
    setPerms(prev => {
      const cur = new Set(prev[role] || []);
      cur.has(id) ? cur.delete(id) : cur.add(id);
      return { ...prev, [role]: [...cur] };
    });
  };

  const save = async () => {
    await adminAction('permissions:save', { permissions: { instructor: perms.instructor || [], leadership: perms.leadership || [] } });
    await reload();
  };

  return (
    <div className="panel">
      <h2>Права доступа по ролям</h2>
      <p className="muted" style={{ marginTop: 0 }}>Администратор всегда имеет полные права. Настройте, что могут делать инструкторы и руководство.</p>
      <div className="perm-table">
        <div className="perm-head"><span>Действие</span><span>Инструктор</span><span>Руководство</span></div>
        {PERMISSION_LABELS.map(([id, label]) => (
          <div className="perm-row" key={id}>
            <span>{label}</span>
            <input type="checkbox" checked={(perms.instructor || []).includes(id)} onChange={() => toggle('instructor', id)} />
            <input type="checkbox" checked={(perms.leadership || []).includes(id)} onChange={() => toggle('leadership', id)} />
          </div>
        ))}
      </div>
      <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={save}><Save size={15} /> Сохранить права</button>
    </div>
  );
}
