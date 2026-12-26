'use client';

import { apiFetch } from '@/lib/basePath';
import { copyDeepLink } from '@/lib/deepLinks';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked, Star, Plus, Minus, X, Search, ChevronLeft, ChevronRight,
  Copy, Check, ExternalLink, BookOpen, StickyNote, Trash2, Pencil,
  Layers, Calculator, RotateCcw, Link2,
} from 'lucide-react';

const PICKS_KEY = 'auvd_cheat_picks_v1';
const NOTES_KEY = 'auvd_cheat_notes_v1';

const SERVICE_PENALTIES = new Set([
  '', 'См. полный текст', 'Полный документ', 'См. части статьи', 'Расхождение источников',
]);
const hasPenalty = p => Boolean(p) && !SERVICE_PENALTIES.has(p);

const QUICK_TABS = ['УК', 'КоАП', 'Процедуры'];
const WORD_NUMS = {
  'одного': 1, 'двух': 2, 'трех': 3, 'трёх': 3, 'четырех': 4, 'четырёх': 4,
  'пяти': 5, 'шести': 6, 'семи': 7, 'восьми': 8, 'девяти': 9, 'десяти': 10,
  'одиннадцати': 11, 'двенадцати': 12, 'тринадцати': 13, 'четырнадцати': 14,
  'пятнадцати': 15, 'шестнадцати': 16, 'семнадцати': 17, 'восемнадцати': 18,
  'девятнадцати': 19, 'двадцати': 20, 'тридцати': 30,
};

function mergeRange(cur, next) {
  return cur ? [cur[0] + next[0], cur[1] + next[1]] : next;
}

function parsePenalty(penalty) {
  const res = { years: null, fines: null, days: null, vu: false };
  if (!hasPenalty(penalty)) return res;
  const clean = penalty.replace(/·.*$/u, ' ');
  const parts = clean.split(/\s+ИЛИ\s+/i);
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (part.includes('₽')) {
      const nums = [...part.matchAll(/\d[\d\s\u00a0\u202f]*/g)]
        .map(m => parseInt(m[0].replace(/\D/g, ''), 10))
        .filter(Number.isFinite);
      if (nums.length) res.fines = mergeRange(res.fines, [Math.min(...nums), Math.max(...nums)]);
    } else if (/г\./.test(part)) {
      const before = part.split('г.')[0]
        .replace(/от\s+/i, '').replace(/\s+до\s+/i, ' ')
        .replace(/[^\d\sа-яё]/gi, ' ');
      const nums = [...before.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      if (!nums.length) {
        for (const w of before.toLowerCase().split(/\s+/)) if (WORD_NUMS[w]) nums.push(WORD_NUMS[w]);
      }
      if (nums.length) res.years = mergeRange(res.years, [Math.min(...nums), Math.max(...nums)]);
    } else if (/сут\./.test(part)) {
      const nums = [...part.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      if (nums.length) res.days = mergeRange(res.days, [Math.min(...nums), Math.max(...nums)]);
    } else if (/лишение\s+ву/i.test(part)) {
      res.vu = true;
    }
  }
  return res;
}

const fmtNum = n => new Intl.NumberFormat('ru-RU').format(n);
const fmtRange = (r, unit) => {
  if (!r) return '—';
  return r[0] === r[1] ? `${fmtNum(r[0])} ${unit}` : `${fmtNum(r[0])}–${fmtNum(r[1])} ${unit}`;
};

function penaltyKind(penalty) {
  if (!hasPenalty(penalty)) return 'service';
  const main = penalty.split('·')[0];
  if (main.includes('₽') && /г\.|сут\./.test(main)) return 'alt';
  if (main.includes('₽')) return 'fine';
  if (/г\./.test(main)) return 'years';
  if (/сут\./.test(main)) return 'days';
  return 'service';
}

function PenaltyBadge({ penalty }) {
  if (!hasPenalty(penalty)) {
    return <span className="cheat-pen cheat-pen--service">{penalty || '—'}</span>;
  }
  const [main, ...rest] = penalty.split('·');
  const stars = rest.join('·').trim();
  return (
    <span className={`cheat-pen cheat-pen--${penaltyKind(penalty)}`}>
      {main.trim()}
      {stars && <em>{stars}</em>}
    </span>
  );
}

function EntryRow({ entry, picked, onTogglePick, onOpen }) {
  return (
    <div className="cheat-row" role="button" tabIndex={0}
      onClick={() => onOpen(entry.id)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(entry.id); } }}>
      <span className="cheat-row-num">{entry.number}</span>
      <span className="cheat-row-main">
        <b>{entry.title}</b>
        <span className="cheat-row-doc">{entry.doc}</span>
      </span>
      <PenaltyBadge penalty={entry.penalty} />
      {hasPenalty(entry.penalty) ? (
        <button
          className={`cheat-pick-btn ${picked ? 'is-picked' : ''}`}
          title={picked ? 'Убрать из подборки' : 'Добавить в подборку'}
          aria-label={picked ? 'Убрать из подборки' : 'Добавить в подборку'}
          onClick={e => { e.stopPropagation(); onTogglePick(entry); }}
        >
          {picked ? <Minus size={15} /> : <Plus size={15} />}
        </button>
      ) : <span className="cheat-pick-spacer" />}
    </div>
  );
}

