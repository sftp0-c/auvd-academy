'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText, Plus, Trash2, X, Check, Upload, Image as ImageIcon, Video,
  CalendarClock, UserRound, Users, BookOpen, Pencil, Loader2,
} from 'lucide-react';

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}

export default function LectureReports({ canCreate, canEdit, currentUserId }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [canEditAll, setCanEditAll] = useState(!!canEdit);
  const [canCreateState, setCanCreateState] = useState(!!canCreate);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/reports', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
      setReports(j.reports || []);
      setCanEditAll(!!j.canEdit);
      setCanCreateState(!!j.canCreate);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const startNew = () => {
    setEditing({ id: '', conducted: '', lecturer: '', audience: '', date: new Date().toISOString().slice(0, 10), media: [], notes: '' });
    setOpen(true);
  };

  const startEdit = r => {
    setEditing({ ...r, media: Array.isArray(r.media) ? [...r.media] : [] });
    setOpen(true);
  };

  const remove = async id => {
    if (!confirm('Удалить этот отчёт?')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'report:delete', id }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка удаления');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка'); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">СЛУЖЕБНАЯ ДОКУМЕНТАЦИЯ</span>
          <h1>Отчёты о проведении лекций</h1>
          <p>Фиксация проведённых лекций и бесед: что провели, кто, кому, дата и медиаматериалы.</p>
        </div>
        {canCreateState && (
          <button className="btn btn-primary" onClick={startNew}>
            <Plus size={16} /> Добавить отчёт
          </button>
        )}
      </div>

      {error && <div className="notice is-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}

      {loading ? (
        <div className="loading-screen"><span className="spinner" /> Загрузка отчётов...</div>
      ) : reports.length === 0 ? (
        <div className="panel empty">
          <FileText size={42} strokeWidth={1.2} style={{ opacity: 0.4, marginBottom: 10 }} />
          <p>Отчётов пока нет. {canCreateState ? 'Нажмите «Добавить отчёт», чтобы зафиксировать первую лекцию.' : ''}</p>
        </div>
      ) : (
        <div className="reports-list">
          {reports.map(r => (
            <article className="report-card" key={r.id}>
              <div className="report-head">
                <div className="report-num-badge"><BookOpen size={16} /></div>
                <div className="report-head-main">
                  <h3>{r.conducted}</h3>
                  <div className="report-meta">
                    <span><UserRound size={13} /> {r.lecturer}</span>
                    <span><Users size={13} /> {r.audience}</span>
                    <span><CalendarClock size={13} /> {r.date}</span>
                  </div>
                </div>
                {(canEditAll || (currentUserId && r.createdBy === currentUserId)) && (
                  <div className="report-actions">
                    <button className="btn-mini" onClick={() => startEdit(r)}><Pencil size={13} /> Изменить</button>
                    <button className="btn-mini danger" onClick={() => remove(r.id)}><Trash2 size={13} /> Удалить</button>
                  </div>
                )}
              </div>
              {r.notes && <p className="report-notes">{r.notes}</p>}
              {Array.isArray(r.media) && r.media.length > 0 && (
                <div className="report-media">
                  {r.media.map((m, i) => (
                    <button className="report-media-item" key={i} onClick={() => setLightbox({ media: r.media, index: i })}>
                      {m.kind === 'video' ? (
                        <>
                          <video src={m.url} muted playsInline preload="metadata" />
                          <span className="report-media-play"><Video size={20} /></span>
                        </>
                      ) : (
                        <img src={m.url} alt={m.name || 'Фото'} loading="lazy" />
                      )}
                    </button>
                  ))}
                </div>
              )}
              <div className="report-foot">
                <small>Составил: {r.createdByName || '—'} · {fmtDate(r.createdAt)}</small>
              </div>
            </article>
          ))}
        </div>
      )}

      {open && editing && (
        <ReportForm
          editing={editing}
          onChange={setEditing}
          onClose={() => { setOpen(false); setEditing(null); }}
          onSaved={async () => { await load(); setOpen(false); setEditing(null); }}
          busy={busy}
          setBusy={setBusy}
        />
      )}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <button className="lightbox-close" onClick={() => setLightbox(null)} aria-label="Закрыть"><X size={22} /></button>
          {lightbox.media[lightbox.index]?.kind === 'video' ? (
            <video className="lightbox-media" src={lightbox.media[lightbox.index].url} controls autoPlay onClick={e => e.stopPropagation()} />
          ) : (
            <img className="lightbox-media" src={lightbox.media[lightbox.index]?.url} alt="" onClick={e => e.stopPropagation()} />
          )}
        </div>
      )}
    </>
  );
}

