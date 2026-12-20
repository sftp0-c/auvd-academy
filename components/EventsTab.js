'use client';

import { apiFetch } from '@/lib/basePath';
import { copyDeepLink } from '@/lib/deepLinks';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, Plus, X, Check, Trash2, Pencil, MapPin, Clock3, Users,
  ChevronDown, ChevronUp, Send, UserRound, Bell, Link2,
} from 'lucide-react';

const TYPE_LABELS = {
  'сбор': 'Сбор', 'построение': 'Построение', 'лекция': 'Лекция', 'тренировка': 'Тренировка',
  'аттестация': 'Аттестация', 'поставка': 'Поставка', 'мероприятие': 'Мероприятие', 'другое': 'Другое',
};
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const EMPTY = {
  id: '', title: '', description: '', type: 'сбор', startsAt: '', durationMin: 60,
  place: '', limit: 0, published: true,
};

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}
function fmtTime(ts) {
  return ts ? new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
}
function toLocalInput(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dayParts(ts) {
  const d = new Date(ts);
  return { day: String(d.getDate()).padStart(2, '0'), month: MONTHS[d.getMonth()] || '' };
}

export default function EventsTab({ member, staff, initialEventId = null, onConsumeInitial }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('upcoming');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openRsvps, setOpenRsvps] = useState({});
  const [rsvpLists, setRsvpLists] = useState({});

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/events', { cache: 'no-store' });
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
    const res = await apiFetch('/api/events', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Ошибка');
    return j;
  };

  const events = data?.events || [];
  const now = Date.now();
  const shown = useMemo(() => {
    if (filter === 'upcoming') return events.filter(e => (e.startsAt || 0) + (e.durationMin || 0) * 60000 >= now);
    if (filter === 'past') return events.filter(e => (e.startsAt || 0) + (e.durationMin || 0) * 60000 < now).reverse();
    return events;
  }, [events, filter, now]);

  const upcomingCount = events.filter(e => (e.startsAt || 0) + (e.durationMin || 0) * 60000 >= now).length;

  const rsvp = async (ev, value) => {
    setError('');
    try {
      await post('event:rsvp', { id: ev.id, value: ev.my === value ? '' : value });
      await load();
    } catch (e) { setError(e.message); }
  };

  const remove = async id => {
    if (!confirm('Удалить событие?')) return;
    try { await post('event:delete', { id }); await load(); } catch (e) { setError(e.message); }
  };

  const [targetEventId, setTargetEventId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  useEffect(() => {
    if (initialEventId) {
      setTargetEventId(initialEventId);
      setFilter('all');
      onConsumeInitial?.();
    }
  }, [initialEventId, onConsumeInitial]);

  useEffect(() => {
    if (!targetEventId || loading) return;
    setTimeout(() => {
      const el = document.getElementById('ev-' + targetEventId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  }, [targetEventId, loading, filter]);

  const [info, setInfo] = useState('');
  const remind = async id => {
    try {
      const j = await post('event:remind', { id });
      setError('');
      setInfo(j.message || 'Напоминание отправлено');
      setTimeout(() => setInfo(''), 4000);
      await load();
    } catch (e) { setError(e.message); }
  };

  const toggleRsvps = async ev => {
    const next = !openRsvps[ev.id];
    setOpenRsvps(o => ({ ...o, [ev.id]: next }));
    if (next && !rsvpLists[ev.id]) {
      try {
        const res = await apiFetch('/api/events', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'event:rsvps', id: ev.id }),
        });
        const j = await res.json();
        if (res.ok) setRsvpLists(l => ({ ...l, [ev.id]: j.list || [] }));
      } catch {}
    }
  };

  const openCreate = () => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    d.setMinutes(0, 0, 0);
    setModal({ ...EMPTY, startsAt: toLocalInput(d.getTime()) });
  };

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">РАСПИСАНИЕ</span>
          <h1>Календарь сборов и построений</h1>
          <p>Общие сборы, построения, лекции и тренировки. Отметьтесь «Буду» или «Не смогу» — руководство увидит список.</p>
        </div>
        {data?.canCreate && (
          <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Создать событие</button>
        )}
      </div>

      {error && <div className="notice is-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}
      {info && <div className="notice">{info}<button onClick={() => setInfo('')}><X size={14} /></button></div>}

      <div className="ev-toolbar">
        <div className="ev-filters">
          <button className={filter === 'upcoming' ? 'active' : ''} onClick={() => setFilter('upcoming')}>
            Предстоящие <span>{upcomingCount}</span>
          </button>
          <button className={filter === 'past' ? 'active' : ''} onClick={() => setFilter('past')}>
            Прошедшие <span>{events.length - upcomingCount}</span>
          </button>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
            Все <span>{events.length}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="kb-loading"><span className="spinner" /> Загрузка календаря...</div>
      ) : shown.length === 0 ? (
        <div className="panel empty">
          <CalendarDays size={42} strokeWidth={1.2} style={{ opacity: 0.4, marginBottom: 10 }} />
          <p>{filter === 'upcoming' ? 'Предстоящих событий пока нет.' : filter === 'past' ? 'Прошедших событий нет.' : 'Событий пока нет.'}</p>
        </div>
      ) : (
        <div className="ev-list">
          {shown.map(ev => {
            const dt = dayParts(ev.startsAt);
            const isPast = (ev.startsAt || 0) + (ev.durationMin || 0) * 60000 < now;
            const full = ev.limit > 0 && ev.going >= ev.limit;
            return (
              <article id={`ev-${ev.id}`} className={`ev-card ${isPast ? 'is-past' : ''} ${targetEventId === ev.id ? 'is-target' : ''}`} key={ev.id}>
                <div className="ev-date">
                  <strong>{dt.day}</strong>
                  <span>{dt.month}</span>
                </div>
                <div className="ev-body">
                  <div className="ev-head">
                    <span className={`ev-type ev-type--${ev.type}`}>{TYPE_LABELS[ev.type] || ev.type}</span>
                    {!ev.published && <span className="ev-hidden">Черновик</span>}
                    <h3>{ev.title}</h3>
                    <button
                      type="button"
                      className="btn-mini"
                      style={{ marginLeft: 'auto' }}
                      title="Копировать ссылку на событие"
                      onClick={async () => { if (await copyDeepLink({ tab: 'events', id: ev.id })) { setCopiedId(ev.id); setTimeout(() => setCopiedId(''), 1500); } }}
                    >
                      {copiedId === ev.id ? <Check size={12} /> : <Link2 size={12} />}
                    </button>
                  </div>
                  <div className="ev-meta">
                    <span><Clock3 size={13} /> {fmtTime(ev.startsAt)}{ev.durationMin ? ` · ${ev.durationMin} мин` : ''}</span>
                    {ev.place && <span><MapPin size={13} /> {ev.place}</span>}
                    <span><Users size={13} /> Буду: {ev.going}{ev.limit ? ` / ${ev.limit}` : ''}{ev.maybe ? ` · Возможно: ${ev.maybe}` : ''}</span>
                    {ev.limit > 0 && <span className={full ? 'ev-full' : ''}>{full ? 'Мест нет' : `Свободно: ${Math.max(0, ev.limit - ev.going)}`}</span>}
                  </div>
                  {ev.description && <p className="ev-desc">{ev.description}</p>}

                  {member && !isPast && (
                    <div className="ev-actions">
                      <button
                        className={`ev-btn ev-btn--going ${ev.my === 'going' ? 'is-on' : ''}`}
                        disabled={ev.my !== 'going' && full}
                        onClick={() => rsvp(ev, 'going')}
                        title={ev.my === 'going' ? 'Нажмите, чтобы отменить' : 'Я приду'}
                      >
                        <Check size={14} /> {ev.my === 'going' ? 'Вы идёте' : 'Буду'}
                      </button>
                      <button
                        className={`ev-btn ev-btn--no ${ev.my === 'no' ? 'is-on' : ''}`}
                        onClick={() => rsvp(ev, 'no')}
                        title={ev.my === 'no' ? 'Нажмите, чтобы отменить' : 'Не смогу прийти'}
                      >
                        <X size={14} /> {ev.my === 'no' ? 'Вы отказались' : 'Не смогу'}
                      </button>
                      <button
                        className={`ev-btn ev-btn--maybe ${ev.my === 'maybe' ? 'is-on' : ''}`}
                        onClick={() => rsvp(ev, 'maybe')}
                      >
                        Возможно
                      </button>
                    </div>
                  )}

                  {staff && (
                    <div className="ev-staff">
                      <button className="mini-link" onClick={() => toggleRsvps(ev)}>
                        {openRsvps[ev.id] ? <ChevronUp size={13} /> : <ChevronDown size={13} />} Список ответивших
                      </button>
                      <span className="ev-staff-actions">
                        {!isPast && (
                          <button className="btn-mini" onClick={() => remind(ev.id)} title="Отправить напоминание всем, кто не отказался"><Bell size={13} /> Напомнить</button>
                        )}
                        <button className="btn-mini" onClick={() => setModal({ ...ev, startsAt: toLocalInput(ev.startsAt) })}><Pencil size={13} /> Изменить</button>
                        <button className="btn-mini danger" onClick={() => remove(ev.id)}><Trash2 size={13} /> Удалить</button>
                      </span>
                      {openRsvps[ev.id] && (
                        <div className="ev-rsvp-list">
                          {(rsvpLists[ev.id] || []).length === 0 && <small>Пока никто не ответил.</small>}
                          {(rsvpLists[ev.id] || []).map(r => (
                            <span className={`ev-rsvp-item ev-rsvp-item--${r.value}`} key={r.userId}>
                              <UserRound size={12} /> {r.name}{r.rank ? ` · ${r.rank}` : ''}
                              <em>{r.value === 'going' ? 'Буду' : r.value === 'no' ? 'Не сможет' : 'Возможно'}</em>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!member && (
        <div className="panel empty" style={{ marginTop: 16 }}>
          <Bell size={30} strokeWidth={1.3} style={{ opacity: 0.4, marginBottom: 8 }} />
          <p>Войдите в аккаунт, чтобы отмечаться «Буду / Не смогу» и получать уведомления о сборах.</p>
        </div>
      )}

      {modal && (
        <EventForm
          editing={modal}
          onChange={setModal}
          onClose={() => setModal(null)}
          onSaved={async () => { await load(); setModal(null); }}
          busy={busy}
          setBusy={setBusy}
        />
      )}
    </>
  );
}

function EventForm({ editing, onChange, onClose, onSaved, busy, setBusy }) {
  const [formError, setFormError] = useState('');
  const set = (k, v) => onChange({ ...editing, [k]: v });

  const save = async () => {
    setFormError('');
    if (!String(editing.title || '').trim()) return setFormError('Укажите название события');
    if (!editing.startsAt) return setFormError('Укажите дату и время начала');
    setBusy(true);
    try {
      const res = await apiFetch('/api/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'event:save',
          id: editing.id || undefined,
          title: editing.title,
          description: editing.description,
          type: editing.type,
          startsAt: new Date(editing.startsAt).getTime(),
          durationMin: Number(editing.durationMin) || 0,
          place: editing.place,
          limit: Number(editing.limit) || 0,
          published: editing.published !== false,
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
      <section className="modal modal-wide" role="dialog" aria-modal="true" aria-label="Событие календаря">
        <div className="modal-head">
          <div>
            <span className="overline">КАЛЕНДАРЬ</span>
            <h2>{editing.id ? 'Редактировать событие' : 'Новое событие'}</h2>
          </div>
          <button className="modal-close" style={{ position: 'static' }} onClick={onClose} aria-label="Закрыть"><X size={20} /></button>
        </div>

        <div className="form-grid">
          <label className="field">
            Название
            <input value={editing.title} onChange={e => set('title', e.target.value)} placeholder="Например: Общее построение" maxLength={160} />
          </label>
          <label className="field">
            Тип
            <select value={editing.type} onChange={e => set('type', e.target.value)}>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            Дата и время начала
            <input type="datetime-local" value={editing.startsAt} onChange={e => set('startsAt', e.target.value)} />
          </label>
          <label className="field">
            Длительность, минут
            <input type="number" min="0" max="600" value={editing.durationMin} onChange={e => set('durationMin', e.target.value)} />
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            Место
            <input value={editing.place} onChange={e => set('place', e.target.value)} placeholder="Например: Академия, главный вход" maxLength={160} />
          </label>
          <label className="field">
            Лимит мест <small>0 — без ограничения</small>
            <input type="number" min="0" max="500" value={editing.limit} onChange={e => set('limit', e.target.value)} />
          </label>
        </div>
        <label className="field">
          Описание
          <textarea rows={3} value={editing.description} onChange={e => set('description', e.target.value)} placeholder="Что взять, к чему быть готовым, порядок проведения" maxLength={3000} />
        </label>
        <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={editing.published !== false} onChange={e => set('published', e.target.checked)} />
          Опубликовать и разослать уведомление сотрудникам
        </label>

        {formError && <p className="profile-error" role="alert">{formError}</p>}

        <div className="profile-actions">
          <button className="profile-save" disabled={busy} onClick={save}>
            <Send size={15} /> {busy ? 'Сохранение...' : editing.id ? 'Сохранить' : 'Создать событие'}
          </button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}
