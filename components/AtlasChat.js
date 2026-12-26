'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, BrainCircuit, Calculator, Check, ChevronRight, Copy, ExternalLink,
  FileText, Lightbulb, Link2, MessageSquareText, Plus, Radio, Scale, Search, Send,
  ShieldCheck, Sparkles, Timer, Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { copyDeepLink, isSafeHttpUrl } from '@/lib/deepLinks';
import { DetentionTimers, EmotesLibrary, RadioGenerator } from './atlas/DutyToolkit';

const PICKS_KEY = 'auvd_cheat_picks_v1';
const HISTORY_KEY = 'auvd-atlas-history-v3';

const SCOPES = [
  ['all', 'Всё'],
  ['ustav', 'Устав УВД'],
  ['laws', 'Законы (НПА)'],
  ['rules', 'Правила'],
  ['emotes', 'Отыгровки'],
  ['glossary', 'Глоссарий'],
];

const KIND_LABELS = {
  playbook: 'Регламент УВД',
  calc: 'Калькулятор',
  cheatsheet: 'НПА / Шпаргалка',
  clause: 'Точный пункт',
  chapter: 'Глава документа',
  doc: 'Обзор документа',
  glossary: 'Глоссарий',
  hybrid: 'БЗ + НПА',
  search: 'База знаний',
  content: 'Материал академии',
  emote: 'Отыгровка RP',
  slang: 'Сленг RMRP',
  hint: 'Подсказка',
};

const QUICK_CHIPS = [
  'Что такое мг',
  'Порядок задержания',
  'Отыгровка наручников',
  'Миранда',
  'Отыгровка обыска',
  'Территория УВД',
  'УК 37.1 + 61',
  'Должностные статьи УК',
];

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch { return []; }
}

function addToCheatPicks(entry) {
  if (!entry?.id) return false;
  try {
    const cur = JSON.parse(localStorage.getItem(PICKS_KEY) || '[]');
    const list = Array.isArray(cur) ? cur : [];
    if (list.some(p => p.id === entry.id)) return true;
    list.push({
      id: entry.id, doc: entry.doc, number: entry.number,
      title: entry.title, penalty: entry.penalty || '',
    });
    localStorage.setItem(PICKS_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event('auvd-picks-change'));
    return true;
  } catch {
    return false;
  }
}

