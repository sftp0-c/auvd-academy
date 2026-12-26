'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Save, Trash2 } from 'lucide-react';
import { ROLE_LABELS, TYPE_LABELS, ACCESS_OPTIONS, accessLabel, renderMarkdown } from './constants';
import { Copy, Search } from 'lucide-react';

const EMPTY = { id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet', cover: '', published: true };

export default function ContentAdmin({ data, adminAction, reload }) {
  const all = (data.allContent || []).filter(c => c.type !== 'news' && c.type !== 'exam');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [accessFilter, setAccessFilter] = useState('all');
  const shown = all.filter(c => {
    if (typeFilter !== 'all' && c.type !== typeFilter) return false;
    if (accessFilter !== 'all' && c.access !== accessFilter) return false;
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return `${c.title} ${c.description || ''} ${c.body || ''}`.toLowerCase().includes(s);
  });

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
              {ACCESS_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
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
        <div className="users-toolbar">
          <label className="searchbox" style={{ flex: 1, minWidth: 160 }}>
            <Search size={15} />
            <input placeholder="Поиск по названию и тексту..." value={q} onChange={e => setQ(e.target.value)} />
          </label>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} aria-label="Тип">
            <option value="all">Все типы</option>
            {['lecture', 'guide', 'junior'].map(v => <option key={v} value={v}>{TYPE_LABELS[v]}</option>)}
          </select>
          <select value={accessFilter} onChange={e => setAccessFilter(e.target.value)} aria-label="Доступ">
            <option value="all">Любой доступ</option>
            {ACCESS_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
        {shown.map(c => (
          <div className="list-row wrap" key={c.id}>
            <span className="grow"><b>{c.title}</b><small>{TYPE_LABELS[c.type]} · {accessLabel(c.access)}{c.published === false ? ' · черновик' : ''}</small></span>
            <button className="btn-mini" title="Выше" onClick={() => move(c.id, -1)}><ChevronUp size={13} /></button>
            <button className="btn-mini" title="Ниже" onClick={() => move(c.id, 1)}><ChevronDown size={13} /></button>
            <button className="btn-mini" title="Дублировать" onClick={() => setForm({ ...c, id: '', title: c.title + ' (копия)', published: false })}><Copy size={13} /></button>
            <button className="btn-mini" onClick={() => setForm({ ...c, published: c.published !== false, cover: c.cover || '' })}><Pencil size={13} /></button>
            <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить «${c.title}»?`)) { await adminAction('content:delete', { id: c.id }); await reload(); } }}><Trash2 size={13} /></button>
          </div>
        ))}
        {!shown.length && <div className="empty">Ничего не найдено.</div>}
      </div>
    </div>
  );
}