function highlight(text, q) {
  const words = String(q || '').trim().split(/\s+/).filter(w => w.length >= 2)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  const re = new RegExp(`(${words.join('|')})`, 'gi');
  return String(text).split(re).map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p));
}

export default function CheatSheet({ initialEntryId = null, initialDoc = null, onConsumeInitial, onUrlChange, onOpenArrest }) {
  const [meta, setMeta] = useState(null);
  const [docs, setDocs] = useState([]);
  const [quick, setQuick] = useState({});
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState({ type: 'quick', tab: 'УК' });
  const [hist, setHist] = useState([]);
  const [docData, setDocData] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const [showGeneral, setShowGeneral] = useState(false);
  const [articleLoading, setArticleLoading] = useState(false);

  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [searching, setSearching] = useState(false);

  const [picks, setPicks] = useState([]);
  const [picksOpen, setPicksOpen] = useState(true);
  const [notes, setNotes] = useState([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteForm, setNoteForm] = useState({ id: null, title: '', text: '' });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPicks, setCopiedPicks] = useState(false);
  const rootRef = useRef(null);

  // initial load
  useEffect(() => {
    apiFetch('/api/cheatsheet', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        if (j.meta) setMeta(j.meta);
        setDocs(j.docs || []);
        setQuick(j.quick || {});
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // на узких экранах подборка открывается только по кнопке
  useEffect(() => {
    try { if (window.innerWidth <= 1240) setPicksOpen(false); } catch {}
  }, []);

  // persisted picks & notes
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PICKS_KEY) || '[]');
      if (Array.isArray(p)) setPicks(p);
    } catch {}
    try {
      const n = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]');
      if (Array.isArray(n)) setNotes(n);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
      window.dispatchEvent(new Event('auvd-picks-change'));
    } catch {}
  }, [picks]);
  useEffect(() => {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); } catch {}
  }, [notes]);

  // live search
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setHits(null); setSearching(false); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await apiFetch(`/api/cheatsheet?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
        const j = await r.json();
        setHits(j.results || []);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const pickedIds = useMemo(() => new Set(picks.map(p => p.id)), [picks]);

  const togglePick = useCallback(entry => {
    setPicks(prev => {
      if (prev.some(p => p.id === entry.id)) return prev.filter(p => p.id !== entry.id);
      return [...prev, {
        id: entry.id, doc: entry.doc, number: entry.number,
        title: entry.title, penalty: entry.penalty,
      }];
    });
  }, []);

  const loadDoc = useCallback(async key => {
    setDocLoading(true);
    try {
      const r = await apiFetch(`/api/cheatsheet?doc=${encodeURIComponent(key)}`, { cache: 'no-store' });
      const j = await r.json();
      if (r.ok) setDocData(j);
    } catch {} finally {
      setDocLoading(false);
    }
  }, []);

  const scrollTop = () => {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  };

  const goQuick = tab => {
    setView({ type: 'quick', tab });
    onUrlChange?.({ tab: 'cheat' });
    setHist([]);
    setQ(''); setHits(null);
    setSidebarOpen(false);
    scrollTop();
  };

  const openDoc = key => {
    setView({ type: 'doc', key });
    onUrlChange?.({ tab: 'cheat', doc: key });
    setHist([]);
    setQ(''); setHits(null);
    setShowGeneral(false);
    setSidebarOpen(false);
    loadDoc(key);
    scrollTop();
  };

  const openEntry = async id => {
    setArticleLoading(true);
    try {
      const r = await apiFetch(`/api/cheatsheet?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const j = await r.json();
      if (r.ok && j.entry) {
        setHist(h => [...h, { view, q }]);
        setView({ type: 'article', entry: j.entry });
        onUrlChange?.({ tab: 'cheat', id: j.entry.id });
        setQ(''); setHits(null);
        setSidebarOpen(false);
        setCopied(false);
        setCopiedLink(false);
        scrollTop();
      }
    } catch {} finally {
      setArticleLoading(false);
    }
  };

  const goBack = () => {
    if (!hist.length) {
      setView({ type: 'quick', tab: 'УК' });
      return;
    }
    const prev = hist[hist.length - 1];
    setHist(h => h.slice(0, -1));
    setView(prev.view);
    setQ(prev.q || '');
    setHits(null);
    scrollTop();
  };

  useEffect(() => {
    if (initialEntryId) {
      openEntry(initialEntryId);
      onConsumeInitial?.();
    } else if (initialDoc) {
      openDoc(initialDoc);
      onConsumeInitial?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEntryId, initialDoc]);

  const copyArticleLink = async entry => {
    if (await copyDeepLink({ tab: 'cheat', id: entry.id })) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1600);
    }
  };

  const copyArticle = async entry => {
    try {
      await navigator.clipboard.writeText(`${entry.doc} ${entry.number}. ${entry.title}\n\n${entry.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const totals = useMemo(() => {
    const acc = { years: null, fines: null, days: null, vu: 0 };
    for (const p of picks) {
      const r = parsePenalty(p.penalty);
      if (r.years) acc.years = mergeRange(acc.years, r.years);
      if (r.fines) acc.fines = mergeRange(acc.fines, r.fines);
      if (r.days) acc.days = mergeRange(acc.days, r.days);
      if (r.vu) acc.vu += 1;
    }
    return acc;
  }, [picks]);

  const saveNote = () => {
    const title = noteForm.title.trim();
    const text = noteForm.text.trim();
    if (!title && !text) return;
    setNotes(prev => {
      if (noteForm.id) {
        return prev.map(n => n.id === noteForm.id ? { ...n, title: title || 'Заметка', text } : n);
      }
      return [{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: title || 'Заметка', text }, ...prev];
    });
    setNoteForm({ id: null, title: '', text: '' });
  };

  const codes = docs.filter(d => d.kind === 'code');
  const laws = docs.filter(d => d.kind !== 'code');
  const quickTotal = QUICK_TABS.reduce((s, k) => s + (quick[k]?.length || 0), 0);
  const searchActive = q.trim().length >= 2;

  const currentDoc = docData && view.type === 'doc' && docData.doc?.key === view.key ? docData : null;

  return (
    <div ref={rootRef} className={`cheat-layout ${picksOpen ? 'has-picks' : ''}`}>
      {/* Sidebar */}
      <aside className={`cheat-side ${sidebarOpen ? 'open' : ''}`}>
        <div className="kb-side-head">
          <div className="kb-side-title"><BookMarked size={18} /> Шпаргалка RMRP</div>
          <button className="kb-side-close" onClick={() => setSidebarOpen(false)} aria-label="Закрыть"><X size={16} /></button>
        </div>

        <button className={`cheat-side-main ${view.type === 'quick' && !searchActive ? 'active' : ''}`} onClick={() => goQuick('УК')}>
          <Star size={15} /> Основные <span>{quickTotal}</span>
        </button>

        <div className="cheat-side-label">Кодексы</div>
        <div className="kb-doc-list">
          {codes.map(d => (
            <button key={d.key} title={d.title}
              className={`kb-doc ${view.type === 'doc' && view.key === d.key && !searchActive ? 'active' : ''}`}
              onClick={() => openDoc(d.key)}>
              <span className="kb-doc-icon"><BookOpen size={15} /></span>
              <span className="kb-doc-name">{d.key}</span>
              <span className="kb-doc-count">{d.count}</span>
            </button>
          ))}
        </div>

        <div className="cheat-side-label">Федеральные законы</div>
        <div className="kb-doc-list">
          {laws.map(d => (
            <button key={d.key} title={d.title}
              className={`kb-doc ${view.type === 'doc' && view.key === d.key && !searchActive ? 'active' : ''}`}
              onClick={() => openDoc(d.key)}>
              <span className="kb-doc-icon">{d.title?.toLowerCase().startsWith('федеральный конституционный') ? <Layers size={15} /> : <BookOpen size={15} />}</span>
              <span className="kb-doc-name">{d.key}</span>
              <span className="kb-doc-count">{d.count}</span>
            </button>
          ))}
        </div>

        <div className="kb-side-foot">
          {meta ? `${meta.docsCount} НПА · ${meta.total} записей` : 'Загрузка...'}<br />
          {meta ? `снимок от ${meta.checked}` : ''}
        </div>
      </aside>

      {sidebarOpen && <button className="kb-side-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Закрыть" />}

      {/* Main */}
      <div className="kb-main">
        <div className="kb-toolbar cheat-toolbar">
          <button className="kb-menu-btn" onClick={() => setSidebarOpen(true)}><Layers size={16} /> Разделы</button>
          <label className="searchbox kb-search">
            <Search size={17} />
            <input
              placeholder="Поиск по шпаргалке: «37.1», «убийство», «штраф», «КоАП 12.8»..."
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Очистить"><X size={14} /></button>}
          </label>
          <button className={`btn-mini cheat-picks-toggle ${picksOpen ? 'is-on' : ''}`} onClick={() => setPicksOpen(v => !v)}>
            <Calculator size={14} /> Подборка {picks.length > 0 && <b>{picks.length}</b>}
          </button>
          <button className="btn-mini" onClick={() => { setNoteForm({ id: null, title: '', text: '' }); setNotesOpen(true); }}>
            <StickyNote size={14} /> Заметки {notes.length > 0 && <b>{notes.length}</b>}
          </button>
        </div>

        {/* Search results */}
        {searchActive && (
          <div className="kb-hits">
            <div className="kb-hits-head">
              {searching && hits === null ? 'Поиск...' : `Найдено: ${hits?.length ?? 0}`}
            </div>
            {hits === null && <div className="cheat-loading"><span className="spinner" /> Ищем по 1410 статьям...</div>}
            {(hits || []).map(h => (
              <article className="kb-hit cheat-hit" key={h.id} onClick={() => openEntry(h.id)} role="button" tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter') openEntry(h.id); }}>
                <div className="cheat-hit-top">
                  <span className="cheat-row-num">{h.number}</span>
                  <b>{h.title}</b>
                  <span className="kb-hit-doc">{h.doc}</span>
                  <PenaltyBadge penalty={h.penalty} />
                  {hasPenalty(h.penalty) && (
                    <button className={`cheat-pick-btn ${pickedIds.has(h.id) ? 'is-picked' : ''}`}
                      onClick={e => { e.stopPropagation(); togglePick(h); }}
                      title={pickedIds.has(h.id) ? 'Убрать из подборки' : 'Добавить в подборку'}>
                      {pickedIds.has(h.id) ? <Minus size={15} /> : <Plus size={15} />}
                    </button>
                  )}
                </div>
                {h.snippet && <p className="kb-hit-text">{highlight(h.snippet, q)}</p>}
              </article>
            ))}
            {hits && !hits.length && !searching && (
              <div className="empty">По запросу ничего не найдено. Попробуйте номер статьи или другие слова.</div>
            )}
          </div>
        )}

        {/* Quick / Основные */}
        {!searchActive && view.type === 'quick' && (
          <div className="cheat-panel">
            <div className="cheat-quick-tabs">
              {QUICK_TABS.filter(t => quick[t]?.length).map(t => (
                <button key={t} className={view.tab === t ? 'active' : ''} onClick={() => goQuick(t)}>
                  {t} <span>{quick[t].length}</span>
                </button>
              ))}
            </div>
            <p className="cheat-note">
              Избранные статьи, которые чаще всего нужны на службе. Нажмите на статью, чтобы открыть текст,
              или «+», чтобы добавить её в подборку и посчитать общий срок и штраф.
            </p>
            <div className="cheat-list">
              {(quick[view.tab] || []).map(e => (
                <EntryRow key={e.id} entry={e} picked={pickedIds.has(e.id)} onTogglePick={togglePick} onOpen={openEntry} />
              ))}
            </div>
          </div>
        )}

        {/* Document view */}
        {!searchActive && view.type === 'doc' && docLoading && !currentDoc && (
          <div className="kb-loading"><span className="spinner" /> Загрузка документа...</div>
        )}
        {!searchActive && view.type === 'doc' && currentDoc && (() => {
          const { doc, entries } = currentDoc;
          const punished = entries.filter(e => hasPenalty(e.penalty));
          const general = entries.filter(e => !hasPenalty(e.penalty) && e.kind !== 'document');
          const noPenaltyDoc = doc.punished === 0;
          const all = entries.filter(e => e.kind !== 'document');
          return (
            <div className="cheat-panel">
              <div className="cheat-doc-head">
                <div>
                  <span className="overline">{doc.kind === 'code' ? 'Кодекс' : doc.kind === 'fz' ? 'Федеральный закон' : 'Федеральный конституционный закон'}</span>
                  <h1>{doc.title}</h1>
                  <div className="cheat-doc-meta">
                    <span>{doc.count} записей</span>
                    <span>Проверено: {doc.checked}</span>
                    {doc.url && <a href={doc.url} target="_blank" rel="noreferrer">Источник на форуме <ExternalLink size={12} /></a>}
                  </div>
                </div>
                <button className="btn-mini" onClick={() => openEntry(doc.fullId)}>
                  <BookOpen size={14} /> Полный текст
                </button>
              </div>

              {noPenaltyDoc ? (
                <div className="cheat-list">
                  {all.map(e => (
                    <EntryRow key={e.id} entry={e} picked={pickedIds.has(e.id)} onTogglePick={togglePick} onOpen={openEntry} />
                  ))}
                </div>
              ) : (
                <>
                  {punished.length > 0 && (
                    <>
                      <div className="cheat-section-title">Статьи с наказаниями <span>{punished.length}</span></div>
                      <div className="cheat-list">
                        {punished.map(e => (
                          <EntryRow key={e.id} entry={e} picked={pickedIds.has(e.id)} onTogglePick={togglePick} onOpen={openEntry} />
                        ))}
                      </div>
                    </>
                  )}
                  {general.length > 0 && (
                    <div className="cheat-general">
                      <button className="cheat-general-toggle" onClick={() => setShowGeneral(v => !v)}>
                        {showGeneral ? <ChevronLeft size={15} style={{ transform: 'rotate(-90deg)' }} /> : <ChevronRight size={15} />}
                        Общие положения и статьи без санкции <span>{general.length}</span>
                      </button>
                      {showGeneral && (
                        <div className="cheat-list">
                          {general.map(e => (
                            <EntryRow key={e.id} entry={e} picked={pickedIds.has(e.id)} onTogglePick={togglePick} onOpen={openEntry} />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* Article view */}
        {!searchActive && view.type === 'article' && view.entry && (
          <article className="cheat-article">
            <div className="cheat-article-top">
              <button className="btn-mini" onClick={goBack}><ChevronLeft size={15} /> Назад</button>
              <span className="cheat-article-crumb">{view.entry.doc}{view.entry.kind === 'part' ? ' · часть' : ''}</span>
            </div>
            <header className="cheat-article-head">
              <div className="cheat-article-num">{view.entry.number}</div>
              <h1>{view.entry.title}</h1>
              <div className="cheat-article-badges">
                <PenaltyBadge penalty={view.entry.penalty} />
                {view.entry.kind === 'article' && hasPenalty(view.entry.penalty) && <span className="cheat-article-kind">статья</span>}
                {view.entry.kind === 'part' && <span className="cheat-article-kind">часть статьи</span>}
                {view.entry.kind === 'note' && <span className="cheat-article-kind">примечание</span>}
              </div>
            </header>

            <div className="cheat-article-body">{view.entry.body}</div>

            <footer className="cheat-article-foot">
              <div className="cheat-article-actions">
                {hasPenalty(view.entry.penalty) && (
                  <button className={`btn ${pickedIds.has(view.entry.id) ? 'btn-ghost' : 'btn-primary'}`}
                    onClick={() => togglePick(view.entry)}>
                    {pickedIds.has(view.entry.id) ? <><Minus size={15} /> Убрать из подборки</> : <><Plus size={15} /> В подборку</>}
                  </button>
                )}
                <button className="btn btn-ghost" onClick={() => copyArticle(view.entry)}>
                  {copied ? <><Check size={15} /> Скопировано</> : <><Copy size={15} /> Копировать</>}
                </button>
                <button className="btn btn-ghost" onClick={() => copyArticleLink(view.entry)}>
                  {copiedLink ? <><Check size={15} /> Ссылка скопирована</> : <><Link2 size={15} /> Ссылка</>}
                </button>
                {view.entry.url && (
                  <a className="btn btn-ghost" href={view.entry.url} target="_blank" rel="noreferrer">
                    <ExternalLink size={15} /> Источник
                  </a>
                )}
              </div>
              <div className="cheat-article-meta">
                {view.entry.doc} · проверено {view.entry.checked}
              </div>
            </footer>
          </article>
        )}

        {!searchActive && view.type === 'article' && articleLoading && (
          <div className="kb-loading"><span className="spinner" /> Загрузка статьи...</div>
        )}

        {loading && !meta && (
          <div className="kb-loading"><span className="spinner" /> Загрузка шпаргалки...</div>
        )}
      </div>

      {/* Picks sidebar */}
      {picksOpen && (
        <aside className="cheat-picks">
          <div className="cheat-picks-head">
            <b><Calculator size={16} /> Подборка</b>
            <div>
              {picks.length > 0 && (
                <button className="cheat-icon-btn" title="Очистить подборку" onClick={() => setPicks([])}>
                  <RotateCcw size={14} />
                </button>
              )}
              <button className="cheat-icon-btn cheat-picks-close" title="Скрыть" onClick={() => setPicksOpen(false)}>
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="cheat-totals">
            <div className="cheat-total">
              <small>Срок лишения свободы</small>
              <b>{fmtRange(totals.years, 'г.')}</b>
            </div>
            <div className="cheat-total">
              <small>Штраф</small>
              <b>{fmtRange(totals.fines, '₽')}</b>
            </div>
            {totals.days && (
              <div className="cheat-total">
                <small>Административный арест</small>
                <b>{fmtRange(totals.days, 'сут.')}</b>
              </div>
            )}
            {totals.vu > 0 && (
              <div className="cheat-total">
                <small>Лишение ВУ</small>
                <b>{totals.vu} {totals.vu === 1 ? 'статья' : 'статьи'}</b>
              </div>
            )}
          </div>

          {picks.length === 0 ? (
            <div className="cheat-picks-empty">
              Подборка пуста.<br />
              Нажмите «+» у статьи с наказанием — она появится здесь, а годы и штрафы просуммируются.
            </div>
          ) : (
            <div className="cheat-picks-list">
              {picks.map(p => (
                <div className="cheat-pick-row" key={p.id}>
                  <button className="cheat-pick-open" onClick={() => openEntry(p.id)}>
                    <span className="cheat-row-num">{p.number}</span>
                    <span className="cheat-pick-title">{p.title}</span>
                  </button>
                  <PenaltyBadge penalty={p.penalty} />
                  <button className="cheat-pick-remove" title="Убрать" onClick={() => togglePick(p)}>
                    <Minus size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {picks.length > 0 && (
            <div className="cheat-picks-actions">
              <button
                type="button"
                className="btn-mini"
                onClick={async () => {
                  const byDoc = new Map();
                  for (const p of picks) {
                    if (!byDoc.has(p.doc)) byDoc.set(p.doc, []);
                    byDoc.get(p.doc).push(p.number);
                  }
                  const arts = [...byDoc.entries()].map(([d, nums]) => `${d} РФ ст. ${nums.join(', ')}`).join('; ');
                  const parts = [];
                  if (totals.years) parts.push(`Срок: ${fmtRange(totals.years, 'г.')}`);
                  if (totals.days) parts.push(`Арест: ${fmtRange(totals.days, 'сут.')}`);
                  if (totals.fines) parts.push(`Штраф: ${fmtRange(totals.fines, '₽')}`);
                  if (totals.vu > 0) parts.push('Лишение ВУ');
                  const text = parts.length ? `${arts} | ${parts.join(' · ')}` : arts;
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopiedPicks(true);
                    setTimeout(() => setCopiedPicks(false), 1600);
                  } catch {}
                }}
              >
                {copiedPicks ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Копировать</>}
              </button>
              {onOpenArrest && (
                <button type="button" className="btn-mini" onClick={() => onOpenArrest()}>
                  К аресту <ChevronRight size={12} />
                </button>
              )}
            </div>
          )}
          <div className="cheat-picks-foot">
            Диапазоны складываются по нижней и верхней границе. «Штраф ИЛИ срок» учитывается в обеих суммах.
          </div>
        </aside>
      )}

      {picksOpen && <button className="cheat-picks-backdrop" onClick={() => setPicksOpen(false)} aria-label="Закрыть подборку" />}

      {/* Notes modal */}
      {notesOpen && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setNotesOpen(false); }}>
          <div className="modal modal-wide">
            <button className="modal-close" onClick={() => setNotesOpen(false)}><X size={17} /></button>
            <div className="modal-head">
              <div>
                <span className="overline">ШПАРГАЛКА</span>
                <h2>Заметки</h2>
                <p>Личные заметки по службе. Хранятся в этом браузере.</p>
              </div>
            </div>

            <div className="cheat-note-form">
              <label className="field">
                <span>Тема</span>
                <input value={noteForm.title} onChange={e => setNoteForm(f => ({ ...f, title: e.target.value }))} placeholder="Например: порядок задержания" maxLength={120} />
              </label>
              <label className="field">
                <span>Текст</span>
                <textarea rows={3} value={noteForm.text} onChange={e => setNoteForm(f => ({ ...f, text: e.target.value }))} placeholder="Запишите важное..." maxLength={4000} />
              </label>
              <div className="cheat-note-form-actions">
                {noteForm.id && (
                  <button className="btn btn-ghost" onClick={() => setNoteForm({ id: null, title: '', text: '' })}>Отмена</button>
                )}
                <button className="btn btn-primary" onClick={saveNote}>
                  <Plus size={15} /> {noteForm.id ? 'Сохранить' : 'Добавить заметку'}
                </button>
              </div>
            </div>

            <div className="cheat-notes-list">
              {notes.length === 0 && <div className="empty">Заметок пока нет.</div>}
              {notes.map(n => (
                <div className="cheat-note-item" key={n.id}>
                  <div className="cheat-note-head">
                    <b>{n.title}</b>
                    <div>
                      <button className="cheat-icon-btn" title="Изменить" onClick={() => setNoteForm({ id: n.id, title: n.title, text: n.text })}><Pencil size={14} /></button>
                      <button className="cheat-icon-btn danger" title="Удалить" onClick={() => setNotes(prev => prev.filter(x => x.id !== n.id))}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  {n.text && <p>{n.text}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
