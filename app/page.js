'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, Bell, BookMarked, BookOpen, BrainCircuit, CalendarDays,
  ClipboardCheck, FileSpreadsheet, FileText, GraduationCap, LayoutDashboard,
  LogOut, Medal, Menu, Radio, Scale, Search, Settings2, Shield, Target,
  UserCheck, X,
} from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import KnowledgeBase from '@/components/KnowledgeBase';
import AtlasChat from '@/components/AtlasChat';
import GlobalSearch from '@/components/GlobalSearch';
import RequestsTab from '@/components/RequestsTab';
import LectureReports from '@/components/LectureReports';
import AdminCenter from '@/components/AdminCenter';
import CheatSheet from '@/components/CheatSheet';
import EventsTab from '@/components/EventsTab';
import RanksTab from '@/components/RanksTab';
import HomeTab from '@/components/HomeTab';
import Cards from '@/components/ContentCards';
import ExamModal from '@/components/ExamModal';
import InterviewsTab from '@/components/InterviewsTab';
import ProfileTab from '@/components/ProfileTab';
import ProfileModal from '@/components/ProfileModal';
import NotificationsPanel from '@/components/NotificationsPanel';
import Teaser from '@/components/Teaser';
import DossierTab from '@/components/DossierTab';
import { ROLE_LABELS, SearchBox, SectionHead, fmtDate, fmtDuration, initials } from '@/components/ui';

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
  { id: 'dossier', label: 'Досье состава', icon: UserCheck, staff: true },
  { id: 'interviews', label: 'Обзвоны', icon: Radio, staff: true },
  { id: 'atlas', label: 'Атлас AI', icon: BrainCircuit },
  { id: 'profile', label: 'Мой профиль', icon: Target },
  { id: 'admin', label: 'Администрирование', icon: Settings2, staff: true },
];

