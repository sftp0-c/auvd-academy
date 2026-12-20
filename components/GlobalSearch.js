'use client';

import { apiFetch } from '@/lib/basePath';

import { useEffect, useRef, useState } from 'react';
import { Search, X, BookOpen, BookMarked, Scale, FileText, BrainCircuit, ClipboardCheck, ChevronRight, CornerDownLeft } from 'lucide-react';

const KIND_ICON = {
  clause: Scale,
  doc: BookOpen,
  term: BrainCircuit,
  content: FileText,
  cheat: BookMarked,
};

const KIND_LABEL = {
  clause: 'Пункт правил',
  doc: 'Документ',
  term: 'Термин',
  content: 'Материал',
  cheat: 'Шпаргалка НПА',
};

export default function GlobalSearch({ open, onClose, onOpenKb, onOpenCheat, onOpenTerm, onOpenContent, onOpenExam }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQ('');
      setResults([]);
      setSel(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const query = q.trim();
    if (query.length < 2) { setResults([]); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await apiFetch(`/api/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
        const j = await r.json();
        setResults(j.results || []);
        setSel(0);
      } catch { setResults([]); }
      finally { setLoading(false); }
    }, 220);
    return () => clearTimeout(t);
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
      if (e.key === 'Enter' && results[sel]) { e.preventDefault(); pick(results[sel]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pick = r => {
    onClose();
    if (r.kind === 'clause' || r.kind === 'doc') {
      onOpenKb?.(r.meta?.slug, r.meta?.clause);
    } else if (r.kind === 'cheat') {
      onOpenCheat?.(r.meta?.id);
    } else if (r.kind === 'term') {
      onOpenTerm?.(r.meta?.question);
    } else if (r.kind === 'content') {
      if (r.meta?.type === 'exam') onOpenExam?.(r.meta.id);
      else onOpenContent?.(r.meta?.id, r.meta?.type);
    }
  };

  if (!open) return null;

  return (
    <div className="gs-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="gs-panel" role="dialog" aria-modal="true" aria-label="Глобальный поиск">
        <div className="gs-input-row">
          <Search size={19} />
          <input
            ref={inputRef}
            className="gs-input"
            placeholder="Поиск по правилам, УК/КоАП/ПК, терминам, лекциям..."
            value={q}
            onChange={e => setQ(e.target.value)}
          />
          <button className="gs-close" onClick={onClose} aria-label="Закрыть"><X size={17} /></button>
        </div>

        <div className="gs-body">
          {q.trim().length < 2 && (
            <div className="gs-hint">
              <div><CornerDownLeft size={13} /> Введите минимум 2 символа. Например: <b>УК 37.1</b>, <b>MG</b>, <b>поставка</b>, <b>устав 12.1</b></div>
              <div className="gs-shortcuts"><kbd>↑</kbd><kbd>↓</kbd> — выбор <kbd>Enter</kbd> — открыть <kbd>Esc</kbd> — закрыть</div>
            </div>
          )}

          {loading && <div className="gs-loading"><span className="spinner" /></div>}

          {!loading && results.length > 0 && (
            <div className="gs-results">
              {results.map((r, i) => {
                const Icon = KIND_ICON[r.kind] || FileText;
                return (
                  <button
                    key={i}
                    className={`gs-result ${i === sel ? 'is-sel' : ''}`}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => pick(r)}
                  >
                    <span className="gs-result-icon"><Icon size={16} /></span>
                    <span className="gs-result-body">
                      <span className="gs-result-title">{r.title}</span>
                      <span className="gs-result-text">{r.text}</span>
                    </span>
                    <span className="gs-result-kind">{KIND_LABEL[r.kind] || ''}</span>
                    <ChevronRight size={15} className="gs-result-arrow" />
                  </button>
                );
              })}
            </div>
          )}

          {!loading && q.trim().length >= 2 && results.length === 0 && (
            <div className="gs-empty">Ничего не найдено по запросу «{q}».</div>
          )}
        </div>
      </div>
    </div>
  );
}