export default function AtlasChat({
  member,
  onOpenKb,
  onOpenCheat,
  onOpenContent,
  prefill,
  onConsumePrefill,
  initialTool,
  onConsumeTool,
  onToolChange,
}) {
  const [tool, setTool] = useState('chat');
  const [scope, setScope] = useState('all');
  const [q, setQ] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [pickedIds, setPickedIds] = useState(() => new Set());
  const [meta, setMeta] = useState(null);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const wasLoadingRef = useRef(false);

  const focusInput = () => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el || el.disabled) return;
      const active = document.activeElement;
      if (!active || active === document.body || active === el || rootRef.current?.contains(active)) {
        el.focus({ preventScroll: true });
      }
    });
  };

  useEffect(() => {
    setMessages(loadHistory());
    try {
      const p = JSON.parse(localStorage.getItem(PICKS_KEY) || '[]');
      if (Array.isArray(p)) setPickedIds(new Set(p.map(x => x.id)));
    } catch {}
    apiFetch('/api/atlas?meta=1', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { if (j && typeof j.kbDocs === 'number') setMeta(j); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialTool && ['chat', 'emotes', 'radio', 'timer'].includes(initialTool)) {
      setTool(initialTool);
      onConsumeTool?.();
    }
  }, [initialTool, onConsumeTool]);

  useEffect(() => {
    if (prefill && prefill.trim()) {
      const text = prefill.trim();
      setTool('chat');
      onConsumePrefill?.();
      ask(text, 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  useEffect(() => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-40))); } catch {}
    if (listRef.current && tool === 'chat') {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, tool]);

  useEffect(() => {
    if (wasLoadingRef.current && !loading && tool === 'chat') {
      focusInput();
    }
    wasLoadingRef.current = loading;
  }, [loading, tool]);

  const switchTool = next => {
    setTool(next);
    onToolChange?.(next === 'chat' ? '' : next);
  };

  const flashCopy = key => {
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? '' : prev)), 1600);
  };

  const copyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      flashCopy(key);
    } catch {}
  };

  const copyLink = async (params, key) => {
    if (await copyDeepLink(params)) flashCopy(key);
  };

  const handlePick = entry => {
    if (addToCheatPicks(entry)) {
      setPickedIds(prev => new Set(prev).add(entry.id));
    }
  };

  const ask = async (text, forceScope) => {
    const question = (text ?? q).trim();
    if (!question || loading) return;
    if (tool !== 'chat') switchTool('chat');
    if (!member) {
      setMessages(prev => [
        ...prev,
        { role: 'user', text: question },
        { role: 'assistant', text: 'Для запросов к Атласу нужен вход в аккаунт.', sources: [], kind: 'none' },
      ]);
      return;
    }
    const useScope = forceScope || scope;
    setQ('');
    setLoading(true);
    focusInput();
    setMessages(prev => [...prev, { role: 'user', text: question, scope: useScope }]);
    try {
      const res = await apiFetch('/api/atlas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, scope: useScope }),
      });
      const j = await res.json();
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: j.answer || j.error || 'Нет ответа',
        sources: j.sources || [],
        kind: j.kind || 'none',
        templateLabel: j.templateLabel || '',
        template: j.template || '',
        related: j.related || [],
        toolHint: j.toolHint || '',
        calcSummary: j.calcSummary || null,
        question,
      }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Не удалось связаться с Атласом.', sources: [], kind: 'none' }]);
    } finally {
      setLoading(false);
      focusInput();
    }
  };

  const clear = () => {
    if (!confirm('Очистить историю диалога?')) return;
    setMessages([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch {}
  };

  const showWelcome = messages.length === 0;
  const playbooks = meta?.playbooks || [];
  const procPlaybooks = playbooks.filter(p => p.category === 'процессуалка');
  const ustavPlaybooks = playbooks.filter(p => p.category === 'устав');
  const rulesPlaybooks = playbooks.filter(p => p.category === 'правила');

  return (
    <div className="atlas-chat" ref={rootRef}>
      <div className="atlas-head">
        <div className="atlas-avatar"><BrainCircuit size={26} /></div>
        <div className="atlas-head-text">
          <b>ATLAS / ДЕЖУРНЫЙ ПОМОЩНИК УВД ПО ЦАО</b>
          <small><span className="pulse" /> Таганский округ · RMRP</small>
        </div>
        <div className="atlas-head-stats">
          <span><Scale size={13} /> {meta ? `${meta.kbDocs} док. · ${meta.kbClauses} п.` : '—'}</span>
          <span><BookOpen size={13} /> {meta ? `${meta.cheatEntries} ст. НПА` : '—'}</span>
          {meta?.glossaryCount > 0 && <span>{meta.glossaryCount} терминов</span>}
          {meta?.emotesCount > 0 && <span>{meta.emotesCount} отыгровок</span>}
        </div>
        {tool === 'chat' && messages.length > 0 && (
          <button className="ghost-btn atlas-clear" onClick={clear} title="Очистить историю">
            <Trash2 size={14} /> Очистить
          </button>
        )}
      </div>

      <div className="atlas-mode-bar">
        <button type="button" className={tool === 'chat' ? 'is-active' : ''} onClick={() => switchTool('chat')}>
          <MessageSquareText size={14} /> Чат и поиск
        </button>
        <button type="button" className={tool === 'emotes' ? 'is-active' : ''} onClick={() => switchTool('emotes')}>
          <FileText size={14} /> Отыгровки (/me)
        </button>
        <button type="button" className={tool === 'radio' ? 'is-active' : ''} onClick={() => switchTool('radio')}>
          <Radio size={14} /> Доклады и фразы
        </button>
        <button type="button" className={tool === 'timer' ? 'is-active' : ''} onClick={() => switchTool('timer')}>
          <Timer size={14} /> Задержание и арест
        </button>
      </div>

      {tool === 'emotes' && <EmotesLibrary member={member} />}
      {tool === 'radio' && <RadioGenerator member={member} />}
      {tool === 'timer' && <DetentionTimers member={member} />}

      {tool === 'chat' && (
        <>
          <div className="atlas-scope-bar">
            {SCOPES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={scope === id ? 'is-active' : ''}
                onClick={() => setScope(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {showWelcome && (
            <div className="atlas-welcome">
              <div className="atlas-welcome-icon"><ShieldCheck size={30} /></div>
              <h3>Атлас · УВД по ЦАО (Таганский округ)</h3>
              <p>
                Ищет по <b>Уставу УВД по ЦАО</b>, <b>Правилам проекта</b>, <b>30 законам RMRP</b> (УК, КоАП, ПК, ФЗ «О полиции» и др.) и глоссарию.
                Понимает RP-сленг, складывает наказания по нескольким статьям и выдаёт прямые ссылки на пункты и форум.
              </p>
              <div className="atlas-tips">
                <div><Calculator size={15} /><span><b>Калькулятор:</b> «УК 37.1 + 61» или «посчитай 37.1, 68.4»</span></div>
                <div><Scale size={15} /><span><b>Точная статья:</b> «ПК ст. 10», «ЗоП 12», «Устав 12.1»</span></div>
                <div><Lightbulb size={15} /><span><b>По-русски и со сленгом:</b> «что такое мг», «лрп», «отыгровка обыска», «10-55», «каф»</span></div>
              </div>

              {(procPlaybooks.length > 0 || ustavPlaybooks.length > 0) && (
                <div className="atlas-pb-grid">
                  {procPlaybooks.length > 0 && (
                    <div className="atlas-pb-col">
                      <small>ПРОЦЕССУАЛКА (ПК / ФЗ)</small>
                      <div className="atlas-pb-list">
                        {procPlaybooks.map(p => (
                          <button key={p.id} type="button" onClick={() => ask(p.title, 'all')} disabled={loading}>
                            {p.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {ustavPlaybooks.length > 0 && (
                    <div className="atlas-pb-col">
                      <small>УСТАВ УВД ПО ЦАО</small>
                      <div className="atlas-pb-list">
                        {ustavPlaybooks.map(p => (
                          <button key={p.id} type="button" onClick={() => ask(p.title, 'all')} disabled={loading}>
                            {p.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {rulesPlaybooks.length > 0 && (
                    <div className="atlas-pb-col atlas-pb-col--wide">
                      <small>ПРАВИЛА RMRP, ОТЫГРОВКИ И СОБЕСЕДОВАНИЕ</small>
                      <div className="atlas-pb-list">
                        {rulesPlaybooks.map(p => (
                          <button key={p.id} type="button" onClick={() => ask(p.title, 'all')} disabled={loading}>
                            {p.title}
                          </button>
                        ))}
                        <button type="button" onClick={() => switchTool('emotes')}>
                          Открыть все отыгровки (/me) →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="atlas-messages" ref={listRef}>
            {messages.map((m, i) => (
              <div key={i} className={`atlas-msg ${m.role}`}>
                {m.role === 'assistant' && <div className="atlas-msg-avatar"><BrainCircuit size={16} /></div>}
                <div className="atlas-msg-body">
                  {m.role === 'assistant' && KIND_LABELS[m.kind] && (
                    <span className={`atlas-kind atlas-kind--${m.kind}`}>
                      <Sparkles size={11} /> {KIND_LABELS[m.kind]}
                    </span>
                  )}

                  {m.role === 'assistant' && m.calcSummary && (
                    <div className="atlas-calc-pills">
                      {m.calcSummary.years && <span>Срок: <b>{m.calcSummary.years}</b></span>}
                      {m.calcSummary.days && <span>Арест: <b>{m.calcSummary.days}</b></span>}
                      {m.calcSummary.fines && <span>Штраф: <b>{m.calcSummary.fines}</b></span>}
                      {m.calcSummary.maxStars > 0 && <span>Розыск: <b>{'★'.repeat(Math.min(m.calcSummary.maxStars, 6))}</b></span>}
                      {m.calcSummary.vu && <span className="is-warn"><b>Лишение ВУ</b></span>}
                    </div>
                  )}

                  <div className="atlas-msg-text">{m.text}</div>

                  {m.role === 'assistant' && m.template && (
                    <div className="atlas-template-box">
                      <div className="atlas-template-head">
                        <span>{m.templateLabel || 'Готовый шаблон'}</span>
                        <button className="btn-mini" onClick={() => copyText(m.template, `tpl-${i}`)}>
                          {copiedKey === `tpl-${i}` ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Копировать</>}
                        </button>
                      </div>
                      <div className="atlas-template-text">{m.template}</div>
                    </div>
                  )}

                  {m.role === 'assistant' && m.toolHint && (
                    <div style={{ marginTop: 8 }}>
                      <button className="btn-mini" onClick={() => switchTool(m.toolHint)}>
                        {m.toolHint === 'timer'
                          ? <><Timer size={12} /> Открыть чеклисты и таймеры</>
                          : m.toolHint === 'emotes'
                            ? <><FileText size={12} /> Открыть все отыгровки (/me)</>
                            : <><Radio size={12} /> Открыть генератор докладов</>}
                      </button>
                    </div>
                  )}

                  {m.role === 'assistant' && m.sources?.length > 0 && (
                    <div className="atlas-sources">
                      <div className="atlas-sources-label">Источники и прямые ссылки</div>
                      {m.sources.map((s, si) => {
                        const isPicked = s.cheatId && pickedIds.has(s.cheatId);
                        return (
                          <div className="atlas-source" key={si}>
                            <div className="atlas-source-top">
                              {s.clause
                                ? <span className="atlas-source-num">п. {s.clause}</span>
                                : s.kind === 'cheatsheet'
                                  ? <span className="atlas-source-num">{s.doc || 'НПА'}</span>
                                  : <BookOpen size={13} />}
                              <span className="atlas-source-doc">{s.title}</span>
                              {s.chapter && <span className="atlas-source-chapter">{s.chapter}</span>}
                              {s.penalty && <span className="atlas-source-pen">{s.penalty}</span>}
                              {s.slug && onOpenKb && (
                                <button className="mini-link" onClick={() => onOpenKb(s.slug, s.clause)}>
                                  Открыть <ChevronRight size={13} />
                                </button>
                              )}
                              {s.kind === 'cheatsheet' && onOpenCheat && (
                                <button className="mini-link" onClick={() => onOpenCheat(s.cheatId)}>
                                  Шпаргалка <ChevronRight size={13} />
                                </button>
                              )}
                              {s.kind === 'cheatsheet' && s.penalty && s.entry && (
                                <button className={`mini-link ${isPicked ? 'is-saved' : ''}`} onClick={() => handlePick(s.entry)}>
                                  {isPicked ? <><Check size={12} /> В подборке</> : <><Plus size={12} /> В подборку</>}
                                </button>
                              )}
                              {s.kind === 'content' && s.contentId && onOpenContent && (
                                <button className="mini-link" onClick={() => onOpenContent(s.contentId, s.contentType)}>
                                  Открыть <ChevronRight size={13} />
                                </button>
                              )}
                              {isSafeHttpUrl(s.url) && (
                                <a className="mini-link" href={s.url} target="_blank" rel="noreferrer">
                                  Форум <ExternalLink size={12} />
                                </a>
                              )}
                            </div>
                            {s.text && <p className="atlas-source-text">{s.text}</p>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {m.role === 'assistant' && m.related?.length > 0 && (
                    <div className="atlas-related">
                      {m.related.map(rq => (
                        <button key={rq} type="button" onClick={() => ask(rq, 'all')} disabled={loading}>
                          {rq}
                        </button>
                      ))}
                    </div>
                  )}

                  {m.role === 'assistant' && m.kind === 'none' && (
                    <div className="atlas-nosource">
                      <Search size={14} /> В базе знаний нет точного ответа — вопрос записан для инструкторов.
                    </div>
                  )}

                  {m.role === 'assistant' && (
                    <div className="atlas-msg-actions">
                      <button className="mini-link" onClick={() => copyText(m.text, `msg-${i}`)}>
                        {copiedKey === `msg-${i}` ? <Check size={13} /> : <Copy size={13} />} Копировать
                      </button>
                      {m.question && (
                        <button className="mini-link" onClick={() => copyLink({ tab: 'atlas', q: m.question }, `lnk-${i}`)}>
                          {copiedKey === `lnk-${i}` ? <Check size={13} /> : <Link2 size={13} />} Ссылка
                        </button>
                      )}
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
            {QUICK_CHIPS.slice(0, 6).map(s => (
              <button key={s} onClick={() => ask(s, 'all')} disabled={loading}>{s}</button>
            ))}
          </div>

          <form className="atlas-input" onSubmit={e => { e.preventDefault(); ask(); }}>
            <input
              ref={inputRef}
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Например: «что такое мг», «отыгровка наручников», «УК 37.1 + 61», «миранда»..."
              aria-busy={loading}
            />
            <button
              type="submit"
              onMouseDown={e => e.preventDefault()}
              disabled={loading || !q.trim()}
              aria-label="Отправить"
            >
              <Send size={19} />
            </button>
          </form>
          {!member && <p className="atlas-login-hint">Для запросов к Атласу нужен вход в аккаунт.</p>}
        </>
      )}
    </div>
  );
}
