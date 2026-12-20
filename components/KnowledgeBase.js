'use client';

import { apiFetch } from '@/lib/basePath';
import { copyDeepLink } from '@/lib/deepLinks';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen, Search, ChevronDown, ChevronRight, Copy, Check, Printer, ExternalLink,
  Bookmark, BookmarkCheck, Scale, Shield, Layers, X, Link2,
} from 'lucide-react';

const CAT_LABELS = { rules: 'Правила проекта', uvd: 'УВД по ЦАО' };

function highlight(text, q) {
  if (!q || q.length < 2) return text;
  const words = q.trim().split(/\s+/).filter(w => w.length >= 2).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  const re = new RegExp(`(${words.join('|')})`, 'gi');
  const parts = text.split(re);
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p));
}

export default function KnowledgeBase({ bookmarks = [], onBookmark, initialSlug, initialClause, onConsumeInitial, onUrlChange }) {
  const [docs, setDocs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [cat, setCat] = useState('all');
  const [openChapters, setOpenChapters] = useState(new Set());
  const [copied, setCopied] = useState('');
  const [targetClause, setTargetClause] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const viewerRef = useRef(null);

  const isBookmarked = (kind, ref) => bookmarks.some(b => b.kind === kind && b.ref === ref);

  useEffect(() => {
    apiFetch('/api/kb', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        setDocs(j.documents || []);
        setCategories(j.categories || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const openDoc = useCallback(async (slug, clause = '') => {
    if (!slug) return;
    setLoading(true);
    setHits(null);
    setQ('');
    try {
      const r = await apiFetch(`/api/kb?doc=${encodeURIComponent(slug)}`, { cache: 'no-store' });
      const j = await r.json();
      if (r.ok && j.document) {
        setDoc(j.document);
        setOpenChapters(new Set(j.document.chapters.map(c => c.number || c.title)));
        setTargetClause(clause || '');
        onUrlChange?.({ tab: 'kb', doc: slug, clause: clause || '' });
      }
    } finally {
      setLoading(false);
      setSidebarOpen(false);
    }
  }, [onUrlChange]);

  useEffect(() => {
    if (initialSlug) {
      openDoc(initialSlug, initialClause || '');
      onConsumeInitial?.();
    }
  }, [initialSlug, initialClause, openDoc, onConsumeInitial]);

  useEffect(() => {
    if (!doc) return;
    const hash = decodeURIComponent((window.location.hash || '').replace(/^#/, ''));
    const clause = targetClause || (hash && hash !== 'kb' ? hash : '');
    if (clause) {
      setTimeout(() => {
        const el = document.getElementById('kb-' + clause);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [doc, targetClause]);

  // live search in KB
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setHits(null); return; }
    const t = setTimeout(async () => {
      try {
        const r = await apiFetch(`/api/kb?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
        const j = await r.json();
        setHits(j.hits || []);
      } catch { setHits([]); }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const filteredDocs = useMemo(
    () => docs.filter(d => cat === 'all' || d.category === cat),
    [docs, cat]
  );

  const copyClause = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(''), 1500);
    } catch {}
  };

  const printDoc = () => {
    if (!doc) return;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
      <style>body{font-family:Georgia,serif;max-width:800px;margin:32px auto;padding:0 24px;color:#111;line-height:1.6}
      h1{font-size:24px;margin-bottom:4px}.meta{color:#666;font-size:12px;margin-bottom:24px}
      h2{font-size:17px;margin:22px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}
      p{margin:0 0 8px;font-size:13px}.num{font-weight:700;margin-right:6px}</style></head><body>
      <h1>${esc(doc.title)}</h1>
      <div class="meta">Академия УВД · Таганский округ · источник: ${esc(doc.sourceUrl || '')}</div>
      ${doc.chapters.map(ch => `<h2>${ch.number ? 'Глава ' + esc(ch.number) + '. ' : ''}${esc(ch.title)}</h2>` +
        ch.clauses.map(c => `<p>${c.number ? `<span class="num">${esc(c.number)}</span>` : ''}${esc(c.text)}</p>`).join('')).join('')}
      </body></html>`;
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  const totalClauses = docs.reduce((s, d) => s + d.clauses, 0);

  return (
    <div className="kb-layout">
      {/* Sidebar */}
      <aside className={`kb-side ${sidebarOpen ? 'open' : ''}`}>
        <div className="kb-side-head">
          <div className="kb-side-title"><Scale size={18} /> База знаний</div>
          <button className="kb-side-close" onClick={() => setSidebarOpen(false)} aria-label="Закрыть"><X size={16} /></button>
        </div>
        <div className="kb-cats">
          <button className={cat === 'all' ? 'active' : ''} onClick={() => setCat('all')}>Все <span>{docs.length}</span></button>
          {categories.map(c => (
            <button key={c.id} className={cat === c.id ? 'active' : ''} onClick={() => setCat(c.id)}>
              {c.title} <span>{docs.filter(d => d.category === c.id).length}</span>
            </button>
          ))}
        </div>
        <div className="kb-doc-list">
          {filteredDocs.map(d => (
            <button
              key={d.slug}
              className={`kb-doc ${doc?.slug === d.slug ? 'active' : ''}`}
              onClick={() => openDoc(d.slug)}
            >
              <span className="kb-doc-icon">{d.category === 'uvd' ? <Shield size={15} /> : <BookOpen size={15} />}</span>
              <span className="kb-doc-name">{d.short}</span>
              <span className="kb-doc-count">{d.clauses}</span>
            </button>
          ))}
        </div>
        <div className="kb-side-foot">
          <span className="pulse" /> {docs.length} документов · {totalClauses} пунктов
        </div>
      </aside>

      {sidebarOpen && <button className="kb-side-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Закрыть" />}

      {/* Main */}
      <div className="kb-main">
        <div className="kb-toolbar">
          <button className="kb-menu-btn" onClick={() => setSidebarOpen(true)}><Layers size={16} /> Документы</button>
          <label className="searchbox kb-search">
            <Search size={17} />
            <input
              placeholder="Поиск по правилам и уставу: например «MG», «поставка», «статья 1.3»..."
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Очистить"><X size={14} /></button>}
          </label>
          {doc && !hits && (
            <button className="btn-mini kb-print" onClick={printDoc} title="Печать документа">
              <Printer size={14} /> Печать
            </button>
          )}
        </div>

        {/* Search results */}
        {hits && (
          <div className="kb-hits">
            <div className="kb-hits-head">Найдено: {hits.length}</div>
            {hits.map((h, i) => (
              <article className="kb-hit" key={i}>
                <div className="kb-hit-top">
                  <span className="kb-hit-doc">{h.docTitle}</span>
                  {h.chapterTitle && <span className="kb-hit-chapter">· {h.chapterTitle}</span>}
                  {h.clauseNumber && <span className="kb-hit-num">п. {h.clauseNumber}</span>}
                </div>
                <p className="kb-hit-text">{highlight(h.text, q)}</p>
                <div className="kb-hit-actions">
                  <button className="mini-link" onClick={() => openDoc(h.slug, h.clauseNumber || '')}>
                    Открыть {h.clauseNumber ? `п. ${h.clauseNumber}` : 'документ'} <ChevronRight size={13} />
                  </button>
                  <button className="mini-link" onClick={() => copyClause(h.text, 'hit' + i)}>
                    {copied === 'hit' + i ? <Check size={13} /> : <Copy size={13} />} Копировать
                  </button>
                </div>
              </article>
            ))}
            {!hits.length && <div className="empty">По запросу ничего не найдено. Попробуйте другие слова.</div>}
          </div>
        )}

        {/* Document viewer */}
        {!hits && doc && (
          <article className="kb-doc-view" ref={viewerRef}>
            <header className="kb-doc-head">
              <span className="overline">{CAT_LABELS[doc.category] || 'Документ'}</span>
              <h1>{doc.title}</h1>
              <div className="kb-doc-meta">
                <span>{doc.chapters.length} глав · {doc.clauses} пунктов</span>
                {doc.sourceUrl && (
                  <a href={doc.sourceUrl} target="_blank" rel="noreferrer">
                    Источник на форуме <ExternalLink size={12} />
                  </a>
                )}
                <button className="mini-link" onClick={async () => { if (await copyDeepLink({ tab: 'kb', doc: doc.slug })) { setCopied('doclink'); setTimeout(() => setCopied(''), 1500); } }}>
                  {copied === 'doclink' ? <><Check size={13} /> Скопировано</> : <><Link2 size={13} /> Ссылка</>}
                </button>
                {bookmarks.some(b => b.kind === 'doc' && b.ref === doc.slug) ? (
                  <button className="mini-link is-saved" onClick={() => onBookmark?.({ kind: 'doc', ref: doc.slug, title: doc.title })}>
                    <BookmarkCheck size={13} /> В закладках
                  </button>
                ) : (
                  <button className="mini-link" onClick={() => onBookmark?.({ kind: 'doc', ref: doc.slug, title: doc.title })}>
                    <Bookmark size={13} /> В закладки
                  </button>
                )}
              </div>
            </header>

            {doc.chapters.map((ch, ci) => {
              const key = ch.number || ch.title;
              const open = openChapters.has(key);
              return (
                <section className="kb-chapter" key={ci}>
                  <button
                    className="kb-chapter-head"
                    onClick={() => setOpenChapters(prev => {
                      const next = new Set(prev);
                      next.has(key) ? next.delete(key) : next.add(key);
                      return next;
                    })}
                  >
                    {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    <span>{ch.number ? `Глава ${ch.number}.` : ''} {ch.title}</span>
                    <em>{ch.clauses.length}</em>
                  </button>
                  {open && (
                    <div className="kb-chapter-body">
                      {ch.clauses.map((c, i) => {
                        const cid = `kb-${c.number || (ci + '-' + i)}`;
                        const isTarget = Boolean(targetClause && c.number && String(c.number) === String(targetClause));
                        return (
                          <div className={`kb-clause ${isTarget ? 'is-target' : ''}`} id={cid} key={i}>
                            {c.number && <span className="kb-clause-num">{c.number}</span>}
                            <span className="kb-clause-text">{c.text}</span>
                            <span className="kb-clause-btns">
                              {c.number && (
                                <button
                                  className="kb-copy"
                                  title="Копировать прямую ссылку на пункт"
                                  onClick={async () => { if (await copyDeepLink({ tab: 'kb', doc: doc.slug, clause: c.number })) { setCopied('l-' + cid); setTimeout(() => setCopied(''), 1500); } }}
                                >
                                  {copied === 'l-' + cid ? <Check size={13} /> : <Link2 size={13} />}
                                </button>
                              )}
                              <button
                                className="kb-copy"
                                title="Копировать пункт"
                                onClick={() => copyClause(c.number ? `${c.number}. ${c.text}` : c.text, cid)}
                              >
                                {copied === cid ? <Check size={13} /> : <Copy size={13} />}
                              </button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </article>
        )}

        {/* Empty state */}
        {!hits && !doc && !loading && (
          <div className="kb-empty">
            <Scale size={54} strokeWidth={1.2} />
            <h2>База знаний академии</h2>
            <p>
              Полные тексты правил проекта и внутреннего устава УВД по ЦАО, разобранные на пункты.
              Выберите документ слева или задайте вопрос Атласу AI.
            </p>
            <div className="kb-empty-stats">
              <span><b>{docs.length}</b> документов</span>
              <span><b>{totalClauses}</b> пунктов</span>
              <span><b>2</b> раздела</span>
            </div>
          </div>
        )}

        {loading && !doc && !hits && (
          <div className="kb-loading"><span className="spinner" /> Загрузка базы знаний...</div>
        )}
      </div>
    </div>
  );
}
