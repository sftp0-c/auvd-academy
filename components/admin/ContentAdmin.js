'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Save, Trash2 } from 'lucide-react';
import { ROLE_LABELS, TYPE_LABELS, renderMarkdown } from './constants';

const EMPTY = { id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet', cover: '', published: true };

export default function ContentAdmin({ data, adminAction, reload }) {
  const all = (data.allContent || []).filter(c => c.type !== 'news');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const save = async () => {
    setBusy(true);
    await adminAction('content:save', form);
    setBusy(false);
    setForm(EMPTY);
    await reload();
  };

  const move = async (id, dir) => {
    const ids = all.map(c => c.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await adminAction('content:reorder', { ids });
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <div className="panel-title">
          <h2>{form.id ? 'Редактировать материал' : 'Новый материал'}</h2>
          <button className="btn-mini" onClick={() => setForm(EMPTY)}>Очистить</button>
        </div>
        <div className="form-grid">
          <label className="field">Тип
            <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
              {['lecture', 'guide', 'junior'].map(v => <option key={v} value={v}>{TYPE_LABELS[v]}</option>)}
            </select>
          </label>
          <label className="field">Доступ
            <select value={form.access} onChange={e => setForm({ ...form, access: e.target.value })}>
              {['public', 'cadet', 'instructor', 'leadership', 'admin'].map(v => <option key={v} value={v}>{ROLE_LABELS[v]}</option>)}
            </select>
          </label>
        </div>
        <label className="field">Название<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="field">Описание<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="field">Текст <small>Поддерживается Markdown: **жирный**, *курсив*, - списки, # заголовки</small>
          <textarea rows={7} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
        </label>
        {form.body && (
          <button className="btn-mini" style={{ marginBottom: 12 }} onClick={() => setPreview(v => !v)}>
            {preview ? 'Скрыть предпросмотр' : 'Предпросмотр'}
          </button>
        )}
        {preview && form.body && (
          <div className="md-preview" dangerouslySetInnerHTML={{ __html: renderMarkdown(form.body) }} />
        )}
        <label className="field">Ссылка на видео / источник <small>VK Видео, Rutube, YouTube или прямой .mp4/.webm</small>
          <input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="Вставьте ссылку на видео или документ" />
        </label>
        <label className="field">Обложка (URL) <small>Пусто — подставится обложка по умолчанию</small>
          <input value={form.cover} onChange={e => setForm({ ...form, cover: e.target.value })} placeholder="/uploads/..." />
        </label>
        <label className="leadership-override" style={{ marginBottom: 12 }}>
          <input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /> Опубликовано
        </label>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy} onClick={save}><Save size={15} /> Сохранить</button>
      </div>
      <div className="panel">
        <h2>Материалы <span className="count">{all.length}</span></h2>
        {all.map(c => (
          <div className="list-row wrap" key={c.id}>
            <span className="grow"><b>{c.title}</b><small>{TYPE_LABELS[c.type]} · {ROLE_LABELS[c.access]}{c.published === false ? ' · черновик' : ''}</small></span>
            <button className="btn-mini" title="Выше" onClick={() => move(c.id, -1)}><ChevronUp size={13} /></button>
            <button className="btn-mini" title="Ниже" onClick={() => move(c.id, 1)}><ChevronDown size={13} /></button>
            <button className="btn-mini" onClick={() => setForm({ ...c, published: c.published !== false, cover: c.cover || '' })}><Pencil size={13} /></button>
            <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить «${c.title}»?`)) { await adminAction('content:delete', { id: c.id }); await reload(); } }}><Trash2 size={13} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
