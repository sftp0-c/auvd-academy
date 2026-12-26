'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Bookmark, ChevronRight, ClipboardCheck, KeyRound, LogOut, Monitor, Sparkles, Trophy } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { ROLE_LABELS, SectionHead, fmtDate, fmtDateTime, fmtDuration, initials } from './ui';
import PushToggle from './PushToggle';

export default function ProfileTab({ data, go, reload, onStartTour }) {
  const member = data.member;
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [repPw, setRepPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState(false);
  const [sessBusy, setSessBusy] = useState(false);
  const [sessMsg, setSessMsg] = useState('');

  const changePassword = async e => {
    e.preventDefault();
    setPwMsg('');
    setPwErr(false);
    if (newPw.length < 6) { setPwMsg('Новый пароль должен быть не короче 6 символов'); setPwErr(true); return; }
    if (newPw !== repPw) { setPwMsg('Новые пароли не совпадают'); setPwErr(true); return; }
    setPwBusy(true);
    try {
      const res = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'password:change', currentPassword: curPw, newPassword: newPw }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Не удалось сменить пароль');
      setCurPw(''); setNewPw(''); setRepPw('');
      setPwMsg(j.message || 'Пароль обновлён');
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : 'Ошибка');
      setPwErr(true);
    } finally {
      setPwBusy(false);
    }
  };
  const results = (data.results || []).filter(r => !member || r.memberId === member.id);
  const views = data.views || [];
  const bookmarks = data.bookmarks || [];
  const content = data.content || [];
  const examState = data.examState || {};

  const exams = content.filter(c => c.type === 'exam');
  const passed = exams.filter(e => examState[e.id]?.passed).length;
  const pct = exams.length ? Math.round((passed / exams.length) * 100) : 0;

  const bestByExam = useMemo(() => {
    const m = {};
    for (const r of results) {
      const p = Math.round((r.score / Math.max(1, r.maxScore)) * 100);
      if (!m[r.examTitle] || p > m[r.examTitle]) m[r.examTitle] = p;
    }
    return m;
  }, [results]);

  const viewedIds = new Set(views.map(v => v.contentId));
  const reading = content.filter(c => c.type === 'lecture' || c.type === 'guide' || c.type === 'junior');
  const readCount = reading.filter(c => viewedIds.has(c.id)).length;
  const readPct = reading.length ? Math.round((readCount / reading.length) * 100) : 0;

  return (
    <>
      <SectionHead overline="ЛИЧНЫЙ КАБИНЕТ" title="Мой профиль" sub="Прогресс обучения, результаты экзаменов и закладки." />

      {!member ? (
        <div className="panel empty">
          <p style={{ margin: '0 0 14px' }}>Войдите в аккаунт, чтобы увидеть личный прогресс.</p>
          <Link className="btn btn-primary" href="/login">Войти <ArrowRight size={15} /></Link>
        </div>
      ) : (
        <>
          <div className="profile-hero">
            <div className="profile-hero-avatar">
              {member.avatarData ? <img src={member.avatarData} alt="" /> : initials(member.characterName || member.name)}
            </div>
            <div className="profile-hero-info">
              <h2>{member.characterName || member.name}</h2>
              <p>
                {member.rank || ROLE_LABELS[member.role]}
                {member.department ? ` · ${member.department}` : ''}
                {member.staticId ? ` · статик ${member.staticId}` : ''}
              </p>
            </div>
            <div className="profile-ring" style={{ '--p': pct }}>
              <svg viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" />
                <circle cx="40" cy="40" r="34" className="ring-fill" style={{ strokeDasharray: `${(pct / 100) * 213.6} 213.6` }} />
              </svg>
              <span>{pct}%</span>
            </div>
          </div>

          <div className="progress-cards">
            <div className="progress-card">
              <div className="progress-card-head"><ClipboardCheck size={17} /> Экзамены сданы</div>
              <strong>{passed} / {exams.length}</strong>
              <div className="progress-bar"><i style={{ width: `${pct}%` }} /></div>
              <small>Проходной порог — 90% по каждому тесту</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><BookOpen size={17} /> Материалы изучены</div>
              <strong>{readCount} / {reading.length}</strong>
              <div className="progress-bar"><i style={{ width: `${readPct}%` }} /></div>
              <small>Открытые лекции и документы</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><Trophy size={17} /> Попыток тестов</div>
              <strong>{results.length}</strong>
              <small>Записано результатов в журнале</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><Bookmark size={17} /> В закладках</div>
              <strong>{bookmarks.length}</strong>
              <small>Сохранённые материалы и документы</small>
            </div>
          </div>

          <div className="two-col" style={{ marginTop: 18 }}>
            <div className="panel">
              <h2>Результаты по экзаменам</h2>
              {exams.length ? exams.map(e => {
                const st = examState[e.id];
                const best = bestByExam[e.title];
                return (
                  <div className="list-row" key={e.id}>
                    <ClipboardCheck size={18} />
                    <span className="grow">
                      <b>{e.title}</b>
                      <small>
                        {st?.passed ? 'Сдан' : st?.attempts ? `Попыток: ${st.attempts}` : 'Не начат'}
                        {typeof best === 'number' ? ` · лучший результат ${best}%` : ''}
                      </small>
                    </span>
                    {st?.passed
                      ? <span className="pill approved">Зачёт</span>
                      : <span className="pill pending">В процессе</span>}
                  </div>
                );
              }) : <div className="empty">Экзамены не найдены.</div>}
              <button className="btn-mini" style={{ marginTop: 12 }} onClick={() => go('exams')}>
                Перейти к экзаменам <ChevronRight size={14} />
              </button>
            </div>

            <div className="panel">
              <h2>Последние результаты</h2>
              {results.length ? results.slice(-8).reverse().map(r => (
                <div className="list-row" key={r.id}>
                  <span className="grow">
                    <b>{r.examTitle}</b>
                    <small>
                      {fmtDate(r.createdAt)} · {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}
                      {r.durationSec ? ` · ${fmtDuration(r.durationSec)}` : ''}
                    </small>
                  </span>
                  <strong className="score">{r.score}/{r.maxScore}</strong>
                </div>
              )) : <div className="empty">Результатов пока нет.</div>}
            </div>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <h2>Мои закладки</h2>
            {bookmarks.length ? bookmarks.map(b => (
              <div className="list-row" key={b.id}>
                <Bookmark size={16} />
                <span className="grow">
                  <b>{b.title}</b>
                  <small>{b.kind === 'doc' ? 'Документ базы знаний' : b.kind === 'term' ? 'Термин' : 'Материал'}</small>
                </span>
                {b.kind === 'doc' && (
                  <button className="btn-mini" onClick={() => { window.location.hash = ''; go('kb'); }}>Открыть</button>
                )}
              </div>
            )) : <div className="empty">Закладок пока нет. Добавляйте документы из базы знаний и материалы.</div>}
          </div>

          <div style={{ marginTop: 18 }}>
            <PushToggle member={member} />
          </div>

          <div className="panel" style={{ marginTop: 18 }} data-tour="tour-restart">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}><Sparkles size={16} /> Обучение по сайту</h2>
            <p className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>
              Интерактивный тур по разделам академии: лекции, экзамены, шпаргалка, карта, заявки, отчёты и повышения.
            </p>
            <button type="button" className="btn btn-primary" onClick={onStartTour}>
              <Sparkles size={15} /> Пройти обучение заново
            </button>
          </div>

          <div className="two-col" style={{ marginTop: 18, alignItems: 'start' }}>
          <div className="panel">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}><KeyRound size={16} /> Безопасность: смена пароля</h2>
            <p className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>После смены пароля все остальные активные сессии будут завершены.</p>
            <form onSubmit={changePassword}>
              <label className="field">
                Текущий пароль
                <input type="password" required autoComplete="current-password" value={curPw} onChange={e => setCurPw(e.target.value)} />
              </label>
              <div className="form-grid">
                <label className="field">
                  Новый пароль
                  <input type="password" required minLength={6} maxLength={128} autoComplete="new-password" value={newPw} onChange={e => setNewPw(e.target.value)} />
                </label>
                <label className="field">
                  Повторите новый
                  <input type="password" required minLength={6} maxLength={128} autoComplete="new-password" value={repPw} onChange={e => setRepPw(e.target.value)} />
                </label>
              </div>
              {pwMsg && <div className={`notice ${pwErr ? 'is-error' : ''}`} role="status">{pwMsg}</div>}
              <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                <KeyRound size={14} /> {pwBusy ? 'Сохранение...' : 'Обновить пароль'}
              </button>
            </form>
          </div>

          <div className="panel">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Monitor size={16} /> Активные сессии <span className="count">{(data.sessions || []).length}</span>
            </h2>
            <p className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>
              Сессия автоматически продлевается на 14 дней при регулярной активности.
            </p>
            {(data.sessions || []).length ? (data.sessions || []).map(s => (
              <div className="list-row" key={s.id}>
                <Monitor size={15} />
                <span className="grow">
                  <b>
                    {s.ua || 'Браузер'}{' '}
                    {s.current && <span className="pill approved" style={{ fontSize: 10, marginLeft: 4 }}>Текущая</span>}
                  </b>
                  <small>Вход: {fmtDateTime(s.createdAt)} · до {fmtDate(s.expiresAt)}</small>
                </span>
              </div>
            )) : <div className="empty">Нет данных о сессиях.</div>}
            {sessMsg && <div className="notice" style={{ marginTop: 10 }} role="status">{sessMsg}</div>}
            {(data.sessions || []).length > 1 && (
              <button
                type="button"
                className="btn-mini danger"
                style={{ marginTop: 12 }}
                disabled={sessBusy}
                onClick={async () => {
                  if (!confirm('Завершить вход на всех остальных устройствах?')) return;
                  setSessBusy(true);
                  setSessMsg('');
                  try {
                    const res = await apiFetch('/api/auth', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'sessions:revoke-others' }),
                    });
                    const j = await res.json();
                    setSessMsg(j.message || j.error || 'Готово');
                    if (res.ok) await reload?.();
                  } catch {
                    setSessMsg('Ошибка сети');
                  } finally {
                    setSessBusy(false);
                  }
                }}
              >
                <LogOut size={13} /> Завершить остальные
              </button>
            )}
          </div>
          </div>
        </>
      )}
    </>
  );
}
