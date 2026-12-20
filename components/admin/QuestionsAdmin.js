'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react';

export default function QuestionsAdmin({ data, adminAction, reload }) {
  const questions = data.interviewQuestions || [];
  const [form, setForm] = useState({ id: '', text: '', category: '' });
  const [criteria, setCriteria] = useState(data.criteria || []);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setCriteria(data.criteria || []); }, [data.criteria]);

  const saveQ = async () => {
    if (!form.text.trim()) return;
    setBusy(true);
    await adminAction('question:save', form);
    setBusy(false);
    setForm({ id: '', text: '', category: '' });
    await reload();
  };

  const move = async (idx, dir) => {
    const next = [...questions];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    await adminAction('question:reorder', { ids: next.map(q => q.id) });
    await reload();
  };

  const saveCriteria = async () => {
    await adminAction('criteria:save', { criteria });
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Контрольные вопросы <span className="count">{questions.length}</span></h2>
        <div className="q-edit-list">
          {questions.map((q, i) => (
            <div className="q-edit-row" key={q.id}>
              <span className="q-edit-num">{i + 1}</span>
              <span className="q-edit-text">{q.text}{q.category ? <em> · {q.category}</em> : ''}</span>
              <button className="btn-mini" onClick={() => move(i, -1)} title="Выше"><ChevronUp size={13} /></button>
              <button className="btn-mini" onClick={() => move(i, 1)} title="Ниже"><ChevronDown size={13} /></button>
              <button className="btn-mini" onClick={() => setForm({ id: q.id, text: q.text, category: q.category || '' })}><Pencil size={13} /></button>
              <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить вопрос?')) { await adminAction('question:delete', { id: q.id }); await reload(); } }}><Trash2 size={13} /></button>
            </div>
          ))}
          {!questions.length && <div className="empty">Вопросов пока нет.</div>}
        </div>

        <div className="add-box">
          <label className="field">Текст вопроса<textarea rows={2} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} /></label>
          <label className="field">Категория (необязательно)<input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="RP-термины, Законодательство..." /></label>
          <div className="row-buttons">
            <button className="btn btn-primary" disabled={busy || !form.text.trim()} onClick={saveQ}>
              <Check size={15} /> {form.id ? 'Сохранить вопрос' : 'Добавить вопрос'}
            </button>
            {form.id && <button className="btn-mini" onClick={() => setForm({ id: '', text: '', category: '' })}><X size={13} /> Отмена</button>}
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>Критерии оценочного листа</h2>
        <p className="muted" style={{ marginTop: 0 }}>Используются в оценочном листе при обзвоне. Максимум баллов по каждому критерию можно менять.</p>
        {criteria.map((c, i) => (
          <div className="criterion-edit" key={c.id || i}>
            <input value={c.title} onChange={e => setCriteria(prev => prev.map((x, k) => k === i ? { ...x, title: e.target.value } : x))} />
            <input type="number" min="1" max="10" value={c.max} onChange={e => setCriteria(prev => prev.map((x, k) => k === i ? { ...x, max: Number(e.target.value) || 1 } : x))} aria-label="Максимум" />
            <button className="btn-mini danger" onClick={() => setCriteria(prev => prev.filter((_, k) => k !== i))}><Trash2 size={13} /></button>
          </div>
        ))}
        <div className="row-buttons" style={{ marginTop: 10 }}>
          <button className="btn-mini" onClick={() => setCriteria(prev => [...prev, { id: 'c' + Date.now(), title: 'Новый критерий', max: 5 }])}><Plus size={13} /> Добавить критерий</button>
          <button className="btn btn-primary" onClick={saveCriteria}><Save size={14} /> Сохранить критерии</button>
        </div>
        <div className="total" style={{ marginTop: 14 }}>
          <span>МАКСИМУМ</span>
          <strong>{criteria.reduce((s, c) => s + (Number(c.max) || 0), 0)}</strong>
        </div>
      </div>
    </div>
  );
}
