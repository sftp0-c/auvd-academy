'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';

export default function GlossaryAdmin({ adminAction, prefill, onClearPrefill }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ id: '', q: '', a: '', fromUnansweredId: '' });
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/glossary', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) setList(j.glossary || []);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (prefill?.q) {
      setForm({ id: '', q: prefill.q, a: '', fromUnansweredId: prefill.id || '' });
      onClearPrefill?.();
    }
  }, [prefill, onClearPrefill]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter(g => `${g.q} ${g.a}`.toLowerCase().includes(s));
  }, [list, q]);

  const save = async () => {
    if (!form.q.trim() || !form.a.trim()) return;
    setBusy(true);
    await adminAction('glossary:save', form);
    setBusy(false);
    setForm({ id: '', q: '', a: '', fromUnansweredId: '' });
    await load();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Глоссарий Атласа <span className="count">{list.length}</span></h2>
        <label className="searchbox" style={{ marginBottom: 14 }}>
          <input placeholder="Поиск по терминам..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <div className="q-edit-list" style={{ maxHeight: 520, overflowY: 'auto' }}>
          {filtered.map(g => (
            <div className="q-edit-row" key={g.id}>
              <span className="q-edit-text"><b>{g.q}</b></span>
              <button className="btn-mini" onClick={() => setForm({ id: g.id, q: g.q, a: g.a, fromUnansweredId: '' })}><Pencil size={13} /></button>
              <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить термин?')) { await adminAction('glossary:delete', { id: g.id }); await load(); } }}><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <h2>{form.id ? 'Редактировать термин' : form.fromUnansweredId ? 'Ответ на вопрос из Атласа' : 'Новый термин'}</h2>
        <label className="field">Вопрос<textarea rows={2} value={form.q} onChange={e => setForm({ ...form, q: e.target.value })} placeholder="Что такое MG?" /></label>
        <label className="field">Ответ<textarea rows={8} value={form.a} onChange={e => setForm({ ...form, a: e.target.value })} placeholder="MG (MetaGaming) — ..." /></label>
        <div className="row-buttons">
          <button className="btn btn-primary" disabled={busy} onClick={save}><Save size={15} /> Сохранить</button>
          {(form.id || form.fromUnansweredId) && <button className="btn-mini" onClick={() => setForm({ id: '', q: '', a: '', fromUnansweredId: '' })}>Новый</button>}
        </div>
      </div>
    </div>
  );
}
