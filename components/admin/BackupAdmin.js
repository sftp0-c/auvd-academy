'use client';

import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';

export default function BackupAdmin({ adminAction, reload }) {
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const download = async () => {
    const res = await apiFetch('/api/admin?what=backup', { cache: 'no-store' });
    const j = await res.json();
    const blob = new Blob([JSON.stringify(j.backup, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `auvd-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const restore = async () => {
    if (!json.trim()) return;
    if (!confirm('Заменить данные сайта содержимым файла? Текущие данные будут перезаписаны.')) return;
    setBusy(true);
    const r = await adminAction('backup:import', { json }, true);
    setBusy(false);
    setMsg(r?.ok ? 'Данные восстановлены' : (r?.error || 'Ошибка восстановления'));
    if (r?.ok) { setJson(''); await reload(); }
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Выгрузка</h2>
        <p className="muted">Скачайте полную резервную копию данных из SQLite: пользователи, контент, экзамены, отчёты, настройки.</p>
        <button className="btn btn-primary" onClick={download}><Download size={15} /> Скачать резервную копию</button>
      </div>
      <div className="panel">
        <h2>Восстановление</h2>
        <p className="muted">Вставьте содержимое файла резервной копии. Данные будут заменены.</p>
        <label className="field">JSON резервной копии<textarea rows={8} value={json} onChange={e => setJson(e.target.value)} /></label>
        {msg && <div className="notice">{msg}</div>}
        <button className="btn btn-primary" disabled={busy || !json.trim()} onClick={restore}><Upload size={15} /> Восстановить данные</button>
      </div>
    </div>
  );
}
