'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, Bell, BookMarked, BookOpen, BrainCircuit, CalendarDays,
  ClipboardCheck, FileSpreadsheet, FileText, GraduationCap, LayoutDashboard,
  LogOut, Map as MapIcon, Medal, Menu, Moon, Radio, Scale, Search, Settings2, Shield, Sparkles, Sun, Target,
  UserCheck, Vote, WifiOff, X, BookOpenCheck,
} from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';
import { buildDeepPath } from '@/lib/deepLinks';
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
import FloatingTimer from '@/components/FloatingTimer';
import Tour from '@/components/Tour';
import MapTab from '@/components/MapTab';
import PollsTab from '@/components/PollsTab';
import InstructorsTab from '@/components/InstructorsTab';
import CadetsTab from '@/components/CadetsTab';
import PushToggle, { ensureServiceWorker } from '@/components/PushToggle';
import SeasonalFx from '@/components/SeasonalFx';
import { ROLE_LABELS, SearchBox, SectionHead, fmtDate, fmtDuration, initials } from '@/components/ui';

const NAV = [
  { id: 'home', label: 'Главная', icon: LayoutDashboard },
  { id: 'lectures', label: 'Лекции', icon: BookOpen },
  { id: 'exams', label: 'Экзамены', icon: ClipboardCheck },
  { id: 'kb', label: 'База знаний', icon: Scale },
  { id: 'cheat', label: 'Шпаргалка', icon: BookMarked },
  { id: 'map', label: 'Карта', icon: MapIcon },
  { id: 'materials', label: 'Материалы', icon: FileText },
  { id: 'requests', label: 'Заявка на курс', icon: GraduationCap },
  { id: 'reports', label: 'Отчёты и лекции', icon: FileSpreadsheet },
  { id: 'events', label: 'Календарь сборов', icon: CalendarDays },
  { id: 'polls', label: 'Опросы', icon: Vote },
  { id: 'ranks', label: 'Повышения и баллы', icon: Medal },
  { id: 'dossier', label: 'Досье состава', icon: UserCheck, staff: true },
  { id: 'cadets', label: 'Курсантам', icon: GraduationCap },
  { id: 'instructors', label: 'Инструктаж АУВД', icon: BookOpenCheck, staff: true },
  { id: 'interviews', label: 'Обзвоны', icon: Radio, staff: true },
  { id: 'atlas', label: 'Атлас AI', icon: BrainCircuit },
  { id: 'profile', label: 'Мой профиль', icon: Target },
  { id: 'admin', label: 'Администрирование', icon: Settings2, staff: true },
];

const NAV_GROUPS = [
  { id: 'home', label: 'Главная', icon: LayoutDashboard, tab: 'home' },
  {
    id: 'learning', label: 'Обучение', icon: GraduationCap, defaultTab: 'cadets',
    items: [
      { id: 'cadets', label: 'Курсантам' },
      { id: 'lectures', label: 'Лекции' },
      { id: 'exams', label: 'Экзамены' },
      { id: 'materials', label: 'Материалы' },
      { id: 'ranks', label: 'Повышения и баллы' },
    ],
  },
  {
    id: 'reference', label: 'Справочник', icon: Scale, defaultTab: 'kb',
    items: [
      { id: 'kb', label: 'База знаний' },
      { id: 'cheat', label: 'Шпаргалка' },
      { id: 'map', label: 'Карта' },
    ],
  },
  {
    id: 'service', label: 'Служба', icon: FileSpreadsheet, defaultTab: 'requests',
    items: [
      { id: 'requests', label: 'Заявка на курс' },
      { id: 'reports', label: 'Отчёты и лекции' },
      { id: 'events', label: 'Календарь сборов' },
      { id: 'polls', label: 'Опросы' },
      { id: 'dossier', label: 'Досье состава', staff: true },
    ],
  },
  {
    id: 'staffhub', label: 'Инструкторам', icon: BookOpenCheck, staff: true, defaultTab: 'instructors',
    items: [
      { id: 'instructors', label: 'Инструктаж АУВД' },
      { id: 'interviews', label: 'Обзвоны' },
    ],
  },
  { id: 'atlas', label: 'Атлас AI', icon: BrainCircuit, tab: 'atlas' },
  { id: 'profile', label: 'Мой профиль', icon: Target, tab: 'profile' },
  { id: 'admin', label: 'Администрирование', icon: Settings2, staff: true, tab: 'admin' },
];

