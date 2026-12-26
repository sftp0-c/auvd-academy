'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award, CalendarDays, ClipboardCheck, Clock3, FileSpreadsheet,
  Archive, ArchiveRestore, Copy, GraduationCap, KeyRound, Lock, Plus, Radio, RotateCcw, Search, ShieldCheck, Trash2, UserRound, Link2, Check,
} from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { copyDeepLink } from '@/lib/deepLinks';
import {
  ROLE_LABELS, STATUS_LABELS, SectionHead, fmtDate, fmtDateTime, fmtDuration, initials,
} from './ui';

const RSVP_LABELS = { going: 'Буду', maybe: 'Возможно', no: 'Не смогу' };
const isOnline = ts => Boolean(ts) && (Date.now() - ts) < 15 * 60 * 1000;

export default function DossierTab({ staff, currentUser = null, initialMemberId = null, onConsumeInitial, onSelectMember, onOpenTicket }) {
  const [members, setMembers] = useState([]);
  const [can, setCan] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgErr, setMsgErr] = useState(false);

  const [promoteRank, setPromoteRank] = useState('');
  const [promoteNote, setPromoteNote] = useState('');
  const [roleVal, setRoleVal] = useState('cadet');
  const [copiedLink, setCopiedLink] = useState(false);
  const [tempPw, setTempPw] = useState('');
  const [copiedPw, setCopiedPw] = useState(false);
  const [noteText, setNoteText] = useState('');

  const flash = (text, isErr = false) => {
    setMsg(text);
    setMsgErr(isErr);
  };

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiFetch('/api/dossier', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) {
        setMembers(j.members || []);
        setCan(j.can || {});
      }
    } catch {}
    setLoadingList(false);
  }, []);

  const loadDetail = useCallback(async id => {
    if (!id) { setDetail(null); return; }
    setLoadingDetail(true);
    try {
      const res = await apiFetch(`/api/dossier?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) {
        setDetail(j);
        setCan(j.can || {});
        setPromoteRank(j.rankProgress?.next?.to || '');
        setPromoteNote('');
        setRoleVal(j.member?.role || 'cadet');
      } else {
        flash(j.error || 'Не удалось загрузить досье', true);
      }
    } catch {
      flash('Ошибка подключения', true);
    }
    setLoadingDetail(false);
  }, []);

  useEffect(() => {
    if (staff) loadList();
  }, [loadList, staff]);

  useEffect(() => {
    if (initialMemberId) {
      setSelectedId(initialMemberId);
      onConsumeInitial?.();
    }
  }, [initialMemberId, onConsumeInitial]);

  useEffect(() => {
    setTempPw('');
    setNoteText('');
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const archivedCount = useMemo(() => members.filter(m => m.archived).length, [members]);
  const activeCount = members.length - archivedCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter(m => {
      if (roleFilter === 'archived') {
        if (!m.archived) return false;
      } else {
        if (m.archived) return false;
        if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      }
      if (!q) return true;
      return `${m.characterName} ${m.name} ${m.login} ${m.staticId} ${m.rank}`.toLowerCase().includes(q);
    });
  }, [members, query, roleFilter]);

  const act = async (action, payload = {}) => {
    if (!selectedId) return false;
    setBusy(true);
    flash('');
    try {
      const res = await apiFetch('/api/dossier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, memberId: selectedId, ...payload }),
      });
      const j = await res.json();
      if (!res.ok) {
        flash(j.error || 'Ошибка действия', true);
        setBusy(false);
        return false;
      }
      flash(j.message || 'Выполнено');
      await Promise.all([loadDetail(selectedId), loadList()]);
      setBusy(false);
      return j;
    } catch {
      flash('Ошибка сети', true);
      setBusy(false);
      return null;
    }
  };

  if (!staff) {
    return <div className="panel empty">Раздел доступен только инструкторам и руководству.</div>;
  }

  return (
    <>
      <SectionHead
        overline="КАДРЫ / ШТАБ"
        title="Досье личного состава"
        sub="Сводная карточка сотрудника: прогресс до звания, экзамены, заявки, отчёты, обзвоны и посещаемость."
      />

      {msg && (
        <div className={`notice ${msgErr ? 'is-error' : ''}`} role="status">
          {msg}
        </div>
      )}

      <div className="dossier-layout">
        <div className="panel dossier-list">
          <div className="dossier-filters">
            <label className="searchbox" style={{ flex: 1 }}>
              <Search size={15} />
              <input placeholder="Ник, имя, статик, звание..." value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} aria-label="Фильтр по роли">
              <option value="all">Активные ({activeCount})</option>
              <option value="cadet">Курсанты</option>
              <option value="instructor">Инструкторы</option>
              <option value="leadership">Руководство</option>
              <option value="admin">Админы</option>
              {archivedCount > 0 && <option value="archived">Архив ({archivedCount})</option>}
            </select>
          </div>

          <div className="dossier-rows">
            {loadingList ? (
              <div className="empty">Загрузка списка...</div>
            ) : filtered.length ? (
              filtered.map(m => (
                <button
                  key={m.id}
                  type="button"
                  className={`dossier-row ${selectedId === m.id ? 'is-active' : ''}`}
                  onClick={() => { setSelectedId(m.id); onSelectMember?.(m.id); flash(''); }}
                >
                  <span className="avatar-wrap">
                    <span className="avatar">
                      {m.avatarData ? <img src={m.avatarData} alt="" /> : initials(m.characterName || m.name)}
                    </span>
                    {isOnline(m.lastActiveAt) && <i className="online-dot" title="Онлайн (активность за 15 мин)" />}
                  </span>
                  <span className="dossier-row-main">
                    <b>{m.characterName || m.name}</b>
                    <small>
                      {m.staticId ? `${m.staticId} · ` : ''}{m.effectiveRank || ROLE_LABELS[m.role]}
                    </small>
                    <span className="dossier-row-tags">
                      <span>Тесты: {m.examsPassed}/{m.examsTotal}</span>
                      {m.points > 0 && <span>{m.points} б.</span>}
                      {m.blockedExams > 0 && <span className="is-warn">блок: {m.blockedExams}</span>}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <div className="empty">Сотрудники не найдены.</div>
            )}
          </div>
        </div>

        <div className="dossier-detail">
          {!selectedId && (
            <div className="panel empty">
              <UserRound size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
              <p style={{ margin: 0 }}>Выберите сотрудника из списка слева, чтобы открыть досье.</p>
            </div>
          )}

          {selectedId && loadingDetail && !detail && (
            <div className="panel empty">Загрузка карточки...</div>
          )}

          {selectedId && detail && (
            <>
              <div className="panel dossier-head-card">
                <div className="profile-hero" style={{ marginBottom: 14 }}>
                  <div className="profile-hero-avatar">
                    {detail.member.avatarData
                      ? <img src={detail.member.avatarData} alt="" />
                      : initials(detail.member.characterName || detail.member.name)}
                  </div>
                  <div className="profile-hero-info">
                    <h2>{detail.member.characterName || detail.member.name} {detail.member.archived && <span className="pill rejected" style={{ fontSize: 11, verticalAlign: 'middle' }}>Архив</span>}</h2>
                    <p>
                      {detail.member.rank || ROLE_LABELS[detail.member.role]}
                      {detail.member.department ? ` · ${detail.member.department}` : ''}
                      {detail.member.staticId ? ` · статик ${detail.member.staticId}` : ''}
                      {detail.member.login ? ` · @${detail.member.login}` : ''}
                    </p>
                    <small className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                      {isOnline(detail.member.lastActiveAt) && <span className="online-pill">● Онлайн</span>}
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock3 size={12} /> Активность: {fmtDateTime(detail.member.lastActiveAt)} · В академии с {fmtDate(detail.member.createdAt)}
                      </span>
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn-mini"
                    style={{ marginLeft: 'auto', alignSelf: 'flex-start' }}
                    onClick={async () => { if (await copyDeepLink({ tab: 'dossier', id: detail.member.id })) { setCopiedLink(true); setTimeout(() => setCopiedLink(false), 1500); } }}
                  >
                    {copiedLink ? <><Check size={12} /> Скопировано</> : <><Link2 size={12} /> Ссылка</>}
                  </button>
                </div>

                {detail.rankProgress?.next && (
                  <div className="dossier-progress">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                      <span>Прогресс: <b>{detail.rankProgress.effectiveRank} → {detail.rankProgress.next.to || detail.rankProgress.next.title}</b></span>
                      <b>{detail.rankProgress.percent}%</b>
                    </div>
                    <div className="progress-bar"><i style={{ width: `${detail.rankProgress.percent}%` }} /></div>
                  </div>
                )}

                <div className="stats dossier-mini-stats">
                  <div className="stat"><small>БАЛЛЫ</small><strong>{detail.rankProgress?.totals?.all || 0}</strong></div>
                  <div className="stat"><small>ТЕСТЫ</small><strong>{detail.exams.filter(e => e.passed).length}/{detail.exams.length}</strong></div>
                  <div className="stat"><small>СБОРЫ (БУДУ)</small><strong>{detail.eventCounts?.going || 0}</strong></div>
                  <div className="stat"><small>МАТЕРИАЛЫ</small><strong>{detail.viewsCount || 0}</strong></div>
                </div>

                {(can.promote || can.editRole) && (
                  <div className="dossier-actions-bar">
                    {can.promote && (
                      <div className="dossier-action-box">
                        <input
                          list="dossier-rank-options"
                          value={promoteRank}
                          onChange={e => setPromoteRank(e.target.value)}
                          placeholder="Новое звание"
                        />
                        <datalist id="dossier-rank-options">
                          {(detail.rankProgress?.allRankNames || []).map(r => <option key={r} value={r} />)}
                        </datalist>
                        <input
                          value={promoteNote}
                          onChange={e => setPromoteNote(e.target.value)}
                          placeholder="Комментарий (необязательно)"
                        />
                        <button
                          className="btn btn-primary"
                          disabled={busy || !promoteRank.trim()}
                          onClick={async () => {
                            if (await act('member:promote', { rank: promoteRank, note: promoteNote })) {
                              setPromoteNote('');
                            }
                          }}
                        >
                          <Award size={14} /> Повысить
                        </button>
                      </div>
                    )}
                    {can.editRole && (
                      <div className="dossier-action-box">
                        <select value={roleVal} onChange={e => setRoleVal(e.target.value)} aria-label="Роль">
                          <option value="cadet">Курсант</option>
                          <option value="instructor">Инструктор</option>
                          <option value="leadership">Руководство</option>
                          <option value="admin">Администратор</option>
                        </select>
                        <button
                          className="btn-mini"
                          disabled={busy || roleVal === detail.member.role}
                          onClick={() => act('member:role', { role: roleVal })}
                        >
                          <ShieldCheck size={13} /> Сменить роль
                        </button>
                        <button
                          className="btn-mini"
                          disabled={busy}
                          onClick={async () => {
                            if (!confirm(`Сбросить пароль для «${detail.member.characterName || detail.member.name}»?`)) return;
                            const res = await act('member:reset-password');
                            if (res?.tempPassword) { setTempPw(res.tempPassword); setCopiedPw(false); }
                          }}
                        >
                          <KeyRound size={13} /> Сбросить пароль
                        </button>
                        {currentUser?.id !== detail.member.id && (
                          <button
                            className={`btn-mini ${detail.member.archived ? '' : 'danger'}`}
                            disabled={busy}
                            onClick={() => {
                              const next = !detail.member.archived;
                              if (confirm(next ? 'Перенести сотрудника в архив? Вход в аккаунт будет заблокирован, история сохранится.' : 'Восстановить сотрудника из архива?')) {
                                act('member:archive', { archived: next });
                              }
                            }}
                          >
                            {detail.member.archived ? <><ArchiveRestore size={13} /> Восстановить</> : <><Archive size={13} /> В архив</>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tempPw && (
                  <div className="atlas-template-box" style={{ marginTop: 12 }}>
                    <div className="atlas-template-head">
                      <span><KeyRound size={12} /> Временный пароль (передайте сотруднику и закройте)</span>
                      <button
                        type="button"
                        className="btn-mini"
                        onClick={async () => {
                          try { await navigator.clipboard.writeText(tempPw); setCopiedPw(true); setTimeout(() => setCopiedPw(false), 1600); } catch {}
                        }}
                      >
                        {copiedPw ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Копировать</>}
                      </button>
                    </div>
                    <div className="atlas-template-text" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 15 }}>
                      {tempPw}
                    </div>
                  </div>
                )}
              </div>

              <div className="panel" style={{ marginTop: 14 }}>
                <h2><Lock size={15} /> Внутренние заметки штаба <span className="count">{(detail.notes || []).length}</span></h2>
                <p className="muted" style={{ marginTop: 0, fontSize: 12 }}>Видны только инструкторам и руководству. Удобно для характеристик и пометок по обучению.</p>
                <form
                  className="dossier-note-form"
                  onSubmit={async e => {
                    e.preventDefault();
                    if (!noteText.trim() || busy) return;
                    const res = await act('note:add', { text: noteText });
                    if (res?.ok) setNoteText('');
                  }}
                >
                  <input
                    value={noteText}
                    onChange={e => setNoteText(e.target.value)}
                    placeholder="Добавить заметку о сотруднике..."
                    maxLength={1000}
                  />
                  <button type="submit" className="btn-mini" disabled={busy || !noteText.trim()}>
                    <Plus size={13} /> Добавить
                  </button>
                </form>
                {(detail.notes || []).length ? detail.notes.map(n => {
                  const canDel = currentUser && (currentUser.role === 'admin' || currentUser.role === 'leadership' || n.authorId === currentUser.id);
                  return (
                    <div className="list-row" key={n.id}>
                      <span className="grow">
                        <span style={{ display: 'block', fontSize: 13 }}>{n.text}</span>
                        <small>{n.authorName} · {fmtDateTime(n.createdAt)}</small>
                      </span>
                      {canDel && (
                        <button
                          type="button"
                          className="btn-mini danger"
                          disabled={busy}
                          onClick={() => act('note:delete', { noteId: n.id })}
                          title="Удалить заметку"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                }) : <div className="empty">Заметок пока нет.</div>}
              </div>

              <div className="panel" style={{ marginTop: 14 }}>
                <h2><ClipboardCheck size={16} /> Экзамены и попытки</h2>
                {detail.exams.map(ex => (
                  <div className="list-row wrap" key={ex.id}>
                    <span className="grow">
                      <b>{ex.title}</b>
                      <small>
                        Попыток: {ex.attempts}/{ex.attemptLimit}
                        {ex.extraAttempts > 0 ? ` (+${ex.extraAttempts} доп.)` : ''}
                        {ex.bestScore !== null ? ` · лучший: ${ex.bestScore}/${ex.maxScore}` : ' · не сдавал'}
                        {ex.nextAt > Date.now() ? ` · кулдаун до ${fmtDateTime(ex.nextAt)}` : ''}
                      </small>
                    </span>
                    <span className={`pill ${ex.passed ? 'approved' : ex.blocked ? 'rejected' : 'pending'}`}>
                      {ex.passed ? 'Сдан' : ex.blocked ? 'Заблокирован' : 'Доступен'}
                    </span>
                    {can.grantAttempt && !ex.passed && (
                      <button className="btn-mini" disabled={busy} onClick={() => act('exam:grant-attempt', { examId: ex.id })} title="Добавить +1 попытку и снять кулдаун">
                        <Plus size={12} /> +1 попытка
                      </button>
                    )}
                    {can.grantAttempt && !ex.passed && ex.nextAt > Date.now() && (
                      <button className="btn-mini" disabled={busy} onClick={() => act('exam:reset-cooldown', { examId: ex.id })}>
                        Снять ожидание
                      </button>
                    )}
                    {can.resetExam && (ex.attempts > 0 || ex.passed) && (
                      <button
                        className="btn-mini danger"
                        disabled={busy}
                        onClick={() => { if (confirm(`Сбросить попытки и статус по «${ex.title}»?`)) act('exam:reset', { examId: ex.id }); }}
                      >
                        <RotateCcw size={12} /> Сброс
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="two-col" style={{ marginTop: 14 }}>
                <div className="panel">
                  <h2>История результатов <span className="count">{detail.results.length}</span></h2>
                  {detail.results.length ? detail.results.slice(0, 15).map(r => (
                    <div className="list-row" key={r.id}>
                      <span className="grow">
                        <b>{r.examTitle}</b>
                        <small>
                          {fmtDateTime(r.createdAt)} · {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}
                          {r.durationSec ? ` · ${fmtDuration(r.durationSec)}` : ''}
                          {r.timedOut ? ' · тайм-аут' : ''}
                        </small>
                      </span>
                      <strong className="score">{r.score}/{r.maxScore}</strong>
                    </div>
                  )) : <div className="empty">Нет результатов.</div>}
                </div>

                <div className="panel">
                  <h2><GraduationCap size={16} /> Заявки на курсы <span className="count">{detail.applications.length}</span></h2>
                  {detail.applications.length ? detail.applications.slice(0, 15).map(a => (
                    <div className="list-row" key={a.id}>
                      <span className="grow">
                        <b>{a.ticketNumber ? `#${a.ticketNumber} · ` : ''}{a.course}</b>
                        <small>{fmtDate(a.createdAt)}{a.answer ? ` · ${a.answer}` : ''}</small>
                      </span>
                      <span className={`pill ${a.status}`}>{STATUS_LABELS[a.status] || a.status}</span>
                      {onOpenTicket && (
                        <button type="button" className="btn-mini" onClick={() => onOpenTicket(a.id)}>Тикет</button>
                      )}
                    </div>
                  )) : <div className="empty">Заявок нет.</div>}
                </div>
              </div>

              <div className="two-col" style={{ marginTop: 14 }}>
                <div className="panel">
                  <h2><Radio size={16} /> Обзвоны <span className="count">{detail.interviews.length}</span></h2>
                  {detail.interviews.length ? detail.interviews.map(iv => (
                    <div className="list-row" key={iv.id}>
                      <span className="grow">
                        <b>{iv.candidate}</b>
                        <small>{fmtDate(iv.createdAt)} · {iv.authorName || 'Инструктор'}{iv.notes ? ` · ${iv.notes}` : ''}</small>
                      </span>
                      <strong className="score">{iv.total}/{iv.maxTotal || 25}</strong>
                    </div>
                  )) : <div className="empty">Протоколов нет.</div>}
                </div>

                <div className="panel">
                  <h2><CalendarDays size={16} /> Сборы <span className="count">{detail.events.length}</span></h2>
                  {detail.events.length ? detail.events.slice(0, 12).map(ev => (
                    <div className="list-row" key={ev.id}>
                      <span className="grow">
                        <b>{ev.title}</b>
                        <small>{fmtDateTime(ev.startsAt)} · {ev.type}</small>
                      </span>
                      <span className={`pill ${ev.rsvp === 'going' ? 'approved' : ev.rsvp === 'no' ? 'rejected' : 'pending'}`}>
                        {RSVP_LABELS[ev.rsvp] || ev.rsvp}
                      </span>
                    </div>
                  )) : <div className="empty">Отметок нет.</div>}
                </div>
              </div>

              <div className="two-col" style={{ marginTop: 14 }}>
                <div className="panel">
                  <h2><FileSpreadsheet size={16} /> Отчёты о лекциях <span className="count">{detail.reports.length}</span></h2>
                  {detail.reports.length ? detail.reports.slice(0, 10).map(r => (
                    <div className="list-row" key={r.id}>
                      <span className="grow">
                        <b>{r.conducted}</b>
                        <small>{r.date} · вёл: {r.lecturer} · кому: {r.audience}</small>
                      </span>
                    </div>
                  )) : <div className="empty">Отчётов нет.</div>}
                </div>

                <div className="panel">
                  <h2><Award size={16} /> Повышения <span className="count">{detail.rankProgress?.promotions?.length || 0}</span></h2>
                  {(detail.rankProgress?.promotions || []).length ? detail.rankProgress.promotions.map(p => (
                    <div className="list-row" key={p.id}>
                      <span className="grow">
                        <b>{p.from ? `${p.from} → ` : ''}{p.to}</b>
                        <small>{fmtDate(p.createdAt)} · {p.byName}{p.note ? ` · ${p.note}` : ''}</small>
                      </span>
                    </div>
                  )) : <div className="empty">Повышений пока нет.</div>}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
