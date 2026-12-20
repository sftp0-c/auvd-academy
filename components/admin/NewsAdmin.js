'use client';

import { useState } from 'react';
import { Pencil, Pin, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { ROLE_LABELS } from './constants';

const EMPTY = { id: '', title: '', description: '', body: '', url: '', access: 'public', pinned: false, published: true, cover: '' };

export default function NewsAdmin({ data, adminAction, reload }) {
  const news = (data.allContent || []).filter(c => c.type === 'news');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    await adminAction('news:save', form);
    setBusy(false);
    setForm(EMPTY);
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <div className="panel-title">
          <h2>{form.id ? 'Редактировать новость' : 'Новая новость'}</h2>
          <button className="btn-mini" onClick={() => setForm(EMPTY)}>
            <Plus size={14} /> Очистить
          </button>
        </div>
        <label className="field">Заголовок<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="field">Краткое описание<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="field">Текст<textarea rows={6} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /></label>
        <div className="form-grid">
          <label className="field">Доступ
            <select value={form.access} onChange={e => setForm({ ...form, access: e.target.value })}>
              {['public', 'cadet', 'instructor', 'leadership', 'admin'].map(v => <option key={v} value={v}>{ROLE_LABELS[v]}</option>)}
            </select>
          </label>
          <label className="field">Ссылка (необязательно)<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="URL источника" /></label>
        </div>
        <label className="field">Обложка (URL)<input value={form.cover} onChange={e => setForm({ ...form, cover: e.target.value })} placeholder="/uploads/..." /></label>
        <div className="check-row">
          <label className="leadership-override"><input type="checkbox" checked={form.pinned} onChange={e => setForm({ ...form, pinned: e.target.checked })} /> Закрепить</label>
          <label className="leadership-override"><input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /> Опубликовано</label>
        </div>
        <button className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={save}>
          <Save size={15} /> {form.id ? 'Сохранить изменения' : 'Опубликовать'}
        </button>
      </div>

      <div className="panel">
        <h2>Все новости <span className="count">{news.length}</span></h2>
        {news.length ? news.map(n => (
          <div className="list-row wrap" key={n.id}>
            <span className="grow">
              <b>{n.title} {n.pinned ? <Pin size={13} style={{ color: 'var(--gold)' }} /> : null}</b>
              <small>{new Date(n.updatedAt || n.createdAt).toLocaleString('ru-RU')} · {ROLE_LABELS[n.access]}{n.published === false ? ' · черновик' : ''}</small>
            </span>
            <button className="btn-mini" onClick={() => setForm({ ...n, pinned: !!n.pinned, published: n.published !== false, cover: n.cover || '' })}>
              <Pencil size={13} /> Изменить
            </button>
            <button className="btn-mini" onClick={async () => { await adminAction('news:pin', { id: n.id, pinned: !n.pinned }); await reload(); }}>
              <Pin size={13} /> {n.pinned ? 'Открепить' : 'Закрепить'}
            </button>
            <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить «${n.title}»?`)) { await adminAction('news:delete', { id: n.id }); await reload(); } }}>
              <Trash2 size={13} /> Удалить
            </button>
          </div>
        )) : <div className="empty">Новостей пока нет.</div>}
        {data.trash && data.trash.length > 0 && (
          <div style={{ marginTop: 22, borderTop: '1px solid var(--rule)', paddingTop: 16 }}>
            <h3 style={{ fontSize: 14, marginBottom: 10 }}>Корзина <span className="count">{data.trash.length}</span></h3>
            {data.trash.map(t => (
              <div className="list-row" key={t.item?.id || t.deletedAt}>
                <span className="grow"><b>{t.item?.title}</b><small>Удалено {new Date(t.deletedAt).toLocaleString('ru-RU')} ({t.deletedBy})</small></span>
                <button className="btn-mini" onClick={async () => { await adminAction('trash:restore', { id: t.item?.id }); await reload(); }}>
                  <RotateCcw size={13} /> Восстановить
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
