'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Clock3,
  GraduationCap, Link2, Lock, MessageSquare, Plus, RefreshCw, RotateCcw,
  Search, Send, Settings2, Trash2, UserCheck, UserRound, X,
} from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { copyDeepLink } from '@/lib/deepLinks';
import { ROLE_LABELS, STATUS_LABELS, initials } from './ui';

const CANNED_REPLIES = [
  ['Одобрено · Ордынка', 'Заявка одобрена! Ждём вас в здании УВД по ЦАО (ул. Малая Ордынка, лит. «а») в назначенное время.'],
  ['Уточните время', 'Здравствуйте! Подскажите, в какое время и день вам удобно пройти курс / собеседование?'],
  ['Сдайте тест', 'Перед практическим занятием, пожалуйста, пройдите вводный тест «Начало службы» в разделе «Экзамены».'],
  ['Ожидаем в спецсвязи', 'Просьба зайти в спецсвязь (Discord) УВД по ЦАО за 5 минут до начала и приготовить микрофон.'],
  ['Курс завершён', 'Курс успешно пройден, поздравляю! Тикет закрываю — если появятся вопросы, создайте новую заявку.'],
];

const FILTERS = [
  ['open', 'Открытые'],
  ['pending', 'Ожидают'],
  ['closed', 'Закрытые'],
  ['all', 'Все'],
];

function fmtShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

function fmtDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function toLocalInput(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function RequestsTab({
  data,
  member,
  staff,
  initialTicketId = null,
  onConsumeInitial,
  onSelectTicket,
  onOpenDossier,
  onUnreadChange,
}) {
  const defaultCourses = (data?.settings && data.settings.courses) || ['Вводный курс АУВД'];

  const [tickets, setTickets] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [courses, setCourses] = useState(defaultCourses);
  const [canManage, setCanManage] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingList, setLoadingList] = useState(true);

  const [filter, setFilter] = useState('open');
  const [onlyMine, setOnlyMine] = useState(false);
  const [query, setQuery] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [draft, setDraft] = useState('');
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(false);

  const [manageOpen, setManageOpen] = useState(false);
  const [editStatus, setEditStatus] = useState('pending');
  const [editWhen, setEditWhen] = useState('');
  const [editAssignee, setEditAssignee] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newCourse, setNewCourse] = useState(defaultCourses[0] || 'Вводный курс АУВД');
  const [newMedium, setNewMedium] = useState('');
  const [newNote, setNewNote] = useState('');
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const rootRef = useRef(null);
  const messagesRef = useRef(null);
  const inputRef = useRef(null);
  const lastMsgCountRef = useRef(0);
  const lastTicketIdRef = useRef(null);
  const autoSelectedRef = useRef(false);

  const flashInfo = msg => {
    setInfo(msg);
    if (msg) setTimeout(() => setInfo(prev => (prev === msg ? '' : prev)), 3000);
  };

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el || el.disabled) return;
      const active = document.activeElement;
      if (!active || active === document.body || active === el || rootRef.current?.contains(active)) {
        el.focus({ preventScroll: true });
      }
    });
  }, []);

  const syncSummaryInList = useCallback(detail => {
    if (!detail) return;
    setTickets(prev => {
      const next = prev.map(t => (t.id === detail.id ? { ...detail, messages: undefined } : t));
      if (!next.some(t => t.id === detail.id)) next.unshift({ ...detail, messages: undefined });
      next.sort((a, b) => {
        if (a.closed !== b.closed) return a.closed ? 1 : -1;
        return (b.lastMessageAt || 0) - (a.lastMessageAt || 0);
      });
      onUnreadChange?.(next.reduce((s, t) => s + (t.unreadCount || 0), 0));
      return next;
    });
  }, [onUnreadChange]);

  const loadList = useCallback(async ({ silent = false } = {}) => {
    if (!member) return;
    if (!silent) setLoadingList(true);
    try {
      const res = await apiFetch('/api/tickets', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Не удалось загрузить заявки');
      setTickets(j.tickets || []);
      setStaffList(j.staffList || []);
      if (Array.isArray(j.courses) && j.courses.length) setCourses(j.courses);
      setCanManage(Boolean(j.canManage));
      setIsAdmin(Boolean(j.isAdmin));
      onUnreadChange?.(Number(j.totalUnread) || 0);
      if (!autoSelectedRef.current && !initialTicketId && (j.tickets || []).length > 0) {
        autoSelectedRef.current = true;
        setSelectedId(prev => prev || j.tickets[0].id);
      }
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [initialTicketId, member, onUnreadChange]);

  const loadDetail = useCallback(async (id, { silent = false, markRead = true } = {}) => {
    if (!member || !id) { setTicket(null); return; }
    if (!silent) setLoadingDetail(true);
    try {
      const url = `/api/tickets?id=${encodeURIComponent(id)}${markRead ? '&markRead=1' : ''}`;
      const res = await apiFetch(url, { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) {
        if (!silent) setError(j.error || 'Не удалось открыть тикет');
        return;
      }
      setTicket(j.ticket);
      setCanManage(Boolean(j.canManage));
      setIsAdmin(Boolean(j.isAdmin));
      syncSummaryInList(j.ticket);
    } catch {
      if (!silent) setError('Ошибка соединения');
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, [member, syncSummaryInList]);

  useEffect(() => {
    if (member) loadList();
  }, [loadList, member]);

  useEffect(() => {
    if (initialTicketId) {
      autoSelectedRef.current = true;
      setFilter('all');
      setSelectedId(initialTicketId);
      setMobileShowDetail(true);
      onConsumeInitial?.();
    }
  }, [initialTicketId, onConsumeInitial]);

  useEffect(() => {
    if (selectedId && member) {
      setManageOpen(false);
      setInternal(false);
      loadDetail(selectedId, { markRead: true });
    }
  }, [selectedId, member, loadDetail]);

  useEffect(() => {
    if (!ticket) return;
    setEditStatus(ticket.status || 'pending');
    setEditWhen(toLocalInput(ticket.scheduledAt));
    setEditAssignee(ticket.assignedTo || '');
    if (ticket.closed && staff && !canManage) setInternal(true);
  }, [ticket?.id, ticket?.status, ticket?.closed, ticket?.scheduledAt, ticket?.assignedTo, staff, canManage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll messages when opening a ticket or when new messages arrive
  useEffect(() => {
    if (!ticket) return;
    const count = (ticket.messages || []).length;
    const switched = lastTicketIdRef.current !== ticket.id;
    const grew = count > lastMsgCountRef.current;
    lastTicketIdRef.current = ticket.id;
    lastMsgCountRef.current = count;
    if ((switched || grew) && messagesRef.current) {
      requestAnimationFrame(() => {
        if (messagesRef.current) {
          messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
        }
      });
    }
  }, [ticket]);

  // Silent polling every 10s while tab is visible
  useEffect(() => {
    if (!member) return;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      loadList({ silent: true });
      if (selectedId) loadDetail(selectedId, { silent: true, markRead: true });
    }, 10_000);
    return () => clearInterval(id);
  }, [loadDetail, loadList, member, selectedId]);

  const counts = useMemo(() => {
    const c = { all: tickets.length, open: 0, pending: 0, closed: 0, mine: 0 };
    for (const t of tickets) {
      if (t.closed) c.closed++;
      else c.open++;
      if (t.status === 'pending') c.pending++;
      if (member && t.assignedTo === member.id) c.mine++;
    }
    return c;
  }, [tickets, member]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter(t => {
      if (filter === 'open' && t.closed) return false;
      if (filter === 'pending' && t.status !== 'pending') return false;
      if (filter === 'closed' && !t.closed) return false;
      if (staff && onlyMine && t.assignedTo !== member?.id) return false;
      if (!q) return true;
      return `#${t.ticketNumber} ${t.course} ${t.memberDisplayName} ${t.memberName} ${t.memberStaticId} ${t.medium} ${t.lastMessage?.text || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, filter, onlyMine, query, staff, member?.id]);

  const selectTicket = id => {
    setSelectedId(id);
    setMobileShowDetail(true);
    setError('');
    onSelectTicket?.(id);
  };

  const postTicket = async (action, payload = {}) => {
    const res = await apiFetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || 'Ошибка запроса');
    return j;
  };

  const handleCreate = async e => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError('');
    try {
      const j = await postTicket('ticket:create', {
        course: newCourse,
        medium: newMedium,
        note: newNote,
      });
      setCreateOpen(false);
      setNewMedium('');
      setNewNote('');
      setFilter('open');
      autoSelectedRef.current = true;
      setTicket(j.ticket);
      setSelectedId(j.id);
      setMobileShowDetail(true);
      syncSummaryInList(j.ticket);
      onSelectTicket?.(j.id);
      flashInfo(j.message || 'Заявка создана');
      focusInput();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать заявку');
    } finally {
      setCreating(false);
    }
  };

  const handleSend = async e => {
    e?.preventDefault();
    if (!ticket || sending) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError('');
    setDraft('');
    focusInput();
    try {
      const j = await postTicket('ticket:message', { id: ticket.id, text, internal });
      setTicket(j.ticket);
      syncSummaryInList(j.ticket);
    } catch (err) {
      setDraft(text);
      setError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
      focusInput();
    }
  };

  const handleQuickUpdate = async (patch, successMsg) => {
    if (!ticket || acting) return;
    setActing(true);
    setError('');
    try {
      const j = await postTicket('ticket:update', { id: ticket.id, ...patch });
      setTicket(j.ticket);
      syncSummaryInList(j.ticket);
      setManageOpen(false);
      flashInfo(successMsg || j.message || 'Сохранено');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления');
    } finally {
      setActing(false);
    }
  };

  const handleClaim = async unassign => {
    if (!ticket || acting) return;
    setActing(true);
    setError('');
    try {
      const j = await postTicket('ticket:claim', { id: ticket.id, unassign });
      setTicket(j.ticket);
      syncSummaryInList(j.ticket);
      flashInfo(j.message || 'Сохранено');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setActing(false);
    }
  };

  const handleDelete = async () => {
    if (!ticket || acting) return;
    if (!confirm(`Удалить тикет #${ticket.ticketNumber} («${ticket.course}»)? Переписка будет потеряна.`)) return;
    setActing(true);
    setError('');
    try {
      const j = await postTicket('ticket:delete', { id: ticket.id });
      const deletedId = ticket.id;
      setTicket(null);
      setSelectedId(null);
      setMobileShowDetail(false);
      setTickets(prev => {
        const next = prev.filter(t => t.id !== deletedId);
        onUnreadChange?.(next.reduce((s, t) => s + (t.unreadCount || 0), 0));
        return next;
      });
      onSelectTicket?.('');
      flashInfo(j.message || 'Тикет удалён');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    } finally {
      setActing(false);
    }
  };

  if (!member) {
    return (
      <>
        <div className="section-head">
          <div>
            <span className="overline">КУРСЫ / ТИКЕТЫ</span>
            <h1>Заявки на обучение</h1>
            <p>Оставьте заявку на курс и общайтесь с инструктором прямо внутри тикета.</p>
          </div>
        </div>
        <div className="panel empty">
          <p style={{ margin: '0 0 14px' }}>Войдите в академию, чтобы записаться на курс и открыть переписку с инструктором.</p>
          <Link className="btn btn-primary" href="/login">Войти или зарегистрироваться <ArrowRight size={15} /></Link>
        </div>
      </>
    );
  }

  const isClosed = Boolean(ticket?.closed);
  const canReply = Boolean(ticket && (!isClosed || canManage || (staff && internal)));
  const isAssignedToMe = Boolean(ticket && member && ticket.assignedTo === member.id);

  return (
    <div ref={rootRef}>
      <div className="section-head">
        <div>
          <span className="overline">КУРСЫ / ТИКЕТЫ</span>
          <h1>Заявки на обучение</h1>
          <p>
            {staff
              ? 'Общайтесь с курсантами, берите заявки в работу, назначайте время и оставляйте внутренние заметки.'
              : 'Создайте заявку на курс — вся переписка с инструктором и назначенное время хранятся в тикете.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              loadList();
              if (selectedId) loadDetail(selectedId, { markRead: true });
            }}
            title="Обновить список и сообщения"
          >
            <RefreshCw size={15} /> Обновить
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> Новая заявка
          </button>
        </div>
      </div>

      {error && (
        <div className="notice is-error" role="alert">
          {error}
          <button onClick={() => setError('')} aria-label="Закрыть"><X size={14} /></button>
        </div>
      )}
      {info && (
        <div className="notice" role="status">
          {info}
          <button onClick={() => setInfo('')} aria-label="Закрыть"><X size={14} /></button>
        </div>
      )}

      <div className={`tickets-layout ${mobileShowDetail ? 'is-detail' : ''}`}>
        {/* LEFT: Ticket List */}
        <aside className="panel tickets-list">
          <div className="tickets-list-top">
            <label className="searchbox">
              <Search size={15} />
              <input
                placeholder="Поиск: #номер, курс, ник..."
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
            <div className="tickets-filters">
              {FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={filter === id ? 'is-active' : ''}
                  onClick={() => setFilter(id)}
                >
                  {label} <span>{counts[id]}</span>
                </button>
              ))}
              {staff && (
                <button
                  type="button"
                  className={onlyMine ? 'is-active' : ''}
                  onClick={() => setOnlyMine(v => !v)}
                  title="Только заявки, назначенные на вас"
                >
                  Мои <span>{counts.mine}</span>
                </button>
              )}
            </div>
          </div>

          <div className="tickets-rows">
            {loadingList ? (
              <div className="empty">Загрузка тикетов...</div>
            ) : filtered.length ? (
              filtered.map(t => (
                <button
                  key={t.id}
                  type="button"
                  className={`ticket-item ${selectedId === t.id ? 'is-active' : ''} ${t.unreadCount > 0 ? 'is-unread' : ''}`}
                  onClick={() => selectTicket(t.id)}
                >
                  <div className="ticket-item-top">
                    <span className="ticket-num">#{t.ticketNumber || '—'}</span>
                    <span className={`pill ${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span>
                    {t.unreadCount > 0 && <span className="ticket-unread">{t.unreadCount}</span>}
                    <span className="ticket-time">{fmtShort(t.lastMessageAt)}</span>
                  </div>
                  <div className="ticket-item-title">{t.course}</div>
                  {staff && (
                    <div className="ticket-item-who">
                      <span>{t.memberDisplayName}{t.memberStaticId ? ` · ${t.memberStaticId}` : ''}</span>
                      {t.assignedName && <span className="ticket-assignee">→ {t.assignedName}</span>}
                    </div>
                  )}
                  <div className="ticket-item-preview">
                    {t.lastMessage ? (
                      <>
                        {t.lastMessage.internal && <Lock size={11} style={{ marginRight: 4, verticalAlign: -1 }} />}
                        {t.lastMessage.kind === 'system' ? '' : `${t.lastMessage.authorName}: `}
                        {t.lastMessage.text}
                      </>
                    ) : (
                      t.medium ? `Связь: ${t.medium}` : 'Сообщений пока нет'
                    )}
                  </div>
                </button>
              ))
            ) : (
              <div className="empty">
                {tickets.length === 0 ? (
                  <>
                    <GraduationCap size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
                    <p style={{ margin: '0 0 10px' }}>Заявок пока нет.</p>
                    <button type="button" className="btn-mini" onClick={() => setCreateOpen(true)}>
                      <Plus size={13} /> Создать заявку
                    </button>
                  </>
                ) : (
                  'По фильтру ничего не найдено.'
                )}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT: Active Ticket Chat */}
        <section className="panel ticket-detail">
          {!selectedId && (
            <div className="empty ticket-empty">
              <MessageSquare size={32} style={{ opacity: 0.35, marginBottom: 10 }} />
              <p style={{ margin: 0 }}>Выберите тикет слева или создайте новую заявку.</p>
            </div>
          )}

          {selectedId && loadingDetail && !ticket && (
            <div className="empty ticket-empty">Загрузка переписки...</div>
          )}

          {selectedId && ticket && (
            <>
              <header className="ticket-head">
                <div className="ticket-head-main">
                  <button
                    type="button"
                    className="btn-mini ticket-back-btn"
                    onClick={() => setMobileShowDetail(false)}
                    aria-label="К списку"
                  >
                    <ArrowLeft size={14} /> Список
                  </button>
                  <div className="ticket-head-title-row">
                    <span className="ticket-num">#{ticket.ticketNumber || '—'}</span>
                    <h2>{ticket.course}</h2>
                    <span className={`pill ${ticket.status}`}>{STATUS_LABELS[ticket.status] || ticket.status}</span>
                  </div>
                  <div className="ticket-head-meta">
                    <span>
                      <UserRound size={12} /> {ticket.memberDisplayName}
                      {ticket.memberStaticId ? ` (${ticket.memberStaticId})` : ''}
                    </span>
                    <span><Clock3 size={12} /> {fmtDateTime(ticket.createdAt)}</span>
                    {ticket.medium && <span>Связь: <b>{ticket.medium}</b></span>}
                    {ticket.assignedName && (
                      <span className="ticket-meta-assigned">
                        <UserCheck size={12} /> Ведёт: <b>{ticket.assignedName}</b>
                      </span>
                    )}
                    {ticket.scheduledAt > 0 && (
                      <span className="ticket-meta-when">
                        <CalendarClock size={12} /> Назначено: <b>{fmtDateTime(ticket.scheduledAt)}</b>
                      </span>
                    )}
                  </div>
                </div>

                <div className="ticket-head-actions">
                  {staff && onOpenDossier && (
                    <button type="button" className="btn-mini" onClick={() => onOpenDossier(ticket.memberId)}>
                      <UserRound size={13} /> Досье
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={async () => {
                      if (await copyDeepLink({ tab: 'requests', id: ticket.id })) {
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1600);
                      }
                    }}
                  >
                    {copiedLink ? <><Check size={12} /> Скопировано</> : <><Link2 size={12} /> Ссылка</>}
                  </button>
                  {canManage && !ticket.assignedTo && (
                    <button type="button" className="btn-mini" disabled={acting} onClick={() => handleClaim(false)}>
                      <UserCheck size={13} /> Взять в работу
                    </button>
                  )}
                  {canManage && isAssignedToMe && (
                    <button type="button" className="btn-mini" disabled={acting} onClick={() => handleClaim(true)}>
                      Снять с себя
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={`btn-mini ${manageOpen ? 'is-active' : ''}`}
                      onClick={() => setManageOpen(v => !v)}
                    >
                      <Settings2 size={13} /> Управление
                    </button>
                  )}
                </div>
              </header>

              {canManage && manageOpen && (
                <div className="ticket-manage-bar">
                  <div className="ticket-manage-grid">
                    <label className="field">
                      Статус
                      <select value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                        <option value="pending">Ожидает</option>
                        <option value="approved">Одобрена</option>
                        <option value="rejected">Отклонена</option>
                        <option value="completed">Завершена</option>
                      </select>
                    </label>
                    <label className="field">
                      Назначить время
                      <input type="datetime-local" value={editWhen} onChange={e => setEditWhen(e.target.value)} />
                    </label>
                    <label className="field">
                      Ответственный
                      <select value={editAssignee} onChange={e => setEditAssignee(e.target.value)}>
                        <option value="">Не назначен</option>
                        {staffList.map(s => (
                          <option key={s.id} value={s.id}>{s.name} ({ROLE_LABELS[s.role] || s.role})</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="ticket-manage-btns">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={acting}
                      onClick={() => handleQuickUpdate({
                        status: editStatus,
                        scheduledAt: editWhen ? new Date(editWhen).getTime() : 0,
                        assignedTo: editAssignee,
                      })}
                    >
                      <Check size={14} /> Сохранить
                    </button>
                    {ticket.status === 'pending' && (
                      <>
                        <button type="button" className="btn-mini" disabled={acting} onClick={() => handleQuickUpdate({ status: 'approved' }, 'Заявка одобрена')}>
                          Одобрить
                        </button>
                        <button type="button" className="btn-mini danger" disabled={acting} onClick={() => handleQuickUpdate({ status: 'rejected' }, 'Заявка отклонена')}>
                          Отклонить
                        </button>
                      </>
                    )}
                    {ticket.status === 'approved' && (
                      <button type="button" className="btn-mini" disabled={acting} onClick={() => handleQuickUpdate({ status: 'completed' }, 'Тикет завершён')}>
                        <CheckCircle2 size={13} /> Завершить
                      </button>
                    )}
                    {isClosed && (
                      <button type="button" className="btn-mini" disabled={acting} onClick={() => handleQuickUpdate({ status: 'pending' }, 'Тикет переоткрыт')}>
                        <RotateCcw size={13} /> Переоткрыть
                      </button>
                    )}
                    {isAdmin && (
                      <button type="button" className="btn-mini danger" style={{ marginLeft: 'auto' }} disabled={acting} onClick={handleDelete}>
                        <Trash2 size={13} /> Удалить тикет
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="ticket-messages" ref={messagesRef}>
                {(ticket.messages || []).length === 0 ? (
                  <div className="ticket-sys">
                    Тикет #{ticket.ticketNumber} открыт · {fmtDateTime(ticket.createdAt)}. Напишите сообщение ниже.
                  </div>
                ) : (
                  ticket.messages.map(m => {
                    if (m.kind === 'system') {
                      return (
                        <div className="ticket-sys" key={m.id}>
                          {m.text} · <span>{fmtDateTime(m.createdAt)}</span>
                        </div>
                      );
                    }
                    const mine = m.authorId && member && m.authorId === member.id;
                    const isStaffAuthor = ['instructor', 'leadership', 'admin'].includes(m.authorRole);
                    return (
                      <div
                        key={m.id}
                        className={`ticket-msg ${mine ? 'is-mine' : ''} ${m.internal ? 'is-internal' : ''}`}
                      >
                        {!mine && (
                          <span className="avatar ticket-msg-avatar">
                            {initials(m.authorName)}
                          </span>
                        )}
                        <div className="ticket-msg-bubble">
                          <div className="ticket-msg-head">
                            <b>{m.authorName || 'Пользователь'}</b>
                            {m.internal ? (
                              <span className="ticket-role-tag is-internal">
                                <Lock size={10} /> Заметка для штаба
                              </span>
                            ) : isStaffAuthor ? (
                              <span className="ticket-role-tag">
                                {ROLE_LABELS[m.authorRole] || 'Штаб'}
                              </span>
                            ) : null}
                            <small>{fmtDateTime(m.createdAt)}</small>
                          </div>
                          <div className="ticket-msg-text">{m.text}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                className={`ticket-composer ${internal ? 'is-internal' : ''}`}
                onSubmit={handleSend}
              >
                {isClosed && !canManage && (
                  <div className="ticket-closed-note">
                    Тикет закрыт ({STATUS_LABELS[ticket.status]}). Если остались вопросы, создайте новую заявку.
                  </div>
                )}

                {(canReply || staff) && (
                  <>
                    {staff && (
                      <div className="ticket-composer-top">
                        <label className="ticket-internal-toggle">
                          <input
                            type="checkbox"
                            checked={internal}
                            disabled={isClosed && !canManage}
                            onChange={e => { setInternal(e.target.checked); focusInput(); }}
                          />
                          <Lock size={12} /> Внутренняя заметка (курсант не увидит)
                        </label>
                        {isClosed && (
                          <span className="muted" style={{ fontSize: 11 }}>
                            Тикет закрыт — можно оставить заметку или ответить
                          </span>
                        )}
                      </div>
                    )}
                    {staff && !internal && canReply && (
                      <div className="ticket-canned">
                        {CANNED_REPLIES.map(([label, text]) => (
                          <button
                            key={label}
                            type="button"
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => {
                              setDraft(prev => (prev.trim() ? `${prev.trim()}\n${text}` : text));
                              focusInput();
                            }}
                            title={text}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="ticket-composer-row">
                      <textarea
                        ref={inputRef}
                        rows={2}
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSend();
                          }
                        }}
                        placeholder={
                          internal
                            ? 'Внутренняя заметка для инструкторов и руководства...'
                            : 'Напишите сообщение... (Enter — отправить, Shift+Enter — перенос)'
                        }
                        maxLength={2000}
                        aria-busy={sending}
                      />
                      <button
                        type="submit"
                        onMouseDown={e => e.preventDefault()}
                        disabled={sending || !draft.trim()}
                        aria-label="Отправить"
                        title={internal ? 'Сохранить внутреннюю заметку' : 'Отправить сообщение'}
                      >
                        {internal ? <Lock size={17} /> : <Send size={17} />}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </>
          )}
        </section>
      </div>

      {/* CREATE TICKET MODAL */}
      {createOpen && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setCreateOpen(false); }}>
          <section className="modal" role="dialog" aria-modal="true" aria-label="Новая заявка на курс">
            <div className="modal-head">
              <div>
                <span className="overline">НОВЫЙ ТИКЕТ</span>
                <h2>Запись на курс</h2>
              </div>
              <button className="modal-close" style={{ position: 'static' }} onClick={() => setCreateOpen(false)} aria-label="Закрыть">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <label className="field">
                Курс
                <select value={newCourse} onChange={e => setNewCourse(e.target.value)}>
                  {courses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="field">
                Удобное время / способ связи
                <input
                  value={newMedium}
                  onChange={e => setNewMedium(e.target.value)}
                  placeholder="Например: после 18:00, Discord"
                  maxLength={80}
                />
              </label>
              <label className="field">
                Первое сообщение (необязательно)
                <textarea
                  rows={4}
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Расскажите о себе: звание, подразделение, вопросы по курсу..."
                  maxLength={2000}
                />
              </label>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Отмена</button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  <Send size={15} /> {creating ? 'Создание...' : 'Создать тикет'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