export default function AcademyApp() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('home');
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [examId, setExamId] = useState(null);
  const [examMode, setExamMode] = useState('exam');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeErr, setNoticeErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [teaser, setTeaser] = useState(false);

  const [candidate, setCandidate] = useState('');
  const [scores, setScores] = useState([3, 3, 3, 3, 3]);
  const [notes, setNotes] = useState('');

  const [gsOpen, setGsOpen] = useState(false);
  const [kbSlug, setKbSlug] = useState(null);
  const [atlasPrefill, setAtlasPrefill] = useState('');
  const [dossierMemberId, setDossierMemberId] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const flash = (msg, err = false) => {
    setNotice(msg);
    setNoticeErr(err);
  };

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/portal', { cache: 'no-store' });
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hashTab = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    const savedTab = (() => { try { return localStorage.getItem('auvd-tab') || ''; } catch { return ''; } })();
    const next = hashTab || savedTab;
    if (next && NAV.some(n => n.id === next)) setTab(next);
    setReady(true);
  }, []);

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
      const res = await apiFetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bookmark:toggle', ...payload }),
      });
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

  const openDossier = memberId => {
    setDossierMemberId(memberId);
    setTab('dossier');
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trackView = useCallback(id => {
    apiFetch('/api/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'content:view', id }),
    }).catch(() => {});
  }, []);

  const role = data?.member?.role || 'guest';
  const staff = role === 'instructor' || role === 'leadership' || role === 'admin';
  const admin = role === 'admin';

  const notifications = data?.notifications || [];
  const unreadCount = notifications.filter(n => !n.read).length;

  const membersById = useMemo(() => {
    const m = new Map();
    for (const u of data?.members || []) m.set(u.id, u);
    return m;
  }, [data?.members]);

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
      const res = await apiFetch('/api/portal', {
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
      const res = await apiFetch('/api/admin', {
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
      const res = await apiFetch('/api/auth', {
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

  return (
    <>
      <div className="app-bg" />

      <div className="shell">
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

            {tab === 'home' && <HomeTab data={data} byType={byType} go={go} />}

            {tab === 'lectures' && (
              <>
                <SectionHead overline="ОБУЧЕНИЕ" title="Лекции и курсы" sub="Материалы Академии УВД, адаптированные для Таганского округа." />
                <SearchBox value={search} onChange={setSearch} />
                <Cards
                  items={byType('lecture')}
                  empty="Для вашей роли лекции не опубликованы."
                  bookmarks={bookmarks}
                  onBookmark={toggleBookmark}
                  onView={trackView}
                />
              </>
            )}

            {tab === 'exams' && (
              <>
                <SectionHead overline="АТТЕСТАЦИЯ" title="Экзамены" sub="Встроенные тесты с автосохранением, проверкой и записью в журнал. Порог — 90% по каждому тесту." />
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
                  {(data.results || []).length ? [...data.results].reverse().map(r => {
                    const who = r.memberId === member?.id
                      ? 'Мой результат'
                      : (membersById.get(r.memberId)?.characterName || membersById.get(r.memberId)?.name || 'Участник');
                    return (
                      <div className="list-row" key={r.id}>
                        <ClipboardCheck size={19} />
                        <span className="grow">
                          <b>{r.examTitle}</b>
                          <small>
                            {fmtDate(r.createdAt)} · {who} ·{' '}
                            {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}
                            {r.durationSec ? ` · ${fmtDuration(r.durationSec)}` : ''}
                            {r.timedOut ? ' · тайм-аут' : ''}
                          </small>
                        </span>
                        {staff && r.memberId && (
                          <button className="btn-mini" onClick={() => openDossier(r.memberId)}>Досье</button>
                        )}
                        <strong className="score">{r.score}/{r.maxScore}</strong>
                      </div>
                    );
                  }) : <div className="empty">Результаты пока не записаны.</div>}
                </div>
              </>
            )}

            {tab === 'cheat' && <CheatSheet />}

            {tab === 'materials' && (
              <>
                <SectionHead overline="БИБЛИОТЕКА" title="Материалы и инструкции" sub="Уровень доступа проверяется на сервере — закрытые документы скрыты." />
                <SearchBox value={search} onChange={setSearch} />
                <Cards
                  items={filtered.filter(c => c.type === 'guide' || c.type === 'junior')}
                  empty="Материалы ещё не опубликованы."
                  bookmarks={bookmarks}
                  onBookmark={toggleBookmark}
                  onView={trackView}
                />
              </>
            )}

            {tab === 'requests' && (
              <RequestsTab data={data} member={member} staff={staff} busy={busy} postAction={postAction} />
            )}

            {tab === 'reports' && <LectureReports member={member} isStaff={staff} />}

            {tab === 'events' && <EventsTab member={member} staff={staff} />}

            {tab === 'ranks' && <RanksTab member={member} isStaff={staff} />}

            {tab === 'dossier' && staff && (
              <DossierTab
                staff={staff}
                initialMemberId={dossierMemberId}
                onConsumeInitial={() => setDossierMemberId(null)}
              />
            )}

            {tab === 'interviews' && staff && (
              <InterviewsTab
                data={data}
                candidate={candidate} setCandidate={setCandidate}
                scores={scores} setScores={setScores}
                notes={notes} setNotes={setNotes}
                busy={busy} postAction={postAction}
              />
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
              <AtlasChat
                member={member}
                onOpenKb={openKb}
                onOpenCheat={() => go('cheat')}
                prefill={atlasPrefill}
                onConsumePrefill={() => setAtlasPrefill('')}
              />
            )}

            {tab === 'profile' && <ProfileTab data={data} go={go} />}

            {tab === 'admin' && (
              <AdminCenter
                data={data}
                postAction={postAction}
                adminAction={adminAction}
                reload={load}
                admin={admin}
                onOpenDossier={openDossier}
              />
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
        <Teaser
          onClose={() => {
            try { localStorage.setItem('auvd-teaser-seen', '1'); } catch {}
            setTeaser(false);
          }}
          onGo={() => { setTeaser(false); go('lectures'); }}
        />
      )}

      <GlobalSearch
        open={gsOpen}
        onClose={() => setGsOpen(false)}
        onOpenKb={openKb}
        onOpenTerm={q => { setGsOpen(false); askAtlas(q); }}
        onOpenContent={() => { setGsOpen(false); setTab('materials'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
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
