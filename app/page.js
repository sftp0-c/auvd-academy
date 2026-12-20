'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Shield, ShieldCheck, LayoutDashboard, BookOpen, ClipboardCheck, FileText,
  GraduationCap, BrainCircuit, Settings2, LockKeyhole, LogOut, Menu, X,
  ArrowRight, ChevronRight, Search, Send, UserRound, Users, Camera, Plus,
  Radio, Check, MessageSquareText, Activity, Clock3, ExternalLink,
  Scale, Bookmark, BookmarkCheck, Bell, Target, Sparkles, Dumbbell, Printer,
  ListChecks, CircleCheck, CircleX, RotateCcw, Trophy, FileSpreadsheet, Sparkles as Spark,
  BookMarked, CalendarDays, Medal,
} from 'lucide-react';
import KnowledgeBase from '@/components/KnowledgeBase';
import AtlasChat from '@/components/AtlasChat';
import GlobalSearch from '@/components/GlobalSearch';
import RequestsTab from '@/components/RequestsTab';
import LectureReports from '@/components/LectureReports';
import AdminCenter from '@/components/AdminCenter';
import CheatSheet from '@/components/CheatSheet';
import EventsTab from '@/components/EventsTab';
import RanksTab from '@/components/RanksTab';

const ROLE_LABELS = {
  guest: 'Гость', cadet: 'Курсант', instructor: 'Инструктор',
  leadership: 'Руководство', admin: 'Администратор', public: 'Все',
};
const TYPE_LABELS = {
  lecture: 'Лекция', exam: 'Экзамен', news: 'Новость', guide: 'Документ', junior: 'Рядовой состав',
};
const STATUS_LABELS = {
  pending: 'Ожидает', approved: 'Одобрена', rejected: 'Отклонена', completed: 'Завершена',
};

const NAV = [
  { id: 'home', label: 'Главная', icon: LayoutDashboard },
  { id: 'lectures', label: 'Лекции', icon: BookOpen },
  { id: 'exams', label: 'Экзамены', icon: ClipboardCheck },
  { id: 'kb', label: 'База знаний', icon: Scale },
  { id: 'cheat', label: 'Шпаргалка', icon: BookMarked },
  { id: 'materials', label: 'Материалы', icon: FileText },
  { id: 'requests', label: 'Заявки на курсы', icon: GraduationCap },
  { id: 'reports', label: 'Отчёты о лекциях', icon: FileSpreadsheet },
  { id: 'events', label: 'Календарь сборов', icon: CalendarDays },
  { id: 'ranks', label: 'Повышения и баллы', icon: Medal },
  { id: 'interviews', label: 'Обзвоны', icon: Radio, staff: true },
  { id: 'atlas', label: 'Атлас AI', icon: BrainCircuit },
  { id: 'profile', label: 'Мой профиль', icon: Target },
  { id: 'admin', label: 'Администрирование', icon: Settings2, staff: true },
];

const EXAM_IDS = ['exam-start', 'exam-law', 'exam-events'];
const POSTERS = { '5Zu-b-zHEIE': '/poster-0.jpg', nVpehkZuJvQ: '/poster-1.jpg', w3kzODethHE: '/poster-2.jpg' };
const CRITERIA = ['RP-термины', 'Законодательство', 'Служебные ситуации', 'Коммуникация', 'Дисциплина'];
const EMPTY_POST = { id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet' };

function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'www.youtube.com' && u.pathname === '/watch') {
      const v = u.searchParams.get('v');
      if (/^[\w-]{11}$/.test(v || '')) return v;
    }
  } catch {}
  return null;
}

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}

function initials(name) {
  return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'АУ';
}

