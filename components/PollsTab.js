'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3, Check, Clock3, Plus, Trash2, UserRound, Users, Vote, X,
  LockKeyhole, Eye, Pencil,
} from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { fmtDateTime } from './ui';

const AUDIENCE_LABELS = {
  all: 'Все сотрудники',
  cadet: 'Все курсанты (1 и 2 курс)',
  cadet1: 'Академисты 1 курса',
  cadet2: 'Академисты 2 курса',
  instructor: 'Инструкторы',
  leadership: 'Руководство',
};

function timeLeft(endsAt) {
  if (!endsAt) return '';
  const ms = endsAt - Date.now();
  if (ms <= 0) return 'завершён';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h >= 24) return `ещё ${Math.floor(h / 24)} д.`;
  if (h > 0) return `ещё ${h} ч. ${m} мин.`;
  return `ещё ${m} мин.`;
}

function fmtEnds(ts) {
  return ts ? new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}

const EMPTY_FORM = { id: '', title: '', description: '', options: ['', ''], multi: false, audience: 'all', endsAt: '', anonymous: false, showResults: true };

function toLocalInput(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function PollsTab({ member, staff, initialPollId = null, onConsumeInitial }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('active');
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const autoSelected = useRef(false);

  const flash = (m, err = false) => { setInfo(m); if (err) setError(m); else setError(''); if (m) setTimeout(() => setInfo(prev => prev === m ? '' : prev), 3500); };

  const loadList = useCallback(async ({ silent = false } = {}) => {
    if (!member) return;
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch('/api/polls', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки опросов');
      setData(j);
      if (!autoSelected.current && !initialPollId && (j.polls || []).length) {
        autoSelected.current = true;
        setSelectedId(j.polls[0].id);
      }
    } catch (e) { if (!silent) setError(e instanceof Error ? e.message : 'Ошибка'); }
    finally { if (!silent) setLoading(false); }
  }, [member, initialPollId]);

  const loadDetail = useCallback(async (id, { silent = false } = {}) => {
    if (!member || !id) { setDetail(null); return; }
    if (!silent) setLoadingDetail(true);
    try {
      const res = await apiFetch(`/api/polls?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) setDetail(j.poll);
    } catch {} finally { if (!silent) setLoadingDetail(false); }
  }, [member]);

  useEffect(() => { if (member) loadList(); }, [loadList, member]);

  useEffect(() => {
    if (initialPollId) { setSelectedId(initialPollId); setFilter('all'); onConsumeInitial?.(); }
  }, [initialPollId, onConsumeInitial]);

  useEffect(() => { if (selectedId) loadDetail(selectedId); }, [selectedId, loadDetail]);

  // автообновление результатов (живой опрос) — каждые 8 сек, если вкладка видима
  useEffect(() => {
    if (!member || !selectedId) return undefined;
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      loadList({ silent: true });
      loadDetail(selectedId, { silent: true });
    }, 8000);
    return () => clearInterval(t);
  }, [member, selectedId, loadList, loadDetail]);

  const post = async (action, payload = {}) => {
    const res = await apiFetch('/api/polls', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Ошибка');
    return j;
  };

  const vote = async (poll, optionIds) => {
    setBusy(true); setError('');
    try {
      const j = await post('poll:vote', { id: poll.id, optionIds });
      setDetail(j.poll);
      flash(j.message || 'Голос учтён');
      await loadList({ silent: true });
    } catch (e) { flash(e instanceof Error ? e.message : 'Ошибка голосования', true); }
    finally { setBusy(false); }
  };

  const removePoll = async id => {
    if (!confirm('Удалить опрос вместе с голосами?')) return;
    setBusy(true);
    try { await post('poll:delete', { id }); setSelectedId(null); setDetail(null); await loadList({ silent: true }); flash('Опрос удалён'); }
    catch (e) { flash(e.message, true); } finally { setBusy(false); }
  };

  const closePoll = async id => {
    try { const j = await post('poll:close', { id }); await loadDetail(id, { silent: true }); await loadList({ silent: true }); flash(j.message || 'Опрос завершён'); }
    catch (e) { flash(e.message, true); }
  };

  const openCreate = () => { setForm({ ...EMPTY_FORM, options: ['', ''], endsAt: toLocalInput(Date.now() + 3 * 86400000) }); setFormOpen(true); };

  const editPoll = poll => {
    setForm({
      id: poll.id, title: poll.title, description: poll.description || '', options: poll.options.map(o => o.text),
      multi: poll.multi, audience: poll.audience || 'all', endsAt: toLocalInput(poll.endsAt), anonymous: poll.anonymous, showResults: poll.showResults !== false,
    });
    setFormOpen(true);
  };

  const savePoll = async () => {
    const title = form.title.trim();
    const options = form.options.map(o => o.trim()).filter(Boolean);
    if (!title) return flash('Укажите вопрос опроса', true);
    if (options.length < 2) return flash('Нужно минимум 2 варианта ответа', true);
    setBusy(true);
    try {
      const j = await post('poll:save', {
        id: form.id || undefined, title, description: form.description, options, multi: form.multi,
        audience: form.audience, endsAt: form.endsAt ? new Date(form.endsAt).getTime() : 0,
        anonymous: form.anonymous, showResults: form.showResults,
      });
      setFormOpen(false);
      await loadList({ silent: true });
      if (j.id) setSelectedId(j.id);
      flash(j.message || 'Опрос сохранён');
    } catch (e) { flash(e.message, true); } finally { setBusy(false); }
  };

  if (!member) {
    return (
      <div className="panel empty">
        <Vote size={40} strokeWidth={1.2} style={{ opacity: 0.4, marginBottom: 10 }} />
        <p>Войдите в аккаунт, чтобы участвовать в опросах состава.</p>
      </div>
    );
  }

  const polls = data?.polls || [];
  const canCreate = Boolean(data?.canCreate);
  const now = Date.now();
  const shown = useMemo(() => polls.filter(p => {
    if (filter === 'active') return p.active;
    if (filter === 'ended') return !p.active;
    return true;
  }), [polls, filter]);

  const isClosed = poll => !poll.active || (poll.endsAt && poll.endsAt < now);
  const canSeeResults = poll => staff || poll.showResults !== false || poll.myOptionIds?.length > 0 || isClosed(poll);
  const myVote = detail?.myOptionIds || [];

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">ОБРАТНАЯ СВЯЗЬ</span>
          <h1>Опросы и голосования</h1>
          <p>Быстрые опросы состава: удобное время сбора, мнения по службе, выбор тем. Результаты обновляются в реальном времени.</p>
        </div>
        {canCreate && <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Создать опрос</button>}
      </div>

      {error && <div className="notice is-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}
      {info && !error && <div className="notice">{info}<button onClick={() => setInfo('')}><X size={14} /></button></div>}

      <div className="polls-filters">
        {[['active', 'Активные'], ['ended', 'Завершённые'], ['all', 'Все']].map(([id, label]) => (
          <button key={id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>

      <div className="polls-layout">
        <aside className="panel polls-list">
          {loading ? <div className="empty">Загрузка...</div> : shown.length === 0 ? (
            <div className="empty">
              <Vote size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
              Опросов пока нет.{canCreate ? ' Создайте первый!' : ''}
            </div>
          ) : shown.map(p => (
            <button key={p.id} className={`poll-item ${selectedId === p.id ? 'is-active' : ''}`} onClick={() => setSelectedId(p.id)}>
              <div className="poll-item-top">
                <span className={`pill ${isClosed(p) ? 'completed' : 'approved'}`}>{isClosed(p) ? 'Завершён' : 'Активен'}</span>
                {p.multi && <span className="poll-tag">Множ. выбор</span>}
                {p.anonymous && <span className="poll-tag"><LockKeyhole size={10} /> Анонимно</span>}
                {p.myOptionIds?.length > 0 && <span className="poll-voted"><Check size={11} /> Вы голосовали</span>}
              </div>
              <b className="poll-item-title">{p.title}</b>
              <small className="poll-item-meta">
                <Users size={11} /> {p.votersCount} {p.votersCount === 1 ? 'участник' : 'участников'} · {p.optionsCount} вар.
                {p.endsAt ? ` · ${isClosed(p) ? 'до ' + fmtEnds(p.endsAt) : timeLeft(p.endsAt)}` : ''}
              </small>
            </button>
          ))}
        </aside>

        <section className="panel poll-detail">
          {!selectedId && <div className="empty"><Vote size={30} style={{ opacity: 0.3, marginBottom: 8 }} /><p>Выберите опрос слева.</p></div>}
          {selectedId && loadingDetail && !detail && <div className="empty">Загрузка...</div>}
          {detail && (() => {
            const closed = isClosed(detail);
            const showRes = canSeeResults(detail);
            const totalVotes = detail.totalVotes || 0;
            const voted = myVote.length > 0;
            return (
              <>
                <header className="poll-head">
                  <div className="poll-head-main">
                    <h2>{detail.title}</h2>
                    {detail.description && <p>{detail.description}</p>}
                    <div className="poll-meta">
                      <span><UserRound size={12} /> {detail.authorName || '—'}</span>
                      <span><Clock3 size={12} /> {fmtDateTime(detail.createdAt)}</span>
                      {detail.endsAt > 0 && <span><Clock3 size={12} /> до {fmtEnds(detail.endsAt)} {closed ? '' : `(${timeLeft(detail.endsAt)})`}</span>}
                      <span><Users size={12} /> Кому: {AUDIENCE_LABELS[detail.audience] || detail.audience || 'Все'}</span>
                      {detail.anonymous && <span><LockKeyhole size={12} /> Анонимный</span>}
                    </div>
                  </div>
                  {(staff || canCreate) && (
                    <div className="poll-head-actions">
                      {!closed && <button className="btn-mini" onClick={() => closePoll(detail.id)}><Check size={13} /> Завершить</button>}
                      <button className="btn-mini" onClick={() => editPoll(detail)}><Pencil size={13} /> Изменить</button>
                      <button className="btn-mini danger" onClick={() => removePoll(detail.id)}><Trash2 size={13} /> Удалить</button>
                    </div>
                  )}
                </header>

                <div className="poll-options">
                  {detail.options.map(o => {
                    const pct = totalVotes ? Math.round((o.votes / totalVotes) * 100) : 0;
                    const chosen = myVote.includes(o.id);
                    const clickable = !closed && (!voted || detail.multi);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className={`poll-option ${chosen ? 'is-chosen' : ''} ${showRes ? 'has-results' : ''}`}
                        disabled={!clickable || busy}
                        onClick={() => {
                          if (detail.multi) {
                            const next = chosen ? myVote.filter(x => x !== o.id) : [...myVote, o.id];
                            if (next.length) vote(detail, next);
                          } else {
                            vote(detail, [o.id]);
                          }
                        }}
                      >
                        <span className="poll-option-bar" style={{ width: showRes ? `${pct}%` : chosen ? '100%' : '0%' }} />
                        <span className="poll-option-main">
                          <span className="poll-option-check">{chosen ? <Check size={13} /> : null}</span>
                          <span className="poll-option-text">{o.text}</span>
                          {showRes && <span className="poll-option-pct">{pct}% · {o.votes}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {detail.multi && !closed && (
                  <p className="poll-hint">Можно выбрать несколько вариантов — просто нажимайте на нужные (голос обновляется сразу).</p>
                )}
                {!showRes && !closed && (
                  <p className="poll-hint"><Eye size={13} /> Результаты появятся после вашего голоса.</p>
                )}
                {!closed && voted && !detail.allowRevote && (
                  <div className="poll-voted-note"><Check size={14} /> Ваш голос учтён{detail.anonymous ? ' (анонимно)' : ''}. Спасибо за участие!</div>
                )}
                {closed && (
                  <div className="poll-closed-note"><BarChart3 size={14} /> Опрос завершён · всего голосов: {totalVotes} · участников: {detail.votersCount}</div>
                )}

                {staff && detail.voters && detail.voters.length > 0 && (
                  <div className="poll-voters">
                    <h3>Кто голосовал <span className="count">{detail.voters.length}</span></h3>
                    <div className="poll-voters-list">
                      {detail.voters.map(v => (
                        <span className="poll-voter" key={v.userId + v.at}>
                          <UserRound size={12} /> {v.name}
                          <em>{v.optionTexts.join(', ')}</em>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </section>
      </div>

      {formOpen && (
        <PollForm form={form} setForm={setForm} busy={busy} onClose={() => setFormOpen(false)} onSave={savePoll} />
      )}
    </>
  );
}

function PollForm({ form, setForm, busy, onClose, onSave }) {
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal modal-wide" role="dialog" aria-modal="true" aria-label="Опрос">
        <div className="modal-head">
          <div>
            <span className="overline">ОПРОС</span>
            <h2>{form.id ? 'Редактировать опрос' : 'Новый опрос'}</h2>
          </div>
          <button className="modal-close" style={{ position: 'static' }} onClick={onClose} aria-label="Закрыть"><X size={20} /></button>
        </div>

        <label className="field">Вопрос<input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Например: Во сколько удобно провести общий сбор?" maxLength={200} /></label>
        <label className="field">Описание (необязательно)<textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)} placeholder="Уточнения, контекст" maxLength={1500} /></label>

        <div className="field">
          Варианты ответа
          <div className="poll-options-edit">
            {form.options.map((o, i) => (
              <div className="poll-option-edit" key={i}>
                <span className="poll-option-idx">{i + 1}</span>
                <input value={o} onChange={e => set('options', form.options.map((x, k) => k === i ? e.target.value : x))} placeholder={`Вариант ${i + 1}`} maxLength={200} />
                {form.options.length > 2 && (
                  <button type="button" className="btn-mini danger" onClick={() => set('options', form.options.filter((_, k) => k !== i))}><X size={12} /></button>
                )}
              </div>
            ))}
            {form.options.length < 12 && (
              <button type="button" className="btn-mini" onClick={() => set('options', [...form.options, ''])}><Plus size={13} /> Добавить вариант</button>
            )}
          </div>
        </div>

        <div className="form-grid">
          <label className="field">Кому виден опрос
            <select value={form.audience} onChange={e => set('audience', e.target.value)}>
              {Object.entries(AUDIENCE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="field">Дата окончания <small>Пусто — не ограничено</small>
            <input type="datetime-local" value={form.endsAt} onChange={e => set('endsAt', e.target.value)} />
          </label>
        </div>

        <div className="poll-checks">
          <label className="leadership-override"><input type="checkbox" checked={form.multi} onChange={e => set('multi', e.target.checked)} /> Несколько вариантов ответа</label>
          <label className="leadership-override"><input type="checkbox" checked={form.anonymous} onChange={e => set('anonymous', e.target.checked)} /> Анонимный (не показывать кто как голосовал)</label>
          <label className="leadership-override"><input type="checkbox" checked={form.showResults} onChange={e => set('showResults', e.target.checked)} /> Показывать результаты до голосования</label>
        </div>

        <div className="profile-actions">
          <button className="profile-save" disabled={busy} onClick={onSave}><Check size={15} /> {busy ? 'Сохранение...' : form.id ? 'Сохранить опрос' : 'Опубликовать опрос'}</button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}
