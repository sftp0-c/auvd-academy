'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bell, BellOff, Check, Copy, FileText, Pause, Play, Radio, RefreshCw, RotateCcw,
  Scale, Search, ShieldAlert, ShieldCheck, Timer, Volume2,
} from 'lucide-react';
import { EMOTES, EMOTE_CATEGORIES, renderEmoteText } from '@/lib/emotes';
import { fmtRange, sumPenalties } from '@/lib/penalty';

const PROFILE_KEY = 'auvd-atlas-radio-profile-v1';
const TIMERS_KEY = 'auvd-atlas-timers-v1';
const TIMER_SOUND_KEY = 'auvd-atlas-timer-sound-v1';
const CHECKLIST_KEY = 'auvd-atlas-detention-check-v1';
const ARREST_CHECKLIST_KEY = 'auvd-atlas-arrest-check-v1';
const PICKS_KEY = 'auvd_cheat_picks_v1';

function playSoftBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    setTimeout(() => { try { ctx.close(); } catch {} }, 600);
  } catch {}
}

function readPicks() {
  try {
    const arr = JSON.parse(localStorage.getItem(PICKS_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function buildProtocolLine(picks, who) {
  if (!picks.length) {
    return `УК РФ: ст. [указать статьи] | Срок: [указать срок] | Оформил: УВД по ЦАО, ${who}`;
  }
  const byDoc = new Map();
  for (const e of picks) {
    if (!byDoc.has(e.doc)) byDoc.set(e.doc, []);
    byDoc.get(e.doc).push(e.number);
  }
  const arts = [...byDoc.entries()].map(([d, nums]) => `${d} РФ ст. ${nums.join(', ')}`).join('; ');
  const totals = sumPenalties(picks);
  const parts = [];
  const y = fmtRange(totals.years, 'г.');
  const d = fmtRange(totals.days, 'сут.');
  const f = fmtRange(totals.fines, '₽');
  if (y) parts.push(`Срок: ${y}`);
  if (d) parts.push(`Арест: ${d}`);
  if (f) parts.push(`Штраф: ${f}`);
  if (totals.maxStars > 0) parts.push('★'.repeat(Math.min(totals.maxStars, 6)));
  if (totals.vu > 0) parts.push('Лишение ВУ');
  return `${arts} | ${parts.length ? parts.join(' · ') : 'см. статьи'} | Оформил: УВД по ЦАО, ${who}`;
}

function restoreTimersFromStorage() {
  try {
    const saved = JSON.parse(localStorage.getItem(TIMERS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      const now = Date.now();
      const restored = { ...DEFAULT_TIMERS };
      for (const k of Object.keys(DEFAULT_TIMERS)) {
        if (saved[k]) {
          const t = { ...DEFAULT_TIMERS[k], ...saved[k] };
          if (t.running && t.updatedAt) {
            const elapsed = Math.floor((now - t.updatedAt) / 1000);
            t.left = Math.max(0, t.left - elapsed);
            t.updatedAt = now;
            if (t.left === 0) t.running = false;
          }
          restored[k] = t;
        }
      }
      return restored;
    }
  } catch {}
  return DEFAULT_TIMERS;
}

const TEN_CODES = [
  ['Код 0', 'Общая тревога, огневая поддержка + 10-20'],
  ['Код 1', 'Штатная (нормальная) обстановка'],
  ['Код 2', 'Подозрительное лицо/объект (наблюдение)'],
  ['Код 3', 'Проникновение, нападение, стрельба (сбор резерва)'],
  ['Код 4', 'ЧС (только Начальник УВД / заместители)'],
  ['10-0', 'Отмена'],
  ['10-1', 'Сбор патрулей'],
  ['10-2', 'Радиообмен прекращён'],
  ['10-3', 'Радиомолчание'],
  ['10-4', 'Принято / так точно'],
  ['10-5', 'Повторите сообщение'],
  ['10-6', 'Занят'],
  ['10-20', 'Текущее местоположение'],
  ['10-55', 'Остановка ТС (ПК ст. 56–57)'],
  ['10-66', 'Остановка повышенного риска'],
];

const POSTS = ['КПП-1', 'КПП-2', 'Дежурная часть', 'Вход УВД', 'КПЗ', 'Холл'];

export function RadioGenerator({ member }) {
  const defaultRank = member?.rank || 'Рядовой';
  const defaultName = (member?.characterName || member?.name || 'Фамилия').split(/\s+/).slice(-1)[0];

  const [mode, setMode] = useState('post');
  const [rank, setRank] = useState(defaultRank);
  const [surname, setSurname] = useState(defaultName);
  const [post, setPost] = useState('КПП-1');
  const [action, setAction] = useState('принял');
  const [crew, setCrew] = useState('1');
  const [code, setCode] = useState('1');
  const [route, setRoute] = useState('ЦАО');
  const [location, setLocation] = useState('Малая Ордынка');
  const [carDesc, setCarDesc] = useState('чёрного автомобиля');
  const [articles, setArticles] = useState('УК РФ ст. 37.1, 61');
  const [term, setTerm] = useState('10 лет');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (saved?.rank) setRank(saved.rank);
      if (saved?.surname) setSurname(saved.surname);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ rank, surname })); } catch {}
  }, [rank, surname]);

  const who = `${rank} ${surname}`.trim();
  let output = '';
  let refLabel = '';

  if (mode === 'post') {
    output = `Докладывает: ${who} | Пост ${post} ${action} | Состав ${crew} | Код ${code} | Доклад окончен.`;
    refLabel = 'Устав УВД по ЦАО, п. 29.1';
  } else if (mode === 'patrol') {
    const actMap = { принял: 'заступил в патруль', состояние: 'продолжаю патруль', сдал: 'завершил патруль' };
    output = `Докладывает: ${who} | ${actMap[action] || action} (${route}) | Состав ${crew} | Код ${code} | Доклад окончен.`;
    refLabel = 'Устав УВД по ЦАО, гл. 7 и 10';
  } else if (mode === 'alert') {
    output = `Внимание! Докладывает: ${who} | 10-20: ${location} | Код ${code === '0' ? '0 — запрашиваю огневую поддержку!' : `${code}!`} | Состав ${crew}.`;
    refLabel = 'Устав УВД по ЦАО, гл. 7';
  } else if (mode === 'megaphone') {
    output = `Водитель ${carDesc}! Говорит УВД по ЦАО! Примите крайнее правое положение, остановитесь у обочины и заглушите двигатель! В случае игнорирования будут применены спецсредства!`;
    refLabel = 'ПК РФ, ст. 57.1 (3 требования в рупор)';
  } else if (mode === 'miranda') {
    output = 'Вы имеете право не свидетельствовать против себя самого. Вы имеете право на один телефонный звонок длительностью до двух минут, а также право самостоятельно вызвать адвоката, требовать его присутствия и провести с ним конфиденциальную беседу до пяти минут в помещении КПЗ. Ваши права вам ясны?';
    refLabel = 'ПК РФ, ст. 8.1 и 8.4';
  } else if (mode === 'arrest') {
    output = `${articles} | Арест: ${term} | Оформил: УВД по ЦАО, ${who}`;
    refLabel = 'ПК РФ, ст. 18.3 (личное дело)';
  }

  const copyOut = async () => {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const modes = [
    ['post', 'Пост (п. 29.1)'],
    ['patrol', 'Патруль'],
    ['alert', 'Код / Тревога'],
    ['megaphone', 'Мегафон (10-55)'],
    ['miranda', 'Миранда (ПК 8)'],
    ['arrest', 'Личное дело (ПК 18)'],
  ];

  return (
    <div className="atlas-tool">
      <div className="atlas-tool-tabs">
        {modes.map(([id, label]) => (
          <button key={id} type="button" className={mode === id ? 'is-active' : ''} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="atlas-tool-grid">
        {['post', 'patrol', 'alert', 'arrest'].includes(mode) && (
          <>
            <label className="field">Звание<input value={rank} onChange={e => setRank(e.target.value)} /></label>
            <label className="field">Фамилия<input value={surname} onChange={e => setSurname(e.target.value)} /></label>
          </>
        )}

        {mode === 'post' && (
          <>
            <label className="field">Пост
              <input list="auvd-posts" value={post} onChange={e => setPost(e.target.value)} />
              <datalist id="auvd-posts">{POSTS.map(p => <option key={p} value={p} />)}</datalist>
            </label>
            <label className="field">Статус
              <select value={action} onChange={e => setAction(e.target.value)}>
                <option value="принял">принял</option>
                <option value="состояние стабильное">состояние</option>
                <option value="сдал">сдал</option>
              </select>
            </label>
          </>
        )}

        {mode === 'patrol' && (
          <>
            <label className="field">Маршрут / район<input value={route} onChange={e => setRoute(e.target.value)} /></label>
            <label className="field">Статус
              <select value={action} onChange={e => setAction(e.target.value)}>
                <option value="принял">Заступил в патруль</option>
                <option value="состояние">Продолжаю патруль</option>
                <option value="сдал">Завершил патруль</option>
              </select>
            </label>
          </>
        )}

        {mode === 'alert' && (
          <label className="field" style={{ gridColumn: '1 / -1' }}>
            Местоположение (10-20)<input value={location} onChange={e => setLocation(e.target.value)} />
          </label>
        )}

        {['post', 'patrol', 'alert'].includes(mode) && (
          <>
            <label className="field">Состав (чел.)<input type="number" min="1" max="20" value={crew} onChange={e => setCrew(e.target.value)} /></label>
            <label className="field">Код обстановки
              <select value={code} onChange={e => setCode(e.target.value)}>
                <option value="1">Код 1 — штатно</option>
                <option value="2">Код 2 — подозрительно</option>
                <option value="3">Код 3 — нападение / стрельба</option>
                {mode === 'alert' && <option value="0">Код 0 — огневая поддержка</option>}
                {mode === 'alert' && <option value="4">Код 4 — ЧС (только рук-во)</option>}
              </select>
            </label>
          </>
        )}

        {mode === 'megaphone' && (
          <label className="field" style={{ gridColumn: '1 / -1' }}>
            Описание авто (в род. падеже)
            <input value={carDesc} onChange={e => setCarDesc(e.target.value)} placeholder="чёрного BMW / белого седана" />
          </label>
        )}

        {mode === 'arrest' && (
          <>
            <label className="field">Статьи (с кодексом)<input value={articles} onChange={e => setArticles(e.target.value)} /></label>
            <label className="field">Срок / санкция<input value={term} onChange={e => setTerm(e.target.value)} /></label>
          </>
        )}
      </div>

      <div className="atlas-template-box">
        <div className="atlas-template-head">
          <span>{mode === 'megaphone' ? <Volume2 size={13} /> : <Radio size={13} />} {refLabel}</span>
          <button type="button" className="btn-mini" onClick={copyOut}>
            {copied ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Копировать</>}
          </button>
        </div>
        <div className="atlas-template-text">{output}</div>
      </div>

      <div className="atlas-codes-ref">
        <b>Коды и тен-коды (памятка)</b>
        <div className="atlas-codes-grid">
          {TEN_CODES.map(([k, v]) => (
            <div key={k} className="atlas-code-item"><b>{k}</b><span>{v}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_TIMERS = {
  main: { label: 'Задержание (ПО)', ref: 'ПК ст. 6.1', total: 60 * 60, left: 60 * 60, running: false, updatedAt: 0 },
  prelim: { label: 'Предварительное', ref: 'ПК ст. 6.3', total: 15 * 60, left: 15 * 60, running: false, updatedAt: 0 },
  lawyer: { label: 'Беседа с адвокатом', ref: 'ПК ст. 9.4', total: 5 * 60, left: 5 * 60, running: false, updatedAt: 0 },
  call: { label: 'Телефонный звонок', ref: 'ПК ст. 9.3', total: 2 * 60, left: 2 * 60, running: false, updatedAt: 0 },
  govReply: { label: 'Ответ СК / Прокуратуры', ref: 'ПК ст. 10.3', total: 5 * 60, left: 5 * 60, running: false, updatedAt: 0 },
  govArrive: { label: 'Приезд СК / Прокуратуры', ref: 'ПК ст. 10.3', total: 10 * 60, left: 10 * 60, running: false, updatedAt: 0 },
};

const DETENTION_STEPS = [
  'Применены спецсредства (ЭШУ / наручники / дубинка при необходимости)',
  'Показано удостоверение, названы должность, звание, фамилия (засекреченные — жетон и позывной)',
  'Оглашён перечень инкриминируемых статей',
  'Проведён личный обыск (оружие с лицензией не изымать — ПК ст. 19.2)',
  'Задержанный доставлен в отдел / КПЗ',
  'По требованию оглашены и реализованы права (звонок 2 мин — ПК 9.3, адвокат 5 мин — ПК 9.4)',
];

const ARREST_STEPS = [
  'Установлен факт вины; статья предусматривает лишение свободы (ПК ст. 18.1)',
  'Выполнены все пункты задержания, права реализованы до перехода к аресту (ПК ст. 8.2, 10.1)',
  'Уведомлены арестуемый и иные субъекты: названы статьи и кратко описана причина (ПК ст. 18.2 п. 1)',
  'Проведён повторный личный обыск и изъят нелегал (оружие с лицензией не изымать — ПК ст. 18.2 п. 2, 19.2)',
  'Заполнено личное дело (протокол): указаны статьи/части с указанием Кодекса (ПК ст. 18.3)',
  'Произведён арест на установленный срок и помещение в камеру КПЗ (ПК ст. 18.2 п. 3)',
];

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function saveTimersAndNotify(next) {
  try {
    localStorage.setItem(TIMERS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('auvd-timers-change', { detail: { source: 'toolkit' } }));
  } catch {}
}

export function DetentionTimers({ member } = {}) {
  const [timers, setTimers] = useState(DEFAULT_TIMERS);
  const [checks, setChecks] = useState({});
  const [arrestChecks, setArrestChecks] = useState({});
  const [soundOn, setSoundOn] = useState(true);
  const [picks, setPicks] = useState([]);
  const [copiedProto, setCopiedProto] = useState(false);
  const [profileWho, setProfileWho] = useState('[звание Фамилия]');

  useEffect(() => {
    setTimers(restoreTimersFromStorage());
    setPicks(readPicks());
    try {
      const c = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || 'null');
      if (c && typeof c === 'object') setChecks(c);
    } catch {}
    try {
      const ac = JSON.parse(localStorage.getItem(ARREST_CHECKLIST_KEY) || 'null');
      if (ac && typeof ac === 'object') setArrestChecks(ac);
    } catch {}
    try {
      const snd = localStorage.getItem(TIMER_SOUND_KEY);
      if (snd === '0') setSoundOn(false);
    } catch {}
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      const rank = saved?.rank || member?.rank || 'Рядовой';
      const surname = saved?.surname || (member?.characterName || member?.name || 'Фамилия').split(/\s+/).slice(-1)[0];
      setProfileWho(`${rank} ${surname}`.trim());
    } catch {}

    const onTimersSync = e => {
      if (e?.detail?.source === 'toolkit') return;
      setTimers(restoreTimersFromStorage());
    };
    const onStorage = e => {
      if (!e.key || e.key === TIMERS_KEY) setTimers(restoreTimersFromStorage());
      if (!e.key || e.key === PICKS_KEY) setPicks(readPicks());
    };
    const onPicks = () => setPicks(readPicks());
    window.addEventListener('auvd-timers-change', onTimersSync);
    window.addEventListener('auvd-picks-change', onPicks);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('auvd-timers-change', onTimersSync);
      window.removeEventListener('auvd-picks-change', onPicks);
      window.removeEventListener('storage', onStorage);
    };
  }, [member]);

  useEffect(() => {
    try { localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checks)); } catch {}
  }, [checks]);

  useEffect(() => {
    try { localStorage.setItem(ARREST_CHECKLIST_KEY, JSON.stringify(arrestChecks)); } catch {}
  }, [arrestChecks]);

  const anyRunning = Object.values(timers).some(t => t.running);

  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(() => {
      const now = Date.now();
      let expiredNow = false;
      setTimers(prev => {
        let changed = false;
        const next = { ...prev };
        for (const [k, t] of Object.entries(prev)) {
          if (!t.running) continue;
          const elapsed = Math.floor((now - (t.updatedAt || now)) / 1000);
          if (elapsed <= 0) continue;
          changed = true;
          const left = Math.max(0, t.left - elapsed);
          if (left === 0 && t.left > 0) expiredNow = true;
          next[k] = { ...t, left, updatedAt: now, running: left > 0 };
        }
        if (changed) {
          try { localStorage.setItem(TIMERS_KEY, JSON.stringify(next)); } catch {}
        }
        return changed ? next : prev;
      });
      if (expiredNow && soundOn) playSoftBeep();
    }, 500);
    return () => clearInterval(id);
  }, [anyRunning, soundOn]);

  const toggle = key => {
    const now = Date.now();
    setTimers(prev => {
      const t = prev[key];
      if (!t || t.left <= 0) return prev;
      const elapsed = t.running && t.updatedAt ? Math.floor((now - t.updatedAt) / 1000) : 0;
      const left = Math.max(0, t.left - Math.max(0, elapsed));
      const next = { ...prev, [key]: { ...t, left, running: !t.running && left > 0, updatedAt: now } };
      saveTimersAndNotify(next);
      return next;
    });
  };

  const reset = key => {
    setTimers(prev => {
      const next = { ...prev, [key]: { ...prev[key], left: prev[key].total, running: false, updatedAt: 0 } };
      saveTimersAndNotify(next);
      return next;
    });
  };

  const toggleSound = () => {
    setSoundOn(prev => {
      const next = !prev;
      try { localStorage.setItem(TIMER_SOUND_KEY, next ? '1' : '0'); } catch {}
      return next;
    });
  };

  const detDone = DETENTION_STEPS.filter((_, i) => Boolean(checks[i])).length;
  const arrDone = ARREST_STEPS.filter((_, i) => Boolean(arrestChecks[i])).length;

  const waitRunning = timers.lawyer.running || timers.govReply.running || timers.govArrive.running;
  const mainStarted = timers.main.left < timers.main.total && timers.main.left > 0;
  const shouldSuggestPause = waitRunning && timers.main.running;
  const shouldSuggestResume = !waitRunning && mainStarted && !timers.main.running;

  const protocolLine = useMemo(() => buildProtocolLine(picks, profileWho), [picks, profileWho]);

  const copyProtocol = async () => {
    try {
      await navigator.clipboard.writeText(protocolLine);
      setCopiedProto(true);
      setTimeout(() => setCopiedProto(false), 1600);
    } catch {}
  };

  return (
    <div className="atlas-tool">
      <div className="atlas-timer-topbar">
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          Таймеры сохраняются при переключении вкладок. По <b>ПК ст. 14.2</b> время задержания ставится на паузу на время допроса, ожидания адвоката или руководства.
        </p>
        <button
          type="button"
          className="btn-mini"
          onClick={toggleSound}
          title={soundOn ? 'Выключить сигнал по окончании таймера' : 'Включить сигнал по окончании таймера'}
        >
          {soundOn ? <><Bell size={12} /> Звук вкл</> : <><BellOff size={12} /> Звук выкл</>}
        </button>
      </div>

      {shouldSuggestPause && (
        <div className="atlas-pause-hint">
          <span>Идёт ожидание адвоката / СК / прокуратуры — по <b>ПК ст. 14.2</b> основной таймер можно поставить на паузу.</span>
          <button type="button" className="btn-mini" onClick={() => toggle('main')}>
            <Pause size={12} /> Пауза 60:00
          </button>
        </div>
      )}
      {shouldSuggestResume && (
        <div className="atlas-pause-hint">
          <span>Таймер задержания на паузе ({fmtClock(timers.main.left)}).</span>
          <button type="button" className="btn-mini" onClick={() => toggle('main')}>
            <Play size={12} /> Возобновить 60:00
          </button>
        </div>
      )}

      <div className="atlas-timers-grid">
        {Object.entries(timers).map(([k, t]) => {
          const pct = Math.max(0, Math.min(100, (t.left / t.total) * 100));
          const warn = t.left > 0 && t.left <= 60;
          const expired = t.left === 0;
          return (
            <div key={k} className={`atlas-timer-card ${t.running ? 'is-running' : ''} ${warn ? 'is-warn' : ''} ${expired ? 'is-expired' : ''}`}>
              <div className="atlas-timer-head">
                <b>{t.label}</b>
                <span>{t.ref}</span>
              </div>
              <div className="atlas-timer-val">
                {expired ? <><ShieldAlert size={20} /> 00:00</> : <><Timer size={18} /> {fmtClock(t.left)}</>}
              </div>
              <div className="progress-bar" style={{ margin: '8px 0 10px' }}>
                <i style={{ width: `${pct}%` }} />
              </div>
              <div className="atlas-timer-btns">
                <button type="button" className="btn-mini" onClick={() => toggle(k)} disabled={expired}>
                  {t.running ? <><Pause size={12} /> Пауза</> : <><Play size={12} /> Старт</>}
                </button>
                <button type="button" className="btn-mini" onClick={() => reset(k)}>
                  <RotateCcw size={12} /> Сброс
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="atlas-checklists-grid">
        <div id="detention-checklist" className={`atlas-checklist ${detDone === DETENTION_STEPS.length ? 'is-complete' : ''}`}>
          <div className="atlas-checklist-head">
            <b><ShieldCheck size={14} /> Задержание (ПК ст. 8–10) · {detDone}/{DETENTION_STEPS.length}</b>
            {detDone > 0 && (
              <button type="button" className="btn-mini" onClick={() => setChecks({})}>
                <RotateCcw size={12} /> Сбросить
              </button>
            )}
          </div>
          {DETENTION_STEPS.map((step, i) => (
            <label key={i} className={`atlas-check-row ${checks[i] ? 'is-done' : ''}`}>
              <input
                type="checkbox"
                checked={Boolean(checks[i])}
                onChange={() => setChecks(prev => ({ ...prev, [i]: !prev[i] }))}
              />
              <span>{i + 1}. {step}</span>
            </label>
          ))}
        </div>

        <div id="arrest-checklist" className={`atlas-checklist ${arrDone === ARREST_STEPS.length ? 'is-complete' : ''}`}>
          <div className="atlas-checklist-head">
            <b><Scale size={14} /> Арест (ПК ст. 18) · {arrDone}/{ARREST_STEPS.length}</b>
            {arrDone > 0 && (
              <button type="button" className="btn-mini" onClick={() => setArrestChecks({})}>
                <RotateCcw size={12} /> Сбросить
              </button>
            )}
          </div>
          {ARREST_STEPS.map((step, i) => (
            <label key={i} className={`atlas-check-row ${arrestChecks[i] ? 'is-done' : ''}`}>
              <input
                type="checkbox"
                checked={Boolean(arrestChecks[i])}
                onChange={() => setArrestChecks(prev => ({ ...prev, [i]: !prev[i] }))}
              />
              <span>{i + 1}. {step}</span>
            </label>
          ))}

          <div className="atlas-arrest-proto">
            <div className="atlas-arrest-proto-head">
              <span>Личное дело (ПК ст. 18.3){picks.length > 0 ? ` · из подборки (${picks.length})` : ''}</span>
              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className="btn-mini"
                  title="Обновить из подборки Шпаргалки"
                  onClick={() => setPicks(readPicks())}
                >
                  <RefreshCw size={11} />
                </button>
                <button type="button" className="btn-mini" onClick={copyProtocol}>
                  {copiedProto ? <><Check size={11} /> Скопировано</> : <><Copy size={11} /> Копировать</>}
                </button>
              </div>
            </div>
            <div className="atlas-arrest-proto-text">{protocolLine}</div>
          </div>
        </div>
      </div>
    </div>
  );
}


export function EmotesLibrary({ member }) {
  const defaultRank = member?.rank || 'Рядовой';
  const defaultName = (member?.characterName || member?.name || 'Фамилия').split(/\s+/).slice(-1)[0];

  const [rank, setRank] = useState(defaultRank);
  const [surname, setSurname] = useState(defaultName);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (saved?.rank) setRank(saved.rank);
      if (saved?.surname) setSurname(saved.surname);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ rank, surname })); } catch {}
  }, [rank, surname]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/ё/g, 'е');
    return EMOTES.filter(em => {
      if (cat !== 'all' && em.category !== cat) return false;
      if (!s) return true;
      const hay = `${em.title} ${em.ref} ${em.keywords.join(' ')}`.toLowerCase().replace(/ё/g, 'е');
      return hay.includes(s);
    });
  }, [cat, q]);

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? '' : prev)), 1500);
    } catch {}
  };

  const ctx = { rank: rank || 'Рядовой', surname: surname || 'Фамилия', dept: member?.department || 'УВД по ЦАО' };

  return (
    <div className="atlas-tool">
      <div className="atlas-emote-rule">
        <FileText size={15} />
        <span>
          <b>Золотое правило RMRP (п. 4.17 ПП):</b> <code>/me</code> — с <b>маленькой</b> буквы, <b>без</b> точки.{' '}
          <code>/do</code> — с <b>большой</b> буквы, <b>с</b> точкой. Системные действия повторно отыгрывать не нужно.
        </span>
      </div>

      <div className="atlas-emote-controls">
        <label className="searchbox" style={{ flex: 1, minWidth: 200 }}>
          <Search size={15} />
          <input placeholder="Поиск отыгровки: наручники, обыск, звонок, бодикамера..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <input className="atlas-emote-mini" value={rank} onChange={e => setRank(e.target.value)} placeholder="Звание" aria-label="Звание" />
        <input className="atlas-emote-mini" value={surname} onChange={e => setSurname(e.target.value)} placeholder="Фамилия" aria-label="Фамилия" />
      </div>

      <div className="atlas-tool-tabs" style={{ marginTop: 10 }}>
        {EMOTE_CATEGORIES.map(([id, label]) => (
          <button key={id} type="button" className={cat === id ? 'is-active' : ''} onClick={() => setCat(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="atlas-emotes-grid">
        {filtered.map(em => {
          const renderedLines = em.lines.map(ln => renderEmoteText([ln], ctx));
          const copyableAll = renderedLines.filter(ln => !ln.startsWith('---')).join('\n');
          return (
            <article className="atlas-emote-card" key={em.id}>
              <header className="atlas-emote-head">
                <div>
                  <b>{em.title}</b>
                  <span>{em.ref}</span>
                </div>
                <button type="button" className="btn-mini" onClick={() => copy(copyableAll, `all-${em.id}`)}>
                  {copiedKey === `all-${em.id}` ? <><Check size={12} /> Всё</> : <><Copy size={12} /> Всё</>}
                </button>
              </header>
              {em.note && <p className="atlas-emote-note">{em.note}</p>}
              <div className="atlas-emote-lines">
                {renderedLines.map((ln, idx) => {
                  if (ln.startsWith('---')) {
                    return <div className="atlas-emote-sep" key={idx}>{ln.replace(/^---\s*|\s*---$/g, '')}</div>;
                  }
                  const key = `${em.id}-${idx}`;
                  const isCmd = ln.startsWith('/');
                  return (
                    <button
                      type="button"
                      key={idx}
                      className={`atlas-emote-line ${isCmd ? 'is-cmd' : ''}`}
                      onClick={() => copy(ln, key)}
                      title="Нажмите, чтобы скопировать строку"
                    >
                      <span>{ln}</span>
                      {copiedKey === key ? <Check size={12} className="is-ok" /> : <Copy size={11} className="is-ico" />}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
        {!filtered.length && <div className="empty" style={{ gridColumn: '1 / -1' }}>Отыгровки по запросу не найдены.</div>}
      </div>
    </div>
  );
}