export default function AcademyApp() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('home');
  const [ready, setReady] = useState(false);
  const scrollMemory = useRef({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [examId, setExamId] = useState(null);
  const [examMode, setExamMode] = useState('exam');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeErr, setNoticeErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [teaser, setTeaser] = useState(false);

  // requests
  const [course, setCourse] = useState('Вводный курс АУВД');
  const [note, setNote] = useState('');

  // interviews
  const [candidate, setCandidate] = useState('');
  const [scores, setScores] = useState([3, 3, 3, 3, 3]);
  const [notes, setNotes] = useState('');

  // admin
  const [post, setPost] = useState(EMPTY_POST);
  const [resultForm, setResultForm] = useState({ memberId: '', examTitle: 'Начало службы', score: '', maxScore: '30', leadershipOverride: false });

  // atlas
  const [atlasQ, setAtlasQ] = useState('');
  const [atlasA, setAtlasA] = useState('');
  const [atlasLoading, setAtlasLoading] = useState(false);

  // new: global search, knowledge base deep-link, atlas prefill
  const [gsOpen, setGsOpen] = useState(false);
  const [kbSlug, setKbSlug] = useState(null);
  const [atlasPrefill, setAtlasPrefill] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [reminders, setReminders] = useState([]);
  const [remForm, setRemForm] = useState({ title: '', at: '' });

  const flash = (msg, err = false) => {
    setNotice(msg);
    setNoticeErr(err);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/portal', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
      setData(j);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Ошибка загрузки', true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => { if (alive) load(); });
    return () => { alive = false; };
  }, [load]);

  /* ---------- Сохранение вкладки и позиции скролла ---------- */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // восстановление вкладки: hash -> localStorage -> home
    const hashTab = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    const savedTab = (() => { try { return localStorage.getItem('auvd-tab') || ''; } catch { return ''; } })();
    const candidate = hashTab || savedTab;
    if (candidate && NAV.some(n => n.id === candidate)) setTab(candidate);
    setReady(true);
  }, []);

  // восстановление скролла — только при первой отрисовке вкладки после загрузки/обновления
  const restoredScrolled = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !ready || !data || restoredScrolled.current) return;
    restoredScrolled.current = true;
    const savedY = (() => { try { return Number(sessionStorage.getItem('auvd-scroll:' + tab)) || 0; } catch { return 0; } })();
    if (savedY > 0) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => window.scrollTo({ top: savedY, behavior: 'instant' }));
      });
    }
  }, [ready, data, tab]);

  // при смене вкладки сохраняем её и запоминаем скролл
  useEffect(() => {
    if (typeof window === 'undefined' || !ready) return;
    try { localStorage.setItem('auvd-tab', tab); } catch {}
    try { window.history.replaceState(null, '', '#' + tab); } catch {}
  }, [tab, ready]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      try { sessionStorage.setItem('auvd-scroll:' + tab, String(window.scrollY)); } catch {}
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [tab]);

  // Ctrl+K / Cmd+K — глобальный поиск
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const bookmarks = data?.bookmarks || [];

  const toggleBookmark = async payload => {
    try {
      const res = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bookmark:toggle', ...payload }),
      });
      const j = await res.json();
      if (res.ok) await load();
    } catch {}
  };

  const openKb = (slug, clause) => {
    setTab('kb');
    setMenuOpen(false);
    if (slug) setKbSlug(slug);
    if (clause) setTimeout(() => { window.location.hash = clause; }, 40);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const askAtlas = question => {
    setTab('atlas');
    setMenuOpen(false);
    setAtlasPrefill(question);
  };

  const trackView = useCallback(id => {
    fetch('/api/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'content:view', id }),
    }).catch(() => {});
  }, []);

  // тизер открывается только по кнопке — автозапуск убран по просьбе

  const role = data?.member?.role || 'guest';
  const staff = role === 'instructor' || role === 'leadership' || role === 'admin';
  const admin = role === 'admin';

  const notifications = data?.notifications || [];
  const unreadCount = notifications.filter(n => !n.read).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.content || [];
    if (!q) return list;
    return list.filter(c => `${c.title} ${c.description} ${c.body}`.toLowerCase().includes(q));
  }, [data?.content, search]);

  const byType = t => filtered.filter(c => c.type === t);

  const postAction = async (action, payload = {}) => {
    setBusy(true);
    flash('');
    try {
      const res = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка запроса');
      flash(j.message || 'Изменения сохранены');
      await load();
      return true;
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Ошибка запроса', true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const adminAction = async (action, payload = {}, quiet = false) => {
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const j = await res.json();
      if (!res.ok) {
        if (!quiet) flash(j.error || 'Ошибка запроса', true);
        return { ok: false, error: j.error || 'Ошибка запроса' };
      }
      if (!quiet) flash(j.message || 'Сохранено');
      return { ok: true, message: j.message };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Ошибка запроса';
      if (!quiet) flash(msg, true);
      return { ok: false, error: msg };
    }
  };

  const go = id => {
    setTab(id);
    setMenuOpen(false);
    setSearch('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const logout = async () => {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
      if (!res.ok) throw new Error();
      window.location.reload();
    } catch {
      flash('Не удалось выйти. Повторите попытку.', true);
    }
  };

  const currentLabel = NAV.find(n => n.id === tab)?.label || 'Главная';

  if (!data) {
    return (
      <>
        <div className="app-bg" />
        <div className="loading-screen">
          <span className="spinner" />
          Подключение к академии...
        </div>
      </>
    );
  }

  const member = data.member;
  const content = data.content || [];

  return (
    <>
      <div className="app-bg" />

      <div className="shell">
        {/* SIDEBAR */}
        <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button className="brand" onClick={() => go('home')}>
              <span className="brand-mark"><Shield size={24} /></span>
              <span>
                <strong>{data?.settings?.brandTitle || 'Академия УВД'}</strong>
                <small>{data?.settings?.brandSub || 'ТАГАНСКИЙ ОКРУГ'}</small>
              </span>
            </button>
            <button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню">
              <X size={18} />
            </button>
          </div>

          <div className="nav-caption">УЧЕБНАЯ ПЛАТФОРМА</div>

          <nav className="nav">
            {NAV.filter(n => (!n.staff || staff) && (!n.admin || admin)).map(n => {
              const Icon = n.icon;
              return (
                <button
                  key={n.id}
                  className={`nav-item ${tab === n.id ? 'is-active' : ''}`}
                  onClick={() => go(n.id)}
                >
                  <Icon size={18} />
                  {n.label}
                  {tab === n.id && <span className="nav-dot" />}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-foot">
            <span className="pulse" />Академия работает
            <p>УВД · Таганский округ<br />RMRP / 2026</p>
          </div>
        </aside>

        {menuOpen && <button className="backdrop" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню" />}

        {/* CONTENT */}
        <div className="content">
          <header className="topbar">
            <div className="top-left">
              <button className="menu-btn" onClick={() => setMenuOpen(true)} aria-label="Меню">
                <Menu size={21} />
              </button>
              <span className="crumb">
                АКАДЕМИЯ <b>{currentLabel.toUpperCase()}</b>
              </span>
            </div>

            <div className="top-right">
              <span className="tag"><span className="pulse" />ТАГАНСКИЙ</span>
              <button className="ghost-btn gs-trigger" type="button" onClick={() => setGsOpen(true)} title="Поиск (Ctrl+K)">
                <Search size={15} /> <span className="gs-trigger-label">Поиск</span> <kbd className="gs-trigger-kbd">Ctrl K</kbd>
              </button>
              {member && (
                <button
                  className="ghost-btn notif-btn"
                  type="button"
                  onClick={() => setNotifOpen(v => !v)}
                  title="Уведомления"
                  aria-label="Уведомления"
                >
                  <Bell size={15} />
                  {unreadCount > 0 && <span className="notif-dot">{unreadCount}</span>}
                </button>
              )}
              <button className="ghost-btn" type="button" onClick={() => setTeaser(true)} title="Вступительный тизер">
                ▶ <span className="hide-mobile">Тизер</span>
              </button>
              {member ? (
                <>
                  <button className="user-chip" onClick={() => setProfileOpen(true)} title="Мой персонаж">
                    <span className="avatar">
                      {member.avatarData ? <img src={member.avatarData} alt="" /> : initials(member.characterName || member.name)}
                    </span>
                    <span>
                      <b>{member.characterName || member.name}</b>
                      <small>{member.staticId ? `${member.staticId} · ` : ''}{ROLE_LABELS[member.role]}</small>
                    </span>
                  </button>
                  <button className="ghost-btn hide-mobile" type="button" onClick={logout} title="Выйти из аккаунта" aria-label="Выйти">
                    <LogOut size={15} />
                  </button>
                </>
              ) : (
                <Link className="login-link" href="/login">
                  Войти <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </header>

          <main className="main">
            {notice && (
              <div className={`notice ${noticeErr ? 'is-error' : ''}`} role="status">
                {notice}
                <button onClick={() => flash('')} aria-label="Закрыть"><X size={15} /></button>
              </div>
            )}

            {tab === 'home' && (
              <Home data={data} byType={byType} go={go} />
            )}

            {tab === 'lectures' && (
              <>
                <SectionHead overline="ОБУЧЕНИЕ" title="Лекции и курсы" sub="Материалы Академии УВД, адаптированные для Таганского округа." />
                <SearchBox value={search} onChange={setSearch} />
                <Cards
                  items={byType('lecture')}
                  empty="Для вашей роли лекции не опубликованы."
                  bookmarks={bookmarks}
                  onBookmark={toggleBookmark}
                  onView={id => trackView(id)}
                />
              </>
            )}

            {tab === 'exams' && (
              <>
                <SectionHead overline="АТТЕСТАЦИЯ" title="Экзамены" sub="Встроенные тесты с мгновенной проверкой и записью баллов в журнал. Порог — 90% по каждому тесту отдельно." />
                <SearchBox value={search} onChange={setSearch} />
                <Cards
                  items={byType('exam')}
                  empty="Экзамены ещё не добавлены."
                  onExam={(id, mode = 'exam') => member ? (setExamMode(mode), setExamId(id)) : flash('Войдите в академию, чтобы начать тест', true)}
                  bookmarks={bookmarks}
                  onBookmark={toggleBookmark}
                />
                <div className="section-head compact" style={{ marginTop: 34 }}>
                  <h2>{staff ? 'Журнал результатов' : 'Мои результаты'}</h2>
                </div>
                <div className="panel">
                  {(data.results || []).length ? data.results.map(r => (
                    <div className="list-row" key={r.id}>
                      <ClipboardCheck size={19} />
                      <span className="grow">
                        <b>{r.examTitle}</b>
                        <small>
                          {fmtDate(r.createdAt)} · {staff ? (r.memberId === member?.id ? 'Мой результат' : 'Участник') : 'Мой результат'} ·{' '}
                          {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}
                        </small>
                      </span>
                      <strong className="score">{r.score}/{r.maxScore}</strong>
                    </div>
                  )) : <div className="empty">Результаты пока не записаны.</div>}
                </div>
              </>
            )}

            {tab === 'cheat' && (
              <CheatSheet />
            )}

            {tab === 'materials' && (
              <>
                <SectionHead overline="БИБЛИОТЕКА" title="Материалы и инструкции" sub="Уровень доступа проверяется на сервере — закрытые документы скрыты." />
                <SearchBox value={search} onChange={setSearch} />
                <Cards
                  items={filtered.filter(c => c.type === 'guide' || c.type === 'junior')}
                  empty="Материалы ещё не опубликованы."
                  bookmarks={bookmarks}
                  onBookmark={toggleBookmark}
                  onView={id => trackView(id)}
                />
              </>
            )}

            {tab === 'requests' && (
              <RequestsTab data={data} member={member} staff={staff} busy={busy} postAction={postAction} />
            )}

            {tab === 'reports' && (
              <LectureReports member={member} isStaff={staff} />
            )}

            {tab === 'events' && (
              <EventsTab member={member} staff={staff} />
            )}

            {tab === 'ranks' && (
              <RanksTab member={member} isStaff={staff} />
            )}

            {tab === 'interviews' && staff && (
              <InterviewsTab data={data} candidate={candidate} setCandidate={setCandidate} scores={scores} setScores={setScores} notes={notes} setNotes={setNotes} busy={busy} postAction={postAction} />
            )}

            {tab === 'kb' && (
              <KnowledgeBase
                bookmarks={bookmarks}
                onBookmark={toggleBookmark}
                initialSlug={kbSlug}
                onConsumeInitial={() => setKbSlug(null)}
              />
            )}

            {tab === 'atlas' && (
              <AtlasChat member={member} onOpenKb={openKb} prefill={atlasPrefill} onConsumePrefill={() => setAtlasPrefill('')} />
            )}

            {tab === 'profile' && (
              <ProfileTab data={data} go={go} />
            )}

            {tab === 'admin' && (
              <AdminCenter data={data} postAction={postAction} adminAction={adminAction} reload={load} admin={admin} />
            )}

            <footer className="footer">
              <span><Shield size={13} /> АУВД · ТАГАНСКИЙ ОКРУГ</span>
              <span>{data?.settings?.footerNote || 'Учебный проект RMRP · 2026'}</span>
            </footer>
          </main>
        </div>
      </div>

      {profileOpen && member && (
        <ProfileModal
          member={member}
          onClose={() => setProfileOpen(false)}
          onSave={async payload => postAction('member:profile', payload)}
        />
      )}

      {examId && (
        <ExamModal
          examId={examId}
          mode={examMode}
          onClose={() => { setExamId(null); setExamMode('exam'); }}
          onDone={load}
          onProfile={() => { setExamId(null); setProfileOpen(true); }}
          onTrain={() => setExamMode('train')}
        />
      )}

      {teaser && (
        <Teaser onClose={() => {
          try { localStorage.setItem('auvd-teaser-seen', '1'); } catch {}
          setTeaser(false);
        }} onGo={() => { setTeaser(false); go('lectures'); }} />
      )}

      <GlobalSearch
        open={gsOpen}
        onClose={() => setGsOpen(false)}
        onOpenKb={openKb}
        onOpenTerm={q => { setGsOpen(false); askAtlas(q); }}
        onOpenContent={(id, title) => { setGsOpen(false); setTab('materials'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
        onOpenExam={id => { setGsOpen(false); if (member) setExamId(id); else flash('Войдите в академию, чтобы начать тест', true); }}
      />

      {notifOpen && member && (
        <NotificationsPanel
          notifications={notifications}
          onClose={() => setNotifOpen(false)}
          onRead={() => postAction('notifications:read')}
        />
      )}
    </>
  );
}


/* ============ INTERVIEWS TAB ============ */
function InterviewsTab({ data, candidate, setCandidate, scores, setScores, notes, setNotes, busy, postAction }) {
  const criteria = (data.criteria && data.criteria.length ? data.criteria : [
    { id: 'c1', title: 'RP-термины', max: 5 },
    { id: 'c2', title: 'Законодательство', max: 5 },
    { id: 'c3', title: 'Служебные ситуации', max: 5 },
    { id: 'c4', title: 'Коммуникация', max: 5 },
    { id: 'c5', title: 'Дисциплина', max: 5 },
  ]);
  const maxTotal = criteria.reduce((s, c) => s + (Number(c.max) || 0), 0);
  const sc = criteria.map((_, i) => Number(scores[i] ?? 0));
  return (
    <>
      <SectionHead overline="КАДРОВЫЙ ОТБОР" title="Обзвоны" sub="Единые вопросы и проверяемый оценочный лист." />
      <div className="two-col">
        <div className="panel">
          <h2>Контрольные вопросы</h2>
          <ol className="questions">
            {(data.interviewQuestions || []).map((q, i) => <li key={q.id || i}>{q.text || q}</li>)}
          </ol>
          <p className="warning">Перед официальным обзвоном сверяйте вопросы с актуальными правилами сервера.</p>
        </div>
        <div className="panel">
          <h2>Оценочный лист</h2>
          <label className="field">
            ФИО / ник кандидата
            <input value={candidate} onChange={e => setCandidate(e.target.value)} placeholder="Имя Фамилия" />
          </label>
          {criteria.map((c, i) => (
            <div className="criterion" key={c.id || i}>
              <div>
                <b>{c.title}</b>
                <small>От 0 до {c.max}</small>
              </div>
              <input
                type="range" min="0" max={c.max} value={sc[i] ?? 0}
                onChange={e => { const next = [...sc]; next[i] = Number(e.target.value); setScores(next); }}
              />
              <strong>{sc[i] ?? 0}</strong>
            </div>
          ))}
          <div className="total">
            <span>ИТОГ</span>
            <strong>{sc.reduce((a, b) => a + b, 0)}/{maxTotal}</strong>
          </div>
          <label className="field">
            Примечания
            <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
          </label>
          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={async () => {
              if (await postAction('interview:add', { candidate, scores: sc, notes })) {
                setCandidate(''); setNotes('');
              }
            }}
          >
            Сохранить протокол <Check size={15} />
          </button>
        </div>
      </div>
      <div className="section-head compact" style={{ marginTop: 30 }}>
        <h2>Проведённые обзвоны</h2>
      </div>
      <div className="panel">
        {(data.interviews || []).length ? data.interviews.map(it => (
          <div className="list-row" key={it.id}>
            <Users size={18} />
            <span className="grow"><b>{it.candidate}</b><small>{fmtDate(it.createdAt)} · {it.notes || 'Без примечаний'}</small></span>
            <strong className="score">{it.total}/{maxTotal}</strong>
          </div>
        )) : <div className="empty">Протоколов пока нет.</div>}
      </div>
    </>
  );
}

/* ============ SUB-COMPONENTS ============ */

function SectionHead({ overline, title, sub }) {
  return (
    <div className="section-head">
      <div>
        <span className="overline">{overline}</span>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  );
}

function SearchBox({ value, onChange }) {
  return (
    <label className="searchbox" style={{ marginBottom: 20 }}>
      <Search size={17} />
      <input placeholder="Поиск по материалам..." value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
}

function Cards({ items, empty, onExam, bookmarks = [], onBookmark, onView }) {
  if (!items.length) return <div className="panel empty">{empty}</div>;
  return (
    <div className="cards">
      {items.map((c, i) => (
        <Card key={c.id} item={c} onExam={onExam} index={i} bookmarks={bookmarks} onBookmark={onBookmark} onView={onView} />
      ))}
    </div>
  );
}

function Card({ item, onExam, index, bookmarks = [], onBookmark, onView }) {
  const vid = youtubeId(item.url);
  const saved = bookmarks.some(b => b.kind === 'content' && b.ref === item.id);
  const [opened, setOpened] = useState(false);
  return (
    <article className="card" style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}>
      <div className="card-top">
        <span className={`eyebrow ${item.type}`}>{TYPE_LABELS[item.type] || item.type}</span>
        <span className="card-top-right">
          {onBookmark && (
            <button
              className={`card-bookmark ${saved ? 'is-saved' : ''}`}
              title={saved ? 'Убрать из закладок' : 'В закладки'}
              onClick={() => onBookmark({ kind: 'content', ref: item.id, title: item.title })}
            >
              {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            </button>
          )}
          <span className="access"><LockKeyhole size={12} /> {ROLE_LABELS[item.access] || item.access}</span>
        </span>
      </div>
      <h3>{item.title}</h3>
      <p>{item.description}</p>

      {(item.body || vid) && (
        <details onToggle={e => {
          if (e.currentTarget.open && !opened) { setOpened(true); onView?.(item.id); }
        }}>
          <summary>
            {vid ? 'Смотреть лекцию и читать' : 'Читать материал'} <ChevronRight size={14} />
          </summary>
          {vid && <LectureVideo videoId={vid} title={item.title} cover={item.cover} />}
          {item.body && <div className="card-body">{item.body}</div>}
        </details>
      )}

      {item.type === 'exam' && EXAM_IDS.includes(item.id) && (
        <div className="exam-card-actions">
          <button className="exam-start-btn" onClick={() => onExam?.(item.id, 'exam')}>
            Пройти адаптированный тест <ClipboardCheck size={15} />
          </button>
          <button className="train-btn" onClick={() => onExam?.(item.id, 'train')} title="Тренировка: 10 случайных вопросов без влияния на попытки">
            <Dumbbell size={14} /> Тренировка
          </button>
        </div>
      )}

      {item.type !== 'exam' && (
        item.url ? (
          <a className="card-link" href={item.url} target="_blank" rel="noreferrer">
            {vid ? 'Смотреть на YouTube' : 'Открыть источник'} <ExternalLink size={13} />
          </a>
        ) : <small className="muted">Материал на сайте</small>
      )}
    </article>
  );
}

function LectureVideo({ videoId, title, cover }) {
  const [play, setPlay] = useState(false);
  const src = cover || POSTERS[videoId] || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return (
    <div className="lecture-video">
      {play ? (
        <iframe
          title={title}
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <button className="lecture-preview" onClick={() => setPlay(true)} title="Смотреть лекцию на сайте">
          <img src={src} alt={`Обложка: ${title}`} onError={e => { if (!e.currentTarget.src.includes('/academy-home.jpg')) e.currentTarget.src = '/academy-home.jpg'; }} />
          <span className="play-badge"><span>▶</span></span>
          <span className="play-label">Смотреть лекцию</span>
        </button>
      )}
    </div>
  );
}

function Home({ data, byType, go }) {
  const member = data.member;
  const lectures = byType('lecture');
  const exams = byType('exam');
  const news = byType('news');
  const s = data.settings || {};
  const heroTitle = String(s.heroTitle || 'Твоя служба.\nТвоя подготовка.');
  const [line1, line2] = heroTitle.split('\n');

  return (
    <>
      {data.announcement && (
        <div className="announcement-banner">
          <Sparkles size={16} /> {data.announcement}
        </div>
      )}
      <section className="hero">
        <div className="hero-inner">
          <span className="pill-label"><ShieldCheck size={13} /> {s.heroLabel || 'УЧЕБНЫЙ ПОРТАЛ ТАГАНСКОГО ОКРУГА'}</span>
          <h1>{line1}{line2 ? <><br /><em>{line2}</em></> : null}</h1>
          <p>{s.heroNote || 'Единая академия: лекции, аттестации, заявки и учебные материалы для сотрудников МВД.'}</p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => go('lectures')}>
              Начать обучение <ArrowRight size={16} />
            </button>
            <button className="btn btn-ghost" onClick={() => go('requests')}>
              Записаться на курс
            </button>
          </div>
        </div>
        <div className="hero-emblem">
          <Shield size={150} strokeWidth={0.55} />
          <strong>АУВД</strong>
        </div>
        <span className="hero-serial">{s.heroSerial || 'ЦАО / ТАГАНСКИЙ / 2026'}</span>
      </section>

      <div className="stats">
        <div className="stat">
          <BookOpen size={19} className="stat-icon" />
          <small>ЛЕКЦИИ</small>
          <strong>{lectures.length}</strong>
          <span>учебных материала</span>
        </div>
        <div className="stat">
          <ClipboardCheck size={19} className="stat-icon" />
          <small>ЭКЗАМЕНЫ</small>
          <strong>{exams.length}</strong>
          <span>доступных тестов</span>
        </div>
        <div className="stat">
          <Activity size={19} className="stat-icon" />
          <small>МОЙ ДОСТУП</small>
          <strong className="word">{ROLE_LABELS[member?.role || 'guest']}</strong>
          <span>{member?.department || 'Гостевой режим'}</span>
        </div>
        <div className="stat">
          <BrainCircuit size={19} className="stat-icon" />
          <small>АТЛАС</small>
          <strong className="word">Атлас AI</strong>
          <span>ИИ-помощник</span>
        </div>
      </div>

      <div className="section-head compact">
        <div>
          <span className="overline">АКАДЕМИЯ</span>
          <h2>Основные разделы</h2>
        </div>
      </div>

      <div className="stats" style={{ marginBottom: 42 }}>
        {[
          { icon: BookOpen, title: 'Лекции', sub: 'Подготовка курсантов', tab: 'lectures' },
          { icon: ClipboardCheck, title: 'Экзамены', sub: 'Аттестация и оценки', tab: 'exams' },
          { icon: FileText, title: 'Документы', sub: 'Регламенты и справочники', tab: 'materials' },
          { icon: BrainCircuit, title: 'Атлас AI', sub: 'Помощник по RMRP', tab: 'atlas' },
        ].map(f => {
          const Icon = f.icon;
          return (
            <button className="stat" key={f.tab} onClick={() => go(f.tab)} style={{ textAlign: 'left' }}>
              <span className="stat-icon"><Icon size={20} /></span>
              <strong className="word" style={{ marginTop: 22 }}>{f.title}</strong>
              <span>{f.sub}</span>
            </button>
          );
        })}
      </div>

      <div className="section-head compact">
        <div>
          <span className="overline">СВОДКА</span>
          <h2>Новости академии</h2>
        </div>
      </div>
      <div className="cards">
        {news.map((n, i) => <Card key={n.id} item={n} index={i} />)}
        {!news.length && <div className="panel empty">Новостей пока нет.</div>}
      </div>
    </>
  );
}

function ProfileModal({ member, onClose, onSave }) {
  const [characterName, setCharacterName] = useState(member.characterName || '');
  const [staticId, setStaticId] = useState(member.staticId || '');
  const [avatarData, setAvatarData] = useState(member.avatarData || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleFile = async file => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Нужно изображение JPEG, PNG или WebP'); return; }
    if (file.size > 8e6) { setError('Максимальный размер исходного фото — 8 МБ'); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const side = Math.min(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
      bitmap.close();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      if (dataUrl.length > 300000) throw new Error('Фото получилось слишком большим');
      setAvatarData(dataUrl);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить фото');
    }
  };

  const save = async () => {
    setSaving(true);
    const ok = await onSave({ characterName, staticId, avatarData });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="Профиль персонажа">
        <button className="modal-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button>
        <h2>Профиль персонажа</h2>
        <p>Имя и статик нужны, чтобы инструктор узнал вас в академии.</p>

        <div className="passport">
          <div className="passport-top">
            <span>УДОСТОВЕРЕНИЕ</span>
            <span>АКАДЕМИЯ УВД</span>
          </div>
          <div className="passport-main">
            <label className="passport-photo" title="Загрузить фото персонажа">
              {avatarData ? <img src={avatarData} alt="Фото персонажа" /> : <span>{initials(characterName) || <UserRound size={32} />}</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => handleFile(e.target.files?.[0])} />
              <i><Camera size={13} /></i>
            </label>
            <div className="passport-info">
              <strong>{characterName || 'Имя персонажа'}</strong>
              <span>Статик <b>{staticId || '000-000'}</b></span>
              <em>{ROLE_LABELS[member.role]}</em>
            </div>
          </div>
          <div className="passport-hint">Нажмите на фото, чтобы загрузить снимок</div>
        </div>

        <label className="field">
          Имя персонажа
          <input value={characterName} onChange={e => setCharacterName(e.target.value)} placeholder="Дмитрий Маслов" />
          <small>Как в игре: имя и фамилия персонажа.</small>
        </label>
        <label className="field">
          Статик
          <input value={staticId} onChange={e => setStaticId(e.target.value)} placeholder="478-975" />
          <small>Номер персонажа из игры, например 478-975.</small>
        </label>

        {error && <p className="profile-error" role="alert">{error}</p>}

        <div className="profile-actions">
          <button className="profile-save" disabled={saving} onClick={save}>
            <Check size={15} /> {saving ? 'Сохранение...' : 'Сохранить профиль'}
          </button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}

function ExamModal({ examId, mode = 'exam', onClose, onDone, onProfile, onTrain }) {
  const [exam, setExam] = useState(null);
  const [trainKey, setTrainKey] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const isTrain = mode === 'train';

  const loadExam = useCallback(() => {
    let alive = true;
    setExam(null);
    setResult(null);
    setAnswers({});
    setError('');
    const url = isTrain
      ? `/api/exams?id=${encodeURIComponent(examId)}&mode=train&count=10`
      : `/api/exams?id=${encodeURIComponent(examId)}`;
    fetch(url)
      .then(async res => {
        const j = await res.json();
        if (!alive) return;
        if (!res.ok) { setError(j.error || 'Не удалось загрузить тест'); return; }
        setExam(j);
        if (j.answerKey) setTrainKey(j.answerKey);
      })
      .catch(() => { if (alive) setError('Проблема с подключением к экзаменам'); });
    return () => { alive = false; };
  }, [examId, isTrain]);

  useEffect(() => loadExam(), [loadExam]);

  const answered = Object.keys(answers).length;

  const finish = async () => {
    if (!exam || answered !== exam.questions.length) return;
    setSending(true);
    setError('');
    try {
      const payload = isTrain
        ? { examId, mode: 'train', answers, answerKey: trainKey }
        : { examId, answers };
      const res = await fetch('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Не удалось сдать тест');
      setResult(j);
      if (!isTrain) onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка отправки');
    } finally {
      setSending(false);
    }
  };

  const close = () => { onClose(); };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={isTrain ? 'Тренировка' : 'Экзамен академии'}>
        <div className="modal-head">
          <div>
            <span className="overline">{isTrain ? 'ТРЕНИРОВКА / БЕЗ ПОПЫТОК' : 'АТТЕСТАЦИЯ / ТАГАНСКИЙ'}</span>
            <h2>{exam?.spec.title || 'Загрузка экзамена'}</h2>
            {exam && !isTrain && <p>Зачёт: {exam.spec.minScore} из {exam.questions.length} · Осталось попыток: {exam.attemptsLeft ?? Math.max(0, 3 - exam.attempts)}/3</p>}
            {exam && isTrain && <p>10 случайных вопросов · результат не влияет на попытки</p>}
          </div>
          <button className="modal-close" style={{ position: 'static' }} onClick={close} aria-label="Закрыть"><X size={20} /></button>
        </div>

        {error && (
          <div className="exam-warning" role="alert">
            {error}
            {error.toLowerCase().includes('профиль') && (
              <button onClick={onProfile}>Открыть профиль</button>
            )}
          </div>
        )}

        {!exam && !error && <p className="exam-loading">Подготовка вопросов...</p>}

        {exam && !result && !isTrain && exam.blocked && (
          <>
            <div className="exam-warning">
              {exam.attempts >= 3
                ? 'Лимит трёх попыток исчерпан. За дополнительным допуском обратитесь к руководству.'
                : `Следующая попытка не раньше ${new Date(exam.nextAt).toLocaleString('ru-RU')}.`}
            </div>
            {exam.attempts >= 3 && onTrain && (
              <button className="btn-mini" style={{ marginTop: 12 }} onClick={onTrain}>
                <Dumbbell size={14} /> Пройти тренировку вместо экзамена
              </button>
            )}
          </>
        )}

        {exam && !result && (isTrain || !exam.blocked) && (
          <>
            <div className="exam-progress">
              <span>Ответы: {answered} из {exam.questions.length}</span>
              <div><i style={{ width: `${(answered / exam.questions.length) * 100}%` }} /></div>
            </div>

            <div className="exam-questions">
              {exam.questions.map((q, idx) => (
                <fieldset className="exam-question" key={q.id}>
                  <legend>
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    {q.text}
                  </legend>
                  {q.options.map((opt, oi) => (
                    <label key={oi} className={answers[q.id] === oi ? 'selected' : ''}>
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === oi}
                        onChange={() => setAnswers(prev => ({ ...prev, [q.id]: oi }))}
                      />
                      {opt}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>

            <div className="exam-actions">
              <span>{answered !== exam.questions.length ? 'Ответьте на все вопросы' : 'Готово к проверке'}</span>
              <button disabled={sending || answered !== exam.questions.length} onClick={finish}>
                {sending ? 'Проверка...' : isTrain ? 'Проверить ответы' : 'Завершить тест'} <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}

        {result && isTrain && (
          <div className="exam-finish">
            <span className={result.score === result.total ? 'passed' : 'failed'}>
              {result.score === result.total ? <Check size={32} /> : <Target size={32} />}
            </span>
            <h3>Тренировка завершена</h3>
            <strong>{result.score} / {result.total}</strong>
            <p>Правильных ответов: {result.score} из {result.total}. Попытки экзамена не расходовались.</p>
            {result.mistakes?.length > 0 && (
              <>
                <p style={{ marginTop: 14, fontWeight: 650 }}>Разбор ошибок ({result.mistakes.length})</p>
                <ul>
                  {result.mistakes.map(m => <li key={m.questionId}>{m.explanation || 'Повторите соответствующую тему лекции.'}</li>)}
                </ul>
              </>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button onClick={() => loadExam()} style={{ marginTop: 0 }}><RotateCcw size={14} /> Ещё тренировка</button>
              <button onClick={close} style={{ marginTop: 0 }}>Закрыть</button>
            </div>
          </div>
        )}

        {result && !isTrain && (
          <div className="exam-finish">
            <span className={result.passed ? 'passed' : 'failed'}>
              {result.passed ? <Check size={32} /> : <X size={32} />}
            </span>
            <h3>{result.passed ? 'Экзамен сдан!' : 'Незачёт'}</h3>
            <strong>{result.score} / {result.maxScore}</strong>
            <p>
              Проходной балл: {result.minScore}. Попытка {result.attempts} из 3.
              {!result.passed && result.attemptsLeft > 0 ? ` Осталось попыток: ${result.attemptsLeft}.` : ''}
              {!result.passed && result.attemptsLeft === 0 ? ' Лимит попыток исчерпан.' : ''}
            </p>

            {result.mistakes?.length > 0 && (
              <>
                <p style={{ marginTop: 14, fontWeight: 650 }}>Разбор ошибок ({result.mistakes.length})</p>
                <ul>
                  {result.mistakes.map(m => <li key={m.questionId}>{m.explanation || 'Повторите соответствующую тему лекции.'}</li>)}
                </ul>
              </>
            )}

            <button onClick={close}>Вернуться в академию</button>
          </div>
        )}
      </section>
    </div>
  );
}

function MemberEditor({ member, onSave }) {
  const [role, setRole] = useState(member.role);
  const [rank, setRank] = useState(member.rank || '');
  const [department, setDepartment] = useState(member.department || '');

  return (
    <div className="member-editor">
      <span className="avatar">{initials(member.name)}</span>
      <span className="who">
        <b>{member.name}</b>
        <small>{member.email}</small>
      </span>
      <div className="member-inputs">
        <select value={role} onChange={e => setRole(e.target.value)}>
          <option value="cadet">Курсант</option>
          <option value="instructor">Инструктор</option>
          <option value="leadership">Руководство</option>
          <option value="admin">Администратор</option>
        </select>
        <input aria-label="Звание" value={rank} onChange={e => setRank(e.target.value)} />
        <input aria-label="Отдел" value={department} onChange={e => setDepartment(e.target.value)} />
        <button className="btn-mini" onClick={() => onSave(role, rank, department)}>Сохранить</button>
      </div>
    </div>
  );
}

function Teaser({ onClose, onGo }) {
  return (
    <div className="tz" role="dialog" aria-modal="true" aria-label="Тизер Академии УВД" data-shown="">
      <div className="tz-aura" />
      <button className="tz-skip" onClick={onClose}>Пропустить</button>
      <div className="tz-inner">
        <div className="tz-kicker">Таганский федеральный округ · RMRP</div>
        <div className="tz-logo">
          <svg width="88" height="84" viewBox="0 0 48 46" aria-hidden="true">
            <path fill="currentColor" d="M3 39 18 6h10L13 39zm18-14 8-17 15 31H34l-3-7H18z" />
          </svg>
          <span>А</span><span>У</span><span>В</span><span>Д</span>
        </div>
        <div className="tz-sub">Академия УВД</div>
        <div className="tz-words">
          <span>Учись.</span>
          <span>Сдавай.</span>
          <span><em>Служи.</em></span>
        </div>
        <div className="tz-caps">
          <span>01 · Обучение</span>
          <span>02 · Тесты</span>
          <span>03 · Кабинет</span>
          <span>04 · Атлас</span>
        </div>
        <div style={{ marginTop: 26 }}>
          <button className="btn btn-primary" onClick={onGo}>Начать обучение <ArrowRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}

/* ============ PROFILE / PROGRESS ============ */

function ProfileTab({ data, go, onReminder, reminders }) {
  const member = data.member;
  const results = data.results || [];
  const views = data.views || [];
  const bookmarks = data.bookmarks || [];
  const content = data.content || [];
  const examState = data.examState || {};

  const exams = content.filter(c => c.type === 'exam');
  const passed = exams.filter(e => examState[e.id]?.passed).length;
  const pct = exams.length ? Math.round((passed / exams.length) * 100) : 0;

  const testsTaken = results.length;
  const bestByExam = useMemo(() => {
    const m = {};
    for (const r of results) {
      const p = Math.round((r.score / r.maxScore) * 100);
      if (!m[r.examTitle] || p > m[r.examTitle]) m[r.examTitle] = p;
    }
    return m;
  }, [results]);

  // read progress: which lectures/materials were opened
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
              <strong>{testsTaken}</strong>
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
                        {st?.passed ? 'Сдан' : st?.attempts ? `Попыток: ${st.attempts}/3` : 'Не начат'}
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
                    <small>{fmtDate(r.createdAt)} · {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}</small>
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
        </>
      )}
    </>
  );
}

function NotificationsPanel({ notifications, onClose, onRead }) {
  return (
    <>
      <button className="backdrop" style={{ zIndex: 55 }} onClick={onClose} aria-label="Закрыть" />
      <aside className="notif-panel" role="dialog" aria-label="Уведомления">
        <div className="notif-head">
          <b>Уведомления</b>
          <button className="ghost-btn" onClick={onClose} aria-label="Закрыть"><X size={14} /></button>
        </div>
        <div className="notif-body">
          {notifications.length ? notifications.map(n => (
            <div className={`notif-item ${n.read ? '' : 'is-unread'}`} key={n.id}>
              <span className="notif-bullet" />
              <div>
                <b>{n.title}</b>
                {n.text && <p>{n.text}</p>}
                <small>{new Date(n.createdAt).toLocaleString('ru-RU')}</small>
              </div>
            </div>
          )) : <div className="empty">Пока нет уведомлений.</div>}
        </div>
        {notifications.some(n => !n.read) && (
          <button className="btn-mini" style={{ margin: '0 16px 14px' }} onClick={onRead}>Отметить прочитанными</button>
        )}
      </aside>
    </>
  );
}