function navGroupForTab(tabId) {
  for (const g of NAV_GROUPS) {
    if (g.tab === tabId) return g.id;
    if (g.items?.some(i => i.id === tabId)) return g.id;
  }
  return 'home';
}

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
  const [kbClause, setKbClause] = useState('');
  const [cheatEntryId, setCheatEntryId] = useState(null);
  const [cheatDoc, setCheatDoc] = useState(null);
  const [eventId, setEventId] = useState(null);
  const [requestId, setRequestId] = useState(null);
  const [ticketsUnread, setTicketsUnread] = useState(0);
  const [lecturePending, setLecturePending] = useState(0);
  const [theme, setTheme] = useState('light');
  const [highlightContentId, setHighlightContentId] = useState('');
  const [atlasPrefill, setAtlasPrefill] = useState('');
  const [atlasTool, setAtlasTool] = useState('');
  const [atlasActiveTool, setAtlasActiveTool] = useState('chat');
  const [dossierMemberId, setDossierMemberId] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [liveAt, setLiveAt] = useState(Date.now());
  const [offline, setOffline] = useState(false);
  const [pollId, setPollId] = useState(null);
  const [adminTab, setAdminTab] = useState('');
  const [tabPulse, setTabPulse] = useState(0);

  // обработка события «открыть админку на вкладке» (например из RanksTab «Редактировать правила»)
  useEffect(() => {
    const onOpenAdmin = e => {
      setAdminTab(e?.detail || '');
      setTab('admin');
      setMenuOpen(false);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('auvd:open-admin', onOpenAdmin);
    return () => window.removeEventListener('auvd:open-admin', onOpenAdmin);
  }, []);

  // спокойный фон по настройке
  useEffect(() => {
    try {
      if (data?.settings?.hideGradients) document.documentElement.setAttribute('data-calm', '1');
      else document.documentElement.removeAttribute('data-calm');
    } catch {}
  }, [data?.settings?.hideGradients]);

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
      if (typeof j.ticketsUnread === 'number') setTicketsUnread(j.ticketsUnread);
      if (typeof j.lectureRequestsPending === 'number') setLecturePending(j.lectureRequestsPending);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Ошибка загрузки', true);
    }
  }, []);

  useEffect(() => {
    if (!data?.member) return;
    if (data.settings?.tourEnabled === false) return;
    if (data.member.tourSeen) return;
    const localSeen = (() => { try { return localStorage.getItem('auvd-tour-seen') === '1'; } catch { return false; } })();
    if (localSeen) return;
    const t = setTimeout(() => setTourOpen(true), 900);
    return () => clearTimeout(t);
  }, [data?.member?.id, data?.settings?.tourEnabled]);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => { if (alive) load(); });
    try {
      if (document.documentElement.getAttribute('data-theme') === 'dark') setTheme('dark');
    } catch {}
    return () => { alive = false; };
  }, [load]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('auvd-theme', next);
    } catch {}
  };

  useEffect(() => {
    if (!data?.member) return;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (examId) return;
      load();
    }, 30_000);
    return () => clearInterval(id);
  }, [data?.member?.id, examId, load]);

  // Живое автообновление: SSE-поток /api/live сообщает об изменении базы -> тихо перезагружаем данные.
  useEffect(() => {
    if (!data?.member || typeof window === 'undefined' || typeof EventSource === 'undefined') return undefined;
    let es = null;
    let reconnectTimer = null;
    let disposed = false;
    let pending = null;

    const connect = () => {
      if (disposed) return;
      try {
        es = new EventSource(withBase('/api/live'));
        es.addEventListener('hello', () => setLiveAt(Date.now()));
        es.addEventListener('change', () => {
          setLiveAt(Date.now());
          if (pending) clearTimeout(pending);
          pending = setTimeout(() => {
            if (document.visibilityState !== 'visible') return;
            if (examId) return; // не мешаем прохождению теста
            load();
          }, 700);
        });
        es.onerror = () => {
          try { es.close(); } catch {}
          es = null;
          if (!disposed) reconnectTimer = setTimeout(connect, 8000);
        };
      } catch {}
    };
    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pending) clearTimeout(pending);
      try { es?.close(); } catch {}
    };
  }, [data?.member?.id, examId, load]);

  // Офлайн-режим и регистрация service worker (push + офлайн-кэш шпаргалки/БЗ)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    ensureServiceWorker();
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    setOffline(navigator.onLine === false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  const syncUrl = useCallback((params, replace = true) => {
    if (typeof window === 'undefined') return;
    try {
      const next = buildDeepPath(params);
      const cur = window.location.pathname + window.location.search;
      if (next === cur) return;
      if (replace) window.history.replaceState(null, '', next);
      else window.history.pushState(null, '', next);
    } catch {}
  }, []);

  const applyLocation = useCallback(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const qTab = sp.get('tab');
    const hashTab = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    const savedTab = (() => { try { return localStorage.getItem('auvd-tab') || ''; } catch { return ''; } })();
    const next = qTab || hashTab || savedTab;
    if (next && NAV.some(n => n.id === next)) setTab(next);

    if (qTab === 'kb' && sp.get('doc')) {
      setKbSlug(sp.get('doc'));
      setKbClause(sp.get('clause') || '');
    } else if (qTab === 'cheat') {
      if (sp.get('id')) setCheatEntryId(sp.get('id'));
      else if (sp.get('doc')) setCheatDoc(sp.get('doc'));
    } else if (qTab === 'atlas') {
      if (sp.get('q')) setAtlasPrefill(sp.get('q'));
      if (sp.get('tool')) { setAtlasTool(sp.get('tool')); setAtlasActiveTool(sp.get('tool')); }
    } else if (qTab === 'dossier' && sp.get('id')) {
      setDossierMemberId(sp.get('id'));
    } else if (qTab === 'requests' && sp.get('id')) {
      setRequestId(sp.get('id'));
    } else if (qTab === 'events' && sp.get('id')) {
      setEventId(sp.get('id'));
    } else if (qTab === 'polls' && sp.get('id')) {
      setPollId(sp.get('id'));
    } else if ((qTab === 'lectures' || qTab === 'materials') && sp.get('id')) {
      setHighlightContentId(sp.get('id'));
    }
  }, []);

  useEffect(() => {
    applyLocation();
    setReady(true);
    const onPop = () => applyLocation();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyLocation]);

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
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab') !== tab) {
      syncUrl({ tab }, true);
    }
  }, [tab, ready, syncUrl]);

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

  const openKb = (slug, clause = '') => {
    setTab('kb');
    setMenuOpen(false);
    if (slug) {
      setKbSlug(slug);
      setKbClause(clause || '');
      syncUrl({ tab: 'kb', doc: slug, clause: clause || '' }, false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCheat = (entryId = null, docKey = null) => {
    setTab('cheat');
    setMenuOpen(false);
    if (entryId) {
      setCheatEntryId(entryId);
      setCheatDoc(null);
      syncUrl({ tab: 'cheat', id: entryId }, false);
    } else if (docKey) {
      setCheatDoc(docKey);
      setCheatEntryId(null);
      syncUrl({ tab: 'cheat', doc: docKey }, false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openContent = (id, type) => {
    if (type === 'exam') {
      if (member) { setExamMode('exam'); setExamId(id); }
      else flash('Войдите в академию, чтобы начать тест', true);
      return;
    }
    const targetTab = type === 'lecture' ? 'lectures' : 'materials';
    setTab(targetTab);
    setMenuOpen(false);
    setHighlightContentId(id || '');
    syncUrl({ tab: targetTab, id: id || '' }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const askAtlas = question => {
    setTab('atlas');
    setMenuOpen(false);
    setAtlasActiveTool('chat');
    setAtlasPrefill(question);
    syncUrl({ tab: 'atlas', q: question }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAtlasTool = (toolName, scrollTargetId = '') => {
    setTab('atlas');
    setMenuOpen(false);
    setAtlasTool(toolName);
    setAtlasActiveTool(toolName || 'chat');
    syncUrl(toolName ? { tab: 'atlas', tool: toolName } : { tab: 'atlas' }, false);
    if (scrollTargetId) {
      setTimeout(() => {
        const el = document.getElementById(scrollTargetId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 140);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openDossier = memberId => {
    setDossierMemberId(memberId);
    setTab('dossier');
    setMenuOpen(false);
    syncUrl({ tab: 'dossier', id: memberId }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTicket = id => {
    setRequestId(id);
    setTab('requests');
    setMenuOpen(false);
    syncUrl({ tab: 'requests', id }, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openNotification = n => {
    setNotifOpen(false);
    const link = String(n?.link || '');
    if (link.startsWith('requests:')) {
      openTicket(link.slice('requests:'.length));
    } else if (link.startsWith('events:')) {
      const eid = link.slice('events:'.length);
      setEventId(eid);
      setTab('events');
      syncUrl({ tab: 'events', id: eid }, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (link.startsWith('polls:')) {
      const pid = link.slice('polls:'.length);
      setPollId(pid);
      setTab('polls');
      syncUrl({ tab: 'polls', id: pid }, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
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
    setHighlightContentId('');
    if (id !== 'atlas') setAtlasActiveTool('chat');
    syncUrl({ tab: id }, false);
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
      <SeasonalFx />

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

          <nav className="nav nav-grouped">
            {NAV_GROUPS.filter(g => (!g.staff || staff) && (!g.admin || admin)).map(g => {
              const Icon = g.icon;
              const activeGroup = navGroupForTab(tab) === g.id;
              const hasItems = Array.isArray(g.items) && g.items.length > 0;
              const visibleItems = (g.items || []).filter(it => (!it.staff || staff) && (!it.admin || admin));
              const targetTab = g.tab || g.defaultTab || visibleItems[0]?.id || 'home';
              const groupBadge = (g.items || []).reduce((sum, it) => {
                if (it.id === 'requests' && ticketsUnread > 0) return sum + ticketsUnread;
                if (it.id === 'reports' && staff && lecturePending > 0) return sum + lecturePending;
                return sum;
              }, 0);
              return (
                <div key={g.id} className={`nav-group ${activeGroup ? 'is-open' : ''}`}>
                  <button
                    data-tour={`nav-${targetTab}`}
                    className={`nav-item nav-group-btn ${activeGroup ? 'is-active' : ''}`}
                    onClick={() => go(targetTab)}
                  >
                    <Icon size={18} />
                    <span className="nav-label">{g.label}</span>
                    {groupBadge > 0 && <span className="nav-badge">{groupBadge}</span>}
                    {activeGroup && <span className="nav-dot" />}
                  </button>
                  {hasItems && activeGroup && (
                    <div className="nav-subitems">
                      {visibleItems.map(it => (
                        <button
                          key={it.id}
                          data-tour={`nav-${it.id}`}
                          className={`nav-subitem ${tab === it.id ? 'is-active' : ''}`}
                          onClick={() => go(it.id)}
                        >
                          <span className="nav-subdot" />
                          <span>{it.label}</span>
                          {it.id === 'requests' && ticketsUnread > 0 && <span className="nav-badge">{ticketsUnread}</span>}
                          {it.id === 'reports' && staff && lecturePending > 0 && <span className="nav-badge">{lecturePending}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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
              {offline && <span className="offline-chip" title="Нет соединения — показаны сохранённые данные"><WifiOff size={13} /> Офлайн</span>}
              <span className="tag" title="Данные обновляются автоматически"><span className="pulse" />ТАГАНСКИЙ</span>
              <button className="ghost-btn gs-trigger" type="button" data-tour="topbar-search" onClick={() => setGsOpen(true)} title="Поиск (Ctrl+K)">
                <Search size={15} /> <span className="gs-trigger-label">Поиск</span> <kbd className="gs-trigger-kbd">Ctrl K</kbd>
              </button>
              <button className="ghost-btn tour-trigger" type="button" onClick={() => setTourOpen(true)} title="Обучение по сайту" aria-label="Обучение по сайту">
                <Sparkles size={15} />
              </button>
              <button
                className="ghost-btn"
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
                aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              {member && (
                <button
                  className="ghost-btn notif-btn"
                  type="button"
                  data-tour="topbar-bell"
                  onClick={() => setNotifOpen(v => !v)}
                  title="Уведомления"
                  aria-label="Уведомления"
                >
                  <Bell size={15} />
                  {unreadCount > 0 && <span className="notif-dot">{unreadCount}</span>}
                </button>
              )}
              {member && <span className="push-mini-wrap"><PushToggle member={member} compact /></span>}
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
                      <small>{member.staticId ? `${member.staticId} · ` : ''}{ROLE_LABELS[member.role] || member.role}</small>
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
            <div key={tab} className="tab-anim">
            {notice && (
              <div className={`notice ${noticeErr ? 'is-error' : ''}`} role="status">
                {notice}
                <button onClick={() => flash('')} aria-label="Закрыть"><X size={15} /></button>
              </div>
            )}

            {(() => {
              const g = NAV_GROUPS.find(x => x.id === navGroupForTab(tab));
              const items = (g?.items || []).filter(it => (!it.staff || staff) && (!it.admin || admin));
              if (!g || items.length < 2) return null;
              return (
                <div className="content-subnav">
                  <div className="content-subnav-head">
                    <span className="overline">{g.label}</span>
                    <h2 style={{ margin: '4px 0 0', fontSize: 18 }}>{NAV.find(n => n.id === tab)?.label || g.label}</h2>
                  </div>
                  <div className="content-subnav-tabs">
                    {items.map(it => (
                      <button key={it.id} className={`content-subtab ${tab === it.id ? 'is-active' : ''}`} onClick={() => go(it.id)}>
                        {it.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

                        {tab === 'home' && <HomeTab data={data} byType={byType} go={go} onOpenAtlasTool={openAtlasTool} />}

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
                  highlightId={highlightContentId}
                  tabName="lectures"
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

            {tab === 'map' && <MapTab />}

            {tab === 'cheat' && (
              <CheatSheet
                initialEntryId={cheatEntryId}
                initialDoc={cheatDoc}
                onConsumeInitial={() => { setCheatEntryId(null); setCheatDoc(null); }}
                onUrlChange={p => syncUrl(p, true)}
                onOpenArrest={() => openAtlasTool('timer', 'arrest-checklist')}
              />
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
                  onView={trackView}
                  highlightId={highlightContentId}
                  tabName="materials"
                />
              </>
            )}

            {tab === 'requests' && (
              <RequestsTab
                data={data}
                member={member}
                staff={staff}
                initialTicketId={requestId}
                onConsumeInitial={() => setRequestId(null)}
                onSelectTicket={id => syncUrl(id ? { tab: 'requests', id } : { tab: 'requests' }, true)}
                onOpenDossier={openDossier}
                onUnreadChange={setTicketsUnread}
              />
            )}

            {tab === 'reports' && <LectureReports member={member} isStaff={staff} />}

            {tab === 'events' && (
              <EventsTab
                member={member}
                staff={staff}
                initialEventId={eventId}
                onConsumeInitial={() => setEventId(null)}
              />
            )}

            {tab === 'polls' && (
              <PollsTab
                member={member}
                staff={staff}
                initialPollId={pollId}
                onConsumeInitial={() => setPollId(null)}
              />
            )}

            {tab === 'ranks' && <RanksTab member={member} isStaff={staff} />}

            {tab === 'dossier' && staff && (
              <DossierTab
                staff={staff}
                currentUser={member}
                initialMemberId={dossierMemberId}
                onConsumeInitial={() => setDossierMemberId(null)}
                onSelectMember={id => syncUrl({ tab: 'dossier', id }, true)}
                onOpenTicket={openTicket}
              />
            )}

            {tab === 'cadets' && (
              <CadetsTab member={member} />
            )}

            {tab === 'instructors' && staff && (
              <InstructorsTab member={member} postAction={postAction} data={data} />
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
                initialClause={kbClause}
                onConsumeInitial={() => { setKbSlug(null); setKbClause(''); }}
                onUrlChange={p => syncUrl(p, true)}
              />
            )}

            {tab === 'atlas' && (
              <AtlasChat
                member={member}
                onOpenKb={openKb}
                onOpenCheat={openCheat}
                onOpenContent={openContent}
                prefill={atlasPrefill}
                onConsumePrefill={() => setAtlasPrefill('')}
                initialTool={atlasTool}
                onConsumeTool={() => setAtlasTool('')}
                onToolChange={t => { setAtlasActiveTool(t || 'chat'); syncUrl(t ? { tab: 'atlas', tool: t } : { tab: 'atlas' }, true); }}
              />
            )}

            {tab === 'profile' && <ProfileTab data={data} go={go} reload={load} onStartTour={() => setTourOpen(true)} />}

            {tab === 'admin' && (
              <AdminCenter
                data={data}
                postAction={postAction}
                adminAction={adminAction}
                reload={load}
                admin={admin}
                onOpenDossier={openDossier}
                initialTab={adminTab}
                onConsumeInitialTab={() => setAdminTab('')}
              />
            )}

            </div>

            {/* Мобильная нижняя навигация */}
            <nav className="mobile-nav" aria-label="Быстрая навигация">
              {[
                ['home', 'Главная', LayoutDashboard, 'home'],
                ['cadets', 'Обучение', GraduationCap, 'learning'],
                ['kb', 'Справка', Scale, 'reference'],
                ['requests', 'Служба', FileSpreadsheet, 'service'],
                ['atlas', 'Атлас', BrainCircuit, 'atlas'],
                [member ? 'profile' : 'admin', member ? 'Профиль' : 'Вход', member ? Target : Settings2, member ? 'profile' : 'admin'],
              ].filter(([id]) => id !== 'admin' || admin).map(([id, label, Icon, groupId]) => (
                <button key={id} className={`mnav-item ${navGroupForTab(tab) === groupId ? 'is-active' : ''}`} onClick={() => go(id)}>
                  <Icon size={19} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>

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
        onOpenCheat={id => { setGsOpen(false); openCheat(id); }}
        onOpenTerm={q => { setGsOpen(false); askAtlas(q); }}
        onOpenContent={(id, type) => { setGsOpen(false); openContent(id, type); }}
        onOpenExam={id => { setGsOpen(false); if (member) setExamId(id); else flash('Войдите в академию, чтобы начать тест', true); }}
      />

      <FloatingTimer
        hidden={tab === 'atlas' && atlasActiveTool === 'timer'}
        onOpen={() => openAtlasTool('timer')}
      />

      {tourOpen && member && (
        <Tour
          role={member.role}
          open={tourOpen}
          busy={busy}
          onClose={() => setTourOpen(false)}
          onGo={id => { setTab(id); setMenuOpen(false); syncUrl({ tab: id }, true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          onFinish={async () => {
            try { localStorage.setItem('auvd-tour-seen', '1'); } catch {}
            await postAction('tour:complete', { version: 'v2' });
          }}
        />
      )}

      {notifOpen && member && (
        <NotificationsPanel
          notifications={notifications}
          onClose={() => setNotifOpen(false)}
          onRead={() => postAction('notifications:read')}
          onOpen={openNotification}
        />
      )}
    </>
  );
}
