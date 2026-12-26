'use client';

import { apiFetch } from '@/lib/basePath';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText, Plus, Trash2, X, Check, Upload, Image as ImageIcon, Video,
  CalendarClock, Copy, UserRound, Users, BookOpen, Pencil, Loader2, Send, GraduationCap,
} from 'lucide-react';

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}

const REQ_STATUS = { pending: 'Ожидает', approved: 'Одобрена', rejected: 'Отклонена', done: 'Проведена' };

export default function LectureReports({ member, isStaff }) {
  const [reports, setReports] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [staff, setStaff] = useState(!!isStaff);
  const [canCreate, setCanCreate] = useState(false);
  const [canEdit, setCanEdit] = useState(false);

  const [reportModal, setReportModal] = useState(null);
  const [reqModal, setReqModal] = useState(null);
  const [reqForm, setReqForm] = useState({ nick: '', topic: '', when: '' });
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // подставляем ник из профиля при входе
  useEffect(() => {
    if (member) setReqForm(f => ({ ...f, nick: f.nick || member.characterName || member.login || member.name || '' }));
  }, [member]);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/reports', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
      setReports(j.reports || []);
      setRequests(j.requests || []);
      setStaff(!!j.staff);
      setCanCreate(!!j.canCreate);
      setCanEdit(!!j.canEdit);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const post = async (action, payload) => {
    const res = await apiFetch('/api/reports', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Ошибка');
    return j;
  };

  const removeReport = async id => {
    if (!confirm('Удалить этот отчёт?')) return;
    setBusy(true);
    try { await post('report:delete', { id }); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const removeRequest = async id => {
    if (!confirm('Удалить запрос?')) return;
    try { await post('request:delete', { id }); await load(); } catch (e) { setError(e.message); }
  };

  const setRequestStatus = async (id, status) => {
    try { await post('request:status', { id, status }); await load(); } catch (e) { setError(e.message); }
  };

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">УЧЕБНЫЙ ПРОЦЕСС</span>
          <h1>{staff ? 'Лекции и отчёты' : 'Записаться на лекцию'}</h1>
          <p>{staff
            ? 'Запросы курсантов на лекции и отчёты о проведённых занятиях.'
            : 'Оставьте запрос: кто вы, что хотите пройти и когда вам удобно. Инструктор подтвердит время.'}</p>
        </div>
        {staff && canCreate && (
          <button className="btn btn-primary" onClick={() => setReportModal({ id: '', conducted: '', lecturer: member?.name || '', audience: '', date: new Date().toISOString().slice(0, 10), media: [], notes: '' })}>
            <Plus size={16} /> Добавить отчёт
          </button>
        )}
      </div>

      {error && <div className="notice is-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}

      {/* ---- КУРСАНТ: форма запроса лекции ---- */}
      {!staff && (
        <div className="panel form-panel">
          <h2>Запрос на лекцию</h2>
          <div className="form-grid">
            <label className="field">
              <span className="field-num">1</span> Кто такой (ник)
              <input
                value={reqForm.nick}
                onChange={e => setReqForm(f => ({ ...f, nick: e.target.value }))}
                placeholder="Ваш ник / имя персонажа"
              />
            </label>
            <label className="field">
              <span className="field-num">2</span> Что пройти
              <input
                value={reqForm.topic}
                onChange={e => setReqForm(f => ({ ...f, topic: e.target.value }))}
                placeholder="Например: Начало службы"
              />
            </label>
          </div>
          <label className="field">
            <span className="field-num">3</span> Когда пройти
            <input
              value={reqForm.when}
              onChange={e => setReqForm(f => ({ ...f, when: e.target.value }))}
              placeholder="Например: сегодня после 18:00, или 25.12 в 19:30"
            />
          </label>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              const nick = reqForm.nick.trim();
              const topic = reqForm.topic.trim();
              const when = reqForm.when.trim();
              if (!nick || !topic || !when) { setError('Заполните все три поля'); return; }
              setBusy(true);
              try {
                await post('request:create', { nick, topic, when });
                setReqForm({ nick: member?.characterName || member?.login || member?.name || '', topic: '', when: '' });
                await load();
              } catch (e) { setError(e.message); } finally { setBusy(false); }
            }}
          >
            <Send size={15} /> Отправить запрос
          </button>
        </div>
      )}

      {/* ---- ЗАПРОСЫ ЛЕКЦИЙ ---- */}
      {requests.length > 0 && (
        <>
          <div className="section-head compact" style={{ marginTop: 26 }}>
            <h2>{staff ? 'Запросы курсантов' : 'Мои запросы'} <span className="count">{requests.length}</span></h2>
          </div>
          <div className="req-cards">
            {requests.map(r => (
              <article className={`req-card req-card--${r.status}`} key={r.id}>
                <div className="req-card-top">
                  <span className={`pill ${r.status}`}>{REQ_STATUS[r.status] || r.status}</span>
                  <span className="req-card-date">{fmtDate(r.createdAt)}</span>
                </div>
                <h3 className="req-card-title">{r.topic}</h3>
                <div className="req-card-meta">
                  <span><UserRound size={13} /> {r.nick}</span>
                  <span><CalendarClock size={13} /> {r.when}</span>
                </div>
                {r.answer && <p className="req-card-answer">{r.answer}</p>}
                <div className="req-card-actions">
                  {staff && r.status === 'pending' && (
                    <>
                      <button className="btn-mini req-btn-ok" onClick={() => setRequestStatus(r.id, 'approved')}><Check size={13} /> Одобрить</button>
                      <button className="btn-mini danger" onClick={() => setRequestStatus(r.id, 'rejected')}><X size={13} /> Отклонить</button>
                    </>
                  )}
                  {staff && r.status === 'approved' && (
                    <button className="btn-mini req-btn-ok" onClick={() => setRequestStatus(r.id, 'done')}><Check size={13} /> Проведена</button>
                  )}
                  <button className="btn-mini danger req-btn-del" onClick={() => removeRequest(r.id)} title="Удалить запрос"><Trash2 size={13} /></button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* ---- ОТЧЁТЫ ИНСТРУКТОРА ---- */}
      {staff && (
        <>
          <div className="section-head compact" style={{ marginTop: 26 }}>
            <h2>Отчёты о проведённых лекциях <span className="count">{reports.length}</span></h2>
          </div>
          {loading ? (
            <div className="loading-screen"><span className="spinner" /> Загрузка...</div>
          ) : reports.length === 0 ? (
            <div className="panel empty">
              <FileText size={42} strokeWidth={1.2} style={{ opacity: 0.4, marginBottom: 10 }} />
              <p>Отчётов пока нет.{canCreate ? ' Нажмите «Добавить отчёт», чтобы зафиксировать лекцию.' : ''}</p>
            </div>
          ) : (
            <div className="rep-cards">
              {reports.map(r => (
                <article className="rep-card" key={r.id}>
                  <div className="rep-card-head">
                    <div className="rep-card-badge"><BookOpen size={17} /></div>
                    <div className="rep-card-title">
                      <h3>{r.conducted}</h3>
                      <span className="rep-card-date"><CalendarClock size={12} /> {r.date || fmtDate(r.createdAt)}</span>
                    </div>
                    <div className="rep-card-menu">
                      <button
                        className="btn-mini"
                        title="Скопировать отчёт для Discord"
                        onClick={async () => {
                          const lines = [
                            `**Отчёт о проведённой лекции**`,
                            `• **Тема:** ${r.conducted || '—'}`,
                            `• **Лектор:** ${r.lecturer || '—'}`,
                            `• **Аудитория:** ${r.audience || '—'}`,
                            `• **Дата:** ${r.date || fmtDate(r.createdAt)}`,
                          ];
                          if (r.notes) lines.push(`• **Примечания:** ${r.notes}`);
                          lines.push(`• **Составил:** ${r.createdByName || '—'}`);
                          try {
                            await navigator.clipboard.writeText(lines.join('\n'));
                            setCopiedId(r.id);
                            setTimeout(() => setCopiedId(prev => (prev === r.id ? '' : prev)), 1600);
                          } catch {}
                        }}
                      >
                        {copiedId === r.id ? <><Check size={13} /> Скопировано</> : <><Copy size={13} /> Discord</>}
                      </button>
                      <button className="btn-mini" onClick={() => setReportModal({ ...r, media: [...(r.media || [])] })}><Pencil size={13} /> Изменить</button>
                      <button className="btn-mini danger" onClick={() => removeReport(r.id)}><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="rep-card-grid">
                    <div className="rep-fact">
                      <small>Лектор</small>
                      <b><UserRound size={13} /> {r.lecturer || '—'}</b>
                    </div>
                    <div className="rep-fact">
                      <small>Аудитория</small>
                      <b><Users size={13} /> {r.audience || '—'}</b>
                    </div>
                    <div className="rep-fact">
                      <small>Дата</small>
                      <b><CalendarClock size={13} /> {r.date || '—'}</b>
                    </div>
                  </div>
                  {r.notes && <p className="rep-card-notes">{r.notes}</p>}
                  {Array.isArray(r.media) && r.media.length > 0 && (
                    <div className="rep-card-media">
                      {r.media.map((m, i) => (
                        <button className="rep-media-item" key={i} onClick={() => setLightbox({ media: r.media, index: i })}>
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
                  <div className="rep-card-foot">
                    <small>Составил: {r.createdByName || '—'} · {fmtDate(r.createdAt)}</small>
                    <small className="rep-card-count">Медиа: {(r.media || []).length}</small>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {reportModal && (
        <ReportForm
          editing={reportModal}
          onChange={setReportModal}
          onClose={() => setReportModal(null)}
          onSaved={async () => { await load(); setReportModal(null); }}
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
        const res = await apiFetch('/api/upload', { method: 'POST', body: fd });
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
      const res = await apiFetch('/api/reports', {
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
