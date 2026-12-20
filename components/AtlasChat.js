'use client';

import { apiFetch } from '@/lib/basePath';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BrainCircuit, Send, Sparkles, BookOpen, Copy, Check, Trash2, ChevronRight,
  ExternalLink, Clock, MessageSquareText, Search, Scale, Lightbulb,
} from 'lucide-react';

const SUGGESTIONS = [
  'Что такое MG?',
  'Статья 1.3 правил проекта',
  'Правила войны за КрАЗ',
  'За что дают Demorgan?',
  'Как работает код 3?',
  'Пункт 4.10 правил ограблений и поставок',
];

const HISTORY_KEY = 'auvd-atlas-history-v2';

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch { return []; }
}

export default function AtlasChat({ member, onOpenKb, onOpenCheat, prefill, onConsumePrefill }) {
  const [q, setQ] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(-1);
  const [stats, setStats] = useState({ docs: 0, clauses: 0 });
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setMessages(loadHistory());
    apiFetch('/api/kb', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        const docs = j.documents || [];
        setStats({ docs: docs.length, clauses: docs.reduce((s, d) => s + (d.clauses || 0), 0) });
      })
      .catch(() => {});
  }, []);

  // prefill from global search / other components -> ask immediately
  useEffect(() => {
    if (prefill && prefill.trim()) {
      const text = prefill.trim();
      onConsumePrefill?.();
      ask(text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-40))); } catch {}
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const ask = async (text) => {
    const question = (text ?? q).trim();
    if (!question || loading) return;
    if (!member) {
      setMessages(prev => [...prev, { role: 'user', text: question }, { role: 'assistant', text: 'Для запросов нужен вход в аккаунт.', sources: [], kind: 'none' }]);
      return;
    }
    setQ('');
    setLoading(true);
    setMessages(prev => [...prev, { role: 'user', text: question }]);
    try {
      const res = await apiFetch('/api/atlas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const j = await res.json();
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: j.answer || j.error || 'Нет ответа',
        sources: j.sources || [],
        kind: j.kind || 'none',
        question,
      }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Не удалось связаться с Атласом.', sources: [], kind: 'none' }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const clear = () => {
    if (!confirm('Очистить историю диалога?')) return;
    setMessages([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch {}
  };

  const copy = async (text, i) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
      setTimeout(() => setCopied(-1), 1500);
    } catch {}
  };

  const showWelcome = messages.length === 0;

  return (
    <div className="atlas-chat">
      <div className="atlas-head">
        <div className="atlas-avatar"><BrainCircuit size={26} /></div>
        <div className="atlas-head-text">
          <b>ATLAS / ASSISTANT</b>
          <small><span className="pulse" /> На связи · база знаний академии</small>
        </div>
        <div className="atlas-head-stats">
          <span><Scale size={13} /> {stats.docs || '—'} документов</span>
          <span><BookOpen size={13} /> {stats.clauses || '—'} пунктов</span>
        </div>
        {messages.length > 0 && (
          <button className="ghost-btn atlas-clear" onClick={clear} title="Очистить историю">
            <Trash2 size={14} /> Очистить
          </button>
        )}
      </div>

      {showWelcome && (
        <div className="atlas-welcome">
          <div className="atlas-welcome-icon"><Sparkles size={30} /></div>
          <h3>Здравствуйте! Я Атлас — учебный помощник Академии УВД.</h3>
          <p>
            Отвечаю по полным текстам правил проекта и внутреннему уставу УВД по ЦАО.
            Спрашивайте термины, конкретные пункты («статья 1.3», «п. 4.10») или ситуации —
            я приведу точную цитату и ссылку на пункт.
          </p>
          <div className="atlas-tips">
            <div><Lightbulb size={15} /><span><b>Точный пункт:</b> «статья 1.3 правил проекта»</span></div>
            <div><Lightbulb size={15} /><span><b>Термин:</b> «что такое MG»</span></div>
            <div><Lightbulb size={15} /><span><b>Ситуация:</b> «можно ли стрелять из машины на поставке»</span></div>
          </div>
        </div>
      )}

      <div className="atlas-messages" ref={listRef}>
        {messages.map((m, i) => (
          <div key={i} className={`atlas-msg ${m.role}`}>
            {m.role === 'assistant' && <div className="atlas-msg-avatar"><BrainCircuit size={16} /></div>}
            <div className="atlas-msg-body">
              <div className="atlas-msg-text">{m.text}</div>

              {m.role === 'assistant' && m.sources?.length > 0 && (
                <div className="atlas-sources">
                  <div className="atlas-sources-label">Источники</div>
                  {m.sources.map((s, si) => (
                    <div className="atlas-source" key={si}>
                      <div className="atlas-source-top">
                        {s.clause ? <span className="atlas-source-num">п. {s.clause}</span> : s.kind === 'cheatsheet' ? <span className="atlas-source-num">{s.doc || 'НПА'}</span> : <BookOpen size={13} />}
                        <span className="atlas-source-doc">{s.title}</span>
                        {s.chapter && <span className="atlas-source-chapter">{s.chapter}</span>}
                        {s.penalty && <span className="atlas-source-chapter">{s.penalty}</span>}
                        {s.slug && onOpenKb && (
                          <button className="mini-link" onClick={() => onOpenKb(s.slug, s.clause)}>
                            Открыть <ChevronRight size={13} />
                          </button>
                        )}
                        {s.kind === 'cheatsheet' && onOpenCheat && (
                          <button className="mini-link" onClick={onOpenCheat}>
                            Шпаргалка <ChevronRight size={13} />
                          </button>
                        )}
                        {s.url && (
                          <a className="mini-link" href={s.url} target="_blank" rel="noreferrer">
                            Форум <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      {s.text && <p className="atlas-source-text">{s.text}</p>}
                    </div>
                  ))}
                </div>
              )}

              {m.role === 'assistant' && m.kind === 'none' && (
                <div className="atlas-nosource">
                  <Search size={14} /> В базе знаний нет точного ответа — уточните вопрос или откройте документы.
                </div>
              )}

              {m.role === 'assistant' && (
                <div className="atlas-msg-actions">
                  <button className="mini-link" onClick={() => copy(m.text, i)}>
                    {copied === i ? <Check size={13} /> : <Copy size={13} />} Копировать
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="atlas-msg assistant">
            <div className="atlas-msg-avatar"><BrainCircuit size={16} /></div>
            <div className="atlas-msg-body">
              <div className="atlas-typing"><span /><span /><span /></div>
            </div>
          </div>
        )}
      </div>

      <div className="atlas-suggestions-row">
        {SUGGESTIONS.slice(0, 4).map(s => (
          <button key={s} onClick={() => ask(s)} disabled={loading}>{s}</button>
        ))}
      </div>

      <form
        className="atlas-input"
        onSubmit={e => { e.preventDefault(); ask(); }}
      >
        <input
          ref={inputRef}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Спросите про термин, пункт правил или ситуацию..."
          disabled={loading}
        />
        <button type="submit" disabled={loading || !q.trim()} aria-label="Отправить">
          <Send size={19} />
        </button>
      </form>
      {!member && <p className="atlas-login-hint">Для запросов к Атласу нужен вход в аккаунт.</p>}
    </div>
  );
}
