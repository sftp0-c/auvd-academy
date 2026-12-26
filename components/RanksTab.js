'use client';

import { apiFetch } from '@/lib/basePath';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Medal, Plus, X, Check, Trash2, Pencil, ChevronDown, ChevronRight, Upload,
  Loader2, Video, Image as ImageIcon, Award, Calculator, Star, UserRound,
  Users, ExternalLink, Filter, TrendingUp,
} from 'lucide-react';

const CAT_LABELS = { instructor: 'Инструкторская деятельность', other: 'Не инструкторская деятельность' };
const METRIC_LABELS = {
  lectures: 'Лекции', trainings: 'Тренировки', attestations: 'Аттестации', interviews: 'Собеседования',
  postavki: 'Поставки', oaths: 'Присяги', checks: 'Проверки', other: 'Прочее',
};

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}
function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(Number(n) || 0);
}
function todayISO() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function emptyEntry(activities) {
  return {
    id: '', activityId: activities?.[0]?.id || '', whoAccepted: '', whoFrom: '',
    date: todayISO(), media: [], link: '', notes: '', count: 1,
  };
}

export default function RanksTab({ member, isStaff }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('me'); // me | journal | staff
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [staffUserId, setStaffUserId] = useState('');
  const [promoteRank, setPromoteRank] = useState('');
  const [promoteNote, setPromoteNote] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/ranks', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
      setData(j);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const post = async (action, payload) => {
    const res = await apiFetch('/api/ranks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Ошибка');
    return j;
  };

  const ranks = data?.ranks || { courses: [], ranks: [], instructorLadder: [], activities: [] };
  const activities = ranks.activities || [];
  const instructorActs = activities.filter(a => a.category === 'instructor');
  const otherActs = activities.filter(a => a.category !== 'instructor');
  const me = data?.me;

  const toggleCheck = async (stepId, key) => {
    setError('');
    try { await post('check:toggle', { stepId, key }); await load(); } catch (e) { setError(e.message); }
  };

  const removeEntry = async id => {
    if (!confirm('Удалить запись из журнала?')) return;
    try { await post('entry:delete', { id }); await load(); } catch (e) { setError(e.message); }
  };

  const openNew = () => {
    setModal(emptyEntry(activities));
  };

  // --- staff view helpers
  const staffMember = staffUserId ? (data?.members || []).find(m => m.id === staffUserId) || null : null;

  const staffJournal = useMemo(() => {
    if (!data) return [];
    const all = data.journal || [];
    return staffUserId ? all.filter(e => e.memberId === staffUserId) : all;
  }, [data, staffUserId]);

  if (loading) return <div className="kb-loading"><span className="spinner" /> Загрузка системы повышений...</div>;
  if (!data) return <div className="panel empty">Не удалось загрузить данные повышений.</div>;

  const progress = me?.progress;
  const next = me?.next;

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">КАДРЫ · АУСБ</span>
          <h1>Повышения и баллы</h1>
          <p>Система званий Академии УВД: курсы обучения, требования к повышению и журнал баллов за инструкторскую и не инструкторскую деятельность.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {me?.canEditRanks && (
            <a className="btn btn-ghost" href="#admin" onClick={e => { e.preventDefault(); window.dispatchEvent(new CustomEvent('auvd:open-admin', { detail: 'ranks' })); }}>
              <Pencil size={15} /> Редактировать правила
            </a>
          )}
          {me?.canJournal && (
            <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> Внести в журнал</button>
          )}
        </div>
      </div>

      {error && <div className="notice is-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}

      <div className="rank-tabs">
        <button className={view === 'me' ? 'active' : ''} onClick={() => setView('me')}>
          <Medal size={15} /> Моё повышение
        </button>
        <button className={view === 'journal' ? 'active' : ''} onClick={() => setView('journal')}>
          <Calculator size={15} /> Журнал баллов <span>{(me?.entries || []).length}</span>
        </button>
        {isStaff && (
          <button className={view === 'staff' ? 'active' : ''} onClick={() => setView('staff')}>
            <Users size={15} /> Сотрудники <span>{(data.members || []).length}</span>
          </button>
        )}
      </div>

      {/* ================= МОЁ ПОВЫШЕНИЕ ================= */}
      {view === 'me' && (
        <>
          <div className="rank-hero">
            <div className="rank-hero-medal"><Award size={30} /></div>
            <div className="rank-hero-main">
              <small>ТЕКУЩЕЕ ЗВАНИЕ</small>
              <h2>{me?.rank || 'Не указано'}</h2>
              <p>{next ? <>Следующее звание: <b>{next.to}</b> · {next.title || 'следующая ступень'}</> : 'Следующая ступень повышения не настроена'}</p>
            </div>
            {progress && (
              <div className="rank-hero-ring">
                <strong>{progress.pct}%</strong>
                <small>{progress.doneCount} из {progress.total} требований</small>
              </div>
            )}
          </div>

          <div className="rank-cols">
            <div className="panel">
              <h2>Требования на повышение</h2>
              {progress ? (
                <>
                  <div className="rank-step">
                    <span className="rank-step-from">{progress.from}</span>
                    <ChevronRight size={15} />
                    <span className="rank-step-to">{progress.to}</span>
                  </div>
                  <div className="rank-reqs">
                    {progress.items.map(it => (
                      <button
                        key={it.key}
                        className={`rank-req ${it.done ? 'is-done' : ''}`}
                        onClick={() => toggleCheck(progress.stepId, it.key)}
                        title={it.boolean ? 'Нажмите, чтобы отметить выполнение' : 'Отмечается автоматически по журналу баллов'}
                        disabled={!it.boolean}
                      >
                        <span className="rank-req-check">{it.done ? <Check size={14} /> : null}</span>
                        <span className="rank-req-text">
                          <b>{it.label}</b>
                          {!it.boolean && (
                            <small>
                              {fmtNum(it.have)} / {fmtNum(it.need)}
                              {it.key === 'nonInstructor' || it.key === 'instructorPoints' ? ' баллов' : ''}
                            </small>
                          )}
                        </span>
                        {!it.boolean && (
                          <span className="rank-req-bar"><i style={{ width: `${Math.min(100, Math.round((it.have / it.need) * 100))}%` }} /></span>
                        )}
                      </button>
                    ))}
                  </div>
                  <p className="rank-hint">
                    Пункты с количеством считаются сами по журналу баллов. Остальные отмечайте галочкой после выполнения — руководитель проверит при повышении.
                  </p>
                </>
              ) : (
                <div className="empty">Для звания «{me?.rank || '—'}» требования не заданы. Возможно, вы уже на высшей ступени или звание указано вручную.</div>
              )}
            </div>

            <div className="panel">
              <h2>Мои баллы</h2>
              <div className="rank-totals">
                <div className="rank-total rank-total--instr">
                  <small>Инструкторская деятельность</small>
                  <strong>{fmtNum(me?.totals?.instructor || 0)}</strong>
                </div>
                <div className="rank-total rank-total--other">
                  <small>Не инструкторская деятельность</small>
                  <strong>{fmtNum(me?.totals?.other || 0)}</strong>
                </div>
                <div className="rank-total rank-total--all">
                  <small>Всего баллов</small>
                  <strong>{fmtNum(me?.totals?.all || 0)}</strong>
                </div>
              </div>
              <div className="rank-breakdown">
                {Object.entries(METRIC_LABELS).map(([k, label]) => (
                  <div className="rank-breakdown-row" key={k}>
                    <span>{label}</span>
                    <b>{fmtNum(me?.totals?.[k] || 0)}</b>
                  </div>
                ))}
              </div>
              {me?.entries?.length > 0 && (
                <button className="btn-mini" style={{ marginTop: 12 }} onClick={() => setView('journal')}>
                  Открыть журнал <ChevronRight size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <h2>Как работает система повышений</h2>
            <div className="rank-ladders">
              <div>
                <h3>Курсанты академии</h3>
                {(ranks.courses || []).map(c => (
                  <div className="rank-ladder-card" key={c.id}>
                    <div className="rank-ladder-head">
                      <b>{c.title}</b>
                      <span>{c.from} <ChevronRight size={13} /> {c.to}</span>
                    </div>
                    <ol>
                      {(c.requirements || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ol>
                  </div>
                ))}
              </div>
              <div>
                <h3>Сотрудники АУСБ (инструкторский состав)</h3>
                <div className="rank-ladder-table">
                  {(ranks.instructorLadder || []).map(s => (
                    <div className="rank-ladder-row" key={s.id}>
                      <b>{s.from} <ChevronRight size={13} /> {s.to}</b>
                      <span>{(s.requirements || []).map(r => r.boolean ? r.label : `${r.label}: ${fmtNum(r.need)}`).join(' · ')}</span>
                    </div>
                  ))}
                </div>
                <h3 style={{ marginTop: 16 }}>Ступени званий</h3>
                <div className="rank-ladder-table">
                  {(ranks.ranks || []).map(s => (
                    <div className="rank-ladder-row" key={s.id}>
                      <b>{s.from} <ChevronRight size={13} /> {s.to}</b>
                      <span>{(s.requirements || []).map(r => r.boolean ? r.label : (r.key === 'nonInstructor' ? `${fmtNum(r.need)} баллов не инструкторской деятельности` : `${r.label}: ${fmtNum(r.need)}`)).join(' · ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================= ЖУРНАЛ БАЛЛОВ ================= */}
      {view === 'journal' && (
        <>
          <div className="panel">
            <div className="rank-journal-head">
              <h2>Журнал баллов <span className="count">{(me?.entries || []).length}</span></h2>
              {me?.canJournal && (
                <button className="btn btn-primary" onClick={openNew}><Plus size={15} /> Внести</button>
              )}
            </div>
            {(me?.entries || []).length === 0 ? (
              <div className="empty">
                Записей пока нет. {me?.canJournal ? 'Нажмите «Внести», чтобы зафиксировать лекцию, тренировку, поставку и т. п.' : 'Записи в журнал вносят инструкторы.'}
              </div>
            ) : (
              <div className="rank-entries">
                {(me?.entries || []).map(e => (
                  <article className={`rank-entry ${e.category === 'instructor' ? 'is-instr' : 'is-other'}`} key={e.id}>
                    <div className="rank-entry-top">
                      <span className="rank-entry-pts">+{fmtNum(e.points)}</span>
                      <div className="rank-entry-main">
                        <b>{e.activityTitle}{e.count > 1 ? ` ×${e.count}` : ''}</b>
                        <small>
                          {e.category === 'instructor' ? 'Инструкторская' : 'Не инструкторская'} · {e.date}
                        </small>
                      </div>
                      <div className="rank-entry-actions">
                        <button className="btn-mini" onClick={() => setModal({ ...e, activityId: e.activityId, whoAccepted: e.whoAccepted, whoFrom: e.whoFrom, date: e.date, media: [...(e.media || [])], link: e.link || '', notes: e.notes || '', count: e.count || 1 })}><Pencil size={13} /></button>
                        <button className="btn-mini danger" onClick={() => removeEntry(e.id)}><Trash2 size={13} /></button>
                      </div>
                    </div>
                    <div className="rank-entry-meta">
                      <span><UserRound size={12} /> Принимал: {e.whoAccepted}</span>
                      <span><Users size={12} /> У кого: {e.whoFrom}</span>
                      {e.link && <a href={e.link} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Ссылка</a>}
                    </div>
                    {e.notes && <p className="rank-entry-notes">{e.notes}</p>}
                    {Array.isArray(e.media) && e.media.length > 0 && (
                      <div className="report-media">
                        {e.media.map((m, i) => (
                          <button className="report-media-item" key={i} onClick={() => setLightbox({ media: e.media, index: i })}>
                            {m.kind === 'video' ? (
                              <><video src={m.url} muted playsInline preload="metadata" /><span className="report-media-play"><Video size={18} /></span></>
                            ) : <img src={m.url} alt={m.name || 'Фото'} loading="lazy" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="panel" style={{ marginTop: 16 }}>
            <h2>Справочник баллов</h2>
            <div className="rank-cols">
              <div>
                <h3 className="rank-dir-title">Инструкторская деятельность</h3>
                <div className="rank-dir">
                  {instructorActs.map(a => (
                    <div className="rank-dir-row" key={a.id}>
                      <span>{a.title}</span><b>+{fmtNum(a.points)}</b>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="rank-dir-title">Не инструкторская деятельность</h3>
                <div className="rank-dir">
                  {otherActs.map(a => (
                    <div className="rank-dir-row" key={a.id}>
                      <span>{a.title}</span><b>+{fmtNum(a.points)}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================= СОТРУДНИКИ (ШТАБ) ================= */}
      {view === 'staff' && isStaff && (
        <>
          <div className="panel">
            <div className="rank-journal-head">
              <h2>Сотрудники и баллы</h2>
              <label className="searchbox" style={{ width: 'min(280px, 100%)' }}>
                <Filter size={15} />
                <select value={staffUserId} onChange={e => {
                  const id = e.target.value;
                  const m = (data.members || []).find(x => x.id === id) || null;
                  setStaffUserId(id);
                  setPromoteRank(m?.rank || '');
                  setPromoteNote('');
                }} style={{ border: 0, background: 'none', flex: 1, fontSize: 12.5, outline: 'none' }}>
                  <option value="">Все сотрудники</option>
                  {(data.members || []).map(m => (
                    <option key={m.id} value={m.id}>{m.characterName || m.name || m.login} — {m.rank || 'без звания'}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rank-members">
              {(staffUserId ? (staffMember ? [staffMember] : []) : (data.members || [])).map(m => {
                const entries = (data.journal || []).filter(e => e.memberId === m.id);
                const totals = { instructor: 0, other: 0, all: 0 };
                for (const e of entries) {
                  totals.all += e.points || 0;
                  if (e.category === 'instructor') totals.instructor += e.points || 0;
                  else totals.other += e.points || 0;
                }
                const isMe = member?.id === m.id;
                return (
                  <div className="rank-member" key={m.id}>
                    <span className="avatar">{String(m.characterName || m.name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
                    <div className="rank-member-main">
                      <b>{m.characterName || m.name || m.login}{isMe ? ' (вы)' : ''}</b>
                      <small>{m.login}{m.staticId ? ` · ${m.staticId}` : ''} · {m.rank || 'звание не указано'}</small>
                    </div>
                    <div className="rank-member-nums">
                      <span title="Инструкторская деятельность"><Star size={12} /> {fmtNum(totals.instructor)}</span>
                      <span title="Не инструкторская деятельность"><TrendingUp size={12} /> {fmtNum(totals.other)}</span>
                      <strong>{fmtNum(totals.all)}</strong>
                    </div>
                    {isStaff && (
                      <button className="btn-mini" onClick={() => { setStaffUserId(m.id); setPromoteRank(m.rank || ''); setPromoteNote(''); }}>
                        <Medal size={13} /> Повысить
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {staffMember && (
            <div className="panel" style={{ marginTop: 16 }}>
              <h2>Повышение: {staffMember?.characterName || staffMember?.name || staffMember?.login}</h2>
              <div className="form-grid">
                <label className="field">
                  Текущее звание
                  <input value={staffMember?.rank || 'не указано'} disabled />
                </label>
                <label className="field">
                  Новое звание
                  <input value={promoteRank} onChange={e => setPromoteRank(e.target.value)} placeholder="Например: Младший Сержант" list="rank-options" />
                  <datalist id="rank-options">
                    {[...(ranks.courses || []), ...(ranks.ranks || []), ...(ranks.instructorLadder || [])].map(s => <option key={s.id} value={s.to} />)}
                  </datalist>
                </label>
              </div>
              <label className="field">
                Основание / примечание
                <input value={promoteNote} onChange={e => setPromoteNote(e.target.value)} placeholder="Например: 1-й курс сдан, присяга принята" maxLength={500} />
              </label>
              <button className="btn btn-primary" disabled={busy || !promoteRank.trim()} onClick={async () => {
                setBusy(true); setError('');
                try {
                  await post('promote', { memberId: staffMember.id, rank: promoteRank.trim(), note: promoteNote.trim() });
                  await load();
                } catch (e) { setError(e.message); } finally { setBusy(false); }
              }}>
                <Check size={15} /> Присвоить звание
              </button>

              <div className="section-head compact" style={{ marginTop: 22 }}>
                <h2>Журнал сотрудника <span className="count">{staffJournal.length}</span></h2>
              </div>
              {staffJournal.length === 0 ? <div className="empty">Записей нет.</div> : (
                <div className="rank-entries">
                  {staffJournal.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)).map(e => (
                    <div className="rank-entry-slim" key={e.id}>
                      <span className="rank-entry-pts">+{fmtNum(e.points)}</span>
                      <span className="grow"><b>{e.activityTitle}{e.count > 1 ? ` ×${e.count}` : ''}</b><small>{e.date} · принимал {e.whoAccepted} · у {e.whoFrom}</small></span>
                      <span className={`rank-cat ${e.category === 'instructor' ? 'is-instr' : 'is-other'}`}>{e.category === 'instructor' ? 'Инструкт.' : 'Прочее'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(data.promotions || []).length > 0 && (
            <div className="panel" style={{ marginTop: 16 }}>
              <h2>История повышений</h2>
              {data.promotions.map(p => (
                <div className="list-row" key={p.id}>
                  <Medal size={17} />
                  <span className="grow">
                    <b>{p.memberName}: {p.from || '—'} → {p.to}</b>
                    <small>{fmtDate(p.createdAt)} · присвоил {p.byName || '—'}{p.note ? ` · ${p.note}` : ''}</small>
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {modal && (
        <EntryForm
          editing={modal}
          activities={activities}
          onChange={setModal}
          onClose={() => setModal(null)}
          onSaved={async () => { await load(); setModal(null); }}
          busy={busy}
          setBusy={setBusy}
          member={member}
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

function EntryForm({ editing, activities, onChange, onClose, onSaved, busy, setBusy, member }) {
  const [formError, setFormError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadingLabel, setUploadingLabel] = useState('');
  const fileRef = useRef(null);

  const set = (k, v) => onChange({ ...editing, [k]: v });
  const act = activities.find(a => a.id === editing.activityId);
  const instructorActs = activities.filter(a => a.category === 'instructor');
  const otherActs = activities.filter(a => a.category !== 'instructor');
  const count = Math.max(1, Math.min(50, Number(editing.count) || 1));
  const points = (Number(act?.points) || 0) * count;

  // подставляем ник из профиля в «кто принимал», если пусто
  useEffect(() => {
    if (!editing.whoAccepted && member) {
      const nick = member.characterName || member.login || member.name || '';
      if (nick) onChange({ ...editing, whoAccepted: nick });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    if (!editing.activityId) return setFormError('Поле 1: выберите, что принимали');
    if (!String(editing.whoAccepted || '').trim()) return setFormError('Поле 2: укажите, кто принимал (ваш тег)');
    if (!String(editing.whoFrom || '').trim()) return setFormError('Поле 3: укажите, у кого принимали (тег)');
    if (!String(editing.date || '').trim()) return setFormError('Поле 4: укажите дату');
    setBusy(true);
    try {
      const res = await apiFetch('/api/ranks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'entry:save',
          id: editing.id || undefined,
          activityId: editing.activityId,
          whoAccepted: editing.whoAccepted,
          whoFrom: editing.whoFrom,
          date: editing.date,
          media: editing.media || [],
          link: editing.link || '',
          notes: editing.notes || '',
          count,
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
      <section className="modal modal-wide" role="dialog" aria-modal="true" aria-label="Запись в журнал баллов">
        <div className="modal-head">
          <div>
            <span className="overline">ЖУРНАЛ БАЛЛОВ АУСБ</span>
            <h2>{editing.id ? 'Редактировать запись' : 'Новая запись'}</h2>
          </div>
          <button className="modal-close" style={{ position: 'static' }} onClick={onClose} aria-label="Закрыть"><X size={20} /></button>
        </div>

        <div className="report-form-fields">
          <label className="field">
            <span className="field-num">1</span> Что принимали
            <select value={editing.activityId} onChange={e => set('activityId', e.target.value)}>
              <optgroup label="Инструкторская деятельность">
                {instructorActs.map(a => <option key={a.id} value={a.id}>{a.title} — {a.points} б.</option>)}
              </optgroup>
              <optgroup label="Не инструкторская деятельность">
                {otherActs.map(a => <option key={a.id} value={a.id}>{a.title} — {a.points} б.</option>)}
              </optgroup>
            </select>
          </label>

          <div className="form-grid">
            <label className="field">
              <span className="field-num">2</span> Кто принимал (ваш тег @)
              <input value={editing.whoAccepted} onChange={e => set('whoAccepted', e.target.value)} placeholder="Например: @Иван_Иванов" />
            </label>
            <label className="field">
              <span className="field-num">3</span> У кого принимали (тег @)
              <input value={editing.whoFrom} onChange={e => set('whoFrom', e.target.value)} placeholder="Например: @Курсант_Петров" />
            </label>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field-num">4</span> Дата
              <input type="date" value={editing.date} onChange={e => set('date', e.target.value)} />
            </label>
            <label className="field">
              Количество за раз <small>Если провели несколько подряд</small>
              <input type="number" min="1" max="50" value={editing.count || 1} onChange={e => set('count', e.target.value)} />
            </label>
          </div>

          <div className="field">
            <span className="field-num">5</span> Фото / видео фиксация
            <div className="upload-zone">
              <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden
                onChange={e => { uploadFiles(e.target.files); e.target.value = ''; }} />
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
                    {m.kind === 'video' ? <video src={m.url} muted playsInline preload="metadata" /> : <img src={m.url} alt={m.name || ''} />}
                    <span className="upload-preview-kind">{m.kind === 'video' ? <Video size={12} /> : <ImageIcon size={12} />}</span>
                    <button className="upload-preview-remove" onClick={() => set('media', editing.media.filter((_, k) => k !== i))} aria-label="Удалить"><X size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-grid">
            <label className="field">
              Ссылка на отчёт в Discord <small>Необязательно</small>
              <input value={editing.link || ''} onChange={e => set('link', e.target.value)} placeholder="https://discord.com/channels/..." />
            </label>
            <label className="field">
              Примечание <small>Необязательно</small>
              <input value={editing.notes || ''} onChange={e => set('notes', e.target.value)} placeholder="Краткий итог" maxLength={2000} />
            </label>
          </div>
        </div>

        <div className="rank-points-preview">
          <Calculator size={16} />
          <span>Начисление:</span>
          <strong>+{fmtNum(points)} баллов</strong>
          {act && <small>{act.category === 'instructor' ? 'Инструкторская деятельность' : 'Не инструкторская деятельность'}{count > 1 ? ` · ${act.points} × ${count}` : ''}</small>}
        </div>

        {formError && <p className="profile-error" role="alert">{formError}</p>}

        <div className="profile-actions">
          <button className="profile-save" disabled={busy} onClick={save}>
            <Check size={15} /> {busy ? 'Сохранение...' : 'Сохранить запись'}
          </button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}
