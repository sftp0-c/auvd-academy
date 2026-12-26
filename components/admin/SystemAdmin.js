'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Download, RefreshCw, Save, Upload } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

const SECTIONS = [
  ['settings', 'Настройки сайта (settings)'],
  ['ranks', 'Правила повышений и справочник баллов (ranks)'],
  ['mapPoints', 'Метки карты (mapPoints)'],
  ['permissions', 'Права ролей (permissions)'],
  ['criteria', 'Критерии обзвонов (criteria)'],
  ['interviewQuestions', 'Вопросы обзвонов (interviewQuestions)'],
  ['exams', 'Экзамены и вопросы (exams)'],
  ['content', 'Материалы, лекции, новости (content)'],
];

export default function SystemAdmin({ adminAction, reload }) {
  const [data, setData] = useState(null);
  const [key, setKey] = useState('settings');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await apiFetch('/api/admin?what=backup', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok && j.backup) {
        setData(j.backup);
        setText(JSON.stringify(j.backup[key] ?? {}, null, 2));
      }
    } catch {}
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);
  useEffect(() => {
    if (data) { setText(JSON.stringify(data[key] ?? {}, null, 2)); setMsg(''); setErr(''); }
  }, [key]);

  const apply = async () => {
    setErr(''); setMsg('');
    let parsed;
    try { parsed = JSON.parse(text); } catch { setErr('Некорректный JSON — проверьте запятые и кавычки'); return; }
    if (!confirm(`Применить изменения в разделе «${key}»? Они сразу попадут на сайт.`)) return;
    setBusy(true);
    const r = await adminAction('system:save', { [key]: parsed }, true);
    setBusy(false);
    if (r?.ok) {
      setMsg(`Сохранено: ${key}. Обновите страницу, если изменения не видны сразу.`);
      await load();
      await reload?.();
    } else setErr(r?.error || 'Ошибка сохранения');
  };

  const downloadJson = () => {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `auvd-${key}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const uploadJson = file => {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => { setText(String(fr.result || '')); setMsg('Файл загружен в редактор — проверьте и нажмите «Применить».'); };
    fr.readAsText(file);
  };

  const resetCache = async () => {
    if (!confirm('Сбросить активные попытки экзаменов и кулдауны у всех пользователей?')) return;
    setBusy(true);
    const r = await adminAction('cache:reset', {}, true);
    setBusy(false);
    if (r?.ok) setMsg(r.message || 'Сброшено'); else setErr(r?.error || 'Ошибка');
  };

  const sizeInfo = useMemo(() => {
    try { return `${text.length.toLocaleString('ru-RU')} символов JSON`; } catch { return ''; }
  }, [text]);

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <h2>Система: прямые правки данных</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Расширенный инструмент разработчика: позволяет править любые разделы базы напрямую через JSON
          (то, для чего ещё нет формы в других вкладках). Будьте аккуратны: изменения применяются сразу.
        </p>
        <div className="row-buttons" style={{ marginBottom: 12 }}>
          <button className="btn-mini" onClick={load}><RefreshCw size={13} /> Перечитать из базы</button>
          <button className="btn-mini" onClick={downloadJson}><Download size={13} /> Скачать {key}.json</button>
          <label className="btn-mini" style={{ cursor: 'pointer' }}>
            <Upload size={13} /> Загрузить файл в редактор
            <input type="file" accept="application/json,.json" hidden onChange={e => { uploadJson(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button className="btn-mini danger" onClick={resetCache} disabled={busy}><RefreshCw size={13} /> Сбросить активные попытки и кулдауны</button>
        </div>
        <div className="form-grid">
          <label className="field">Раздел базы
            <select value={key} onChange={e => setKey(e.target.value)}>
              {SECTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="field">Справка
            <input value={sizeInfo} readOnly />
          </label>
        </div>
        {msg && <div className="notice" style={{ marginBottom: 10 }}>{msg}</div>}
        {err && <div className="notice is-error" style={{ marginBottom: 10 }}>{err}</div>}
        <label className="field">JSON: {key}
          <textarea rows={20} value={text} onChange={e => setText(e.target.value)} spellCheck={false} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} />
        </label>
        <div className="row-buttons">
          <button className="btn btn-primary" onClick={apply} disabled={busy}><Check size={15} /> {busy ? 'Сохранение...' : 'Применить изменения'}</button>
        </div>
      </div>

      <div className="panel">
        <h2>Экспорт отчётности (CSV)</h2>
        <p className="muted" style={{ marginTop: 0 }}>Выгрузки открываются в Excel/Google Sheets с кириллицей.</p>
        <div className="row-buttons">
          <a className="btn-mini" href={withBase('/api/export?what=members')}><Download size={13} /> Состав</a>
          <a className="btn-mini" href={withBase('/api/export?what=results')}><Download size={13} /> Результаты</a>
          <a className="btn-mini" href={withBase('/api/export?what=ranks')}><Download size={13} /> Журнал баллов</a>
          <a className="btn-mini" href={withBase('/api/export?what=applications')}><Download size={13} /> Заявки</a>
        </div>
      </div>
    </div>
  );
}