function ReportForm({ editing, onChange, onClose, onSaved, busy, setBusy }) {
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingLabel, setUploadingLabel] = useState('');
  const fileRef = useRef(null);

  const set = (k, v) => onChange({ ...editing, [k]: v });

  const uploadFiles = async files => {
    if (!files || !files.length) return;
    setUploading(true);
    setUploadError('');
    const added = [];
    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) { setUploadError(`Файл «${file.name}» не является изображением или видео.`); continue; }
      setUploadingLabel(file.name);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('kind', isVideo ? 'video' : 'image');
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
        added.push({ url: j.url, kind: j.kind, name: j.name || file.name, size: j.size || file.size });
      } catch (e) {
        setUploadError(e instanceof Error ? e.message : 'Ошибка загрузки');
      }
    }
    setUploading(false);
    setUploadingLabel('');
    if (added.length) onChange({ ...editing, media: [...(editing.media || []), ...added] });
  };

  const save = async () => {
    setFormError('');
    const conducted = String(editing.conducted || '').trim();
    const lecturer = String(editing.lecturer || '').trim();
    const audience = String(editing.audience || '').trim();
    const date = String(editing.date || '').trim();
    if (!conducted) return setFormError('Поле 1: укажите, что провёл');
    if (!lecturer) return setFormError('Поле 2: укажите, кто провёл');
    if (!audience) return setFormError('Поле 3: укажите, кому провёл');
    if (!date) return setFormError('Поле 4: укажите дату');
    setBusy(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'report:save',
          id: editing.id || undefined,
          conducted, lecturer, audience, date,
          media: editing.media || [],
          notes: editing.notes || '',
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка сохранения');
      await onSaved();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal modal-wide" role="dialog" aria-modal="true" aria-label="Отчёт о проведении лекции">
        <div className="modal-head">
          <div>
            <span className="overline">ОТЧЁТ О ЛЕКЦИИ</span>
            <h2>{editing.id ? 'Редактировать отчёт' : 'Новый отчёт'}</h2>
          </div>
          <button className="modal-close" style={{ position: 'static' }} onClick={onClose} aria-label="Закрыть"><X size={20} /></button>
        </div>

        <div className="report-form-fields">
          <label className="field">
            <span className="field-num">1</span> Что провёл
            <input value={editing.conducted} onChange={e => set('conducted', e.target.value)} placeholder="Тема лекции или занятия" />
          </label>
          <label className="field">
            <span className="field-num">2</span> Кто провёл
            <input value={editing.lecturer} onChange={e => set('lecturer', e.target.value)} placeholder="ФИО / должность инструктора" />
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field-num">3</span> Кому провёл
              <input value={editing.audience} onChange={e => set('audience', e.target.value)} placeholder="Подразделение, курсанты, состав" />
            </label>
            <label className="field">
              <span className="field-num">4</span> Дата
              <input type="date" value={editing.date} onChange={e => set('date', e.target.value)} />
            </label>
          </div>

          <div className="field">
            <span className="field-num">5</span> Фото / видео
            <div className="upload-zone">
              <input
                ref={fileRef} type="file" accept="image/*,video/*" multiple hidden
                onChange={e => { uploadFiles(e.target.files); e.target.value = ''; }}
              />
              <button className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={uploading} type="button">
                {uploading ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
                {uploading ? `Загрузка ${uploadingLabel}...` : 'Загрузить фото или видео'}
              </button>
              <small>Изображения до 6 МБ, видео до 40 МБ (MP4, WebM, MOV).</small>
              {uploadError && <p className="upload-error">{uploadError}</p>}
            </div>

            {editing.media && editing.media.length > 0 && (
              <div className="upload-preview">
                {editing.media.map((m, i) => (
                  <div className="upload-preview-item" key={i}>
                    {m.kind === 'video' ? (
                      <video src={m.url} muted playsInline preload="metadata" />
                    ) : (
                      <img src={m.url} alt={m.name || ''} />
                    )}
                    <span className="upload-preview-kind">{m.kind === 'video' ? <Video size={12} /> : <ImageIcon size={12} />}</span>
                    <button className="upload-preview-remove" onClick={() => set('media', editing.media.filter((_, k) => k !== i))} aria-label="Удалить">
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="field">
            Примечание (необязательно)
            <textarea rows={2} value={editing.notes || ''} onChange={e => set('notes', e.target.value)} placeholder="Краткий итог, замечания" />
          </label>
        </div>

        {formError && <p className="profile-error" role="alert">{formError}</p>}

        <div className="profile-actions">
          <button className="profile-save" disabled={busy} onClick={save}>
            <Check size={15} /> {busy ? 'Сохранение...' : 'Сохранить отчёт'}
          </button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}
