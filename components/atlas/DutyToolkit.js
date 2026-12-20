'use client';

import { useEffect, useState } from 'react';
import {
  Check, Copy, Pause, Play, Radio, RotateCcw, ShieldAlert, Timer, Volume2,
} from 'lucide-react';

const PROFILE_KEY = 'auvd-atlas-radio-profile-v1';
const TIMERS_KEY = 'auvd-atlas-timers-v1';
const CHECKLIST_KEY = 'auvd-atlas-detention-check-v1';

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
};

const DETENTION_STEPS = [
  'Применены спецсредства (ЭШУ / наручники)',
  'Показано удостоверение, названы должность, звание, фамилия',
  'Оглашён перечень инкриминируемых статей',
  'Проведён личный обыск (оружие с лицензией не изымать!)',
  'Задержанный доставлен в отдел / КПЗ',
  'По требованию оглашены и реализованы права (звонок 2 мин / адвокат 5 мин)',
  'Перед арестом: уведомление, повторный обыск, запись в личное дело (ПК 18)',
];

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function DetentionTimers() {
  const [timers, setTimers] = useState(DEFAULT_TIMERS);
  const [checks, setChecks] = useState({});

  useEffect(() => {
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
        setTimers(restored);
      }
    } catch {}
    try {
      const c = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || 'null');
      if (c && typeof c === 'object') setChecks(c);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(TIMERS_KEY, JSON.stringify(timers)); } catch {}
  }, [timers]);

  useEffect(() => {
    try { localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checks)); } catch {}
  }, [checks]);

  useEffect(() => {
    const anyRunning = Object.values(timers).some(t => t.running);
    if (!anyRunning) return;
    const id = setInterval(() => {
      const now = Date.now();
      setTimers(prev => {
        const next = { ...prev };
        for (const [k, t] of Object.entries(prev)) {
          if (!t.running) continue;
          const elapsed = Math.floor((now - (t.updatedAt || now)) / 1000);
          if (elapsed <= 0) continue;
          const left = Math.max(0, t.left - elapsed);
          next[k] = { ...t, left, updatedAt: now, running: left > 0 };
        }
        return next;
      });
    }, 500);
    return () => clearInterval(id);
  }, [timers]);

  const toggle = key => {
    const now = Date.now();
    setTimers(prev => {
      const t = prev[key];
      if (t.left <= 0) return prev;
      return { ...prev, [key]: { ...t, running: !t.running, updatedAt: now } };
    });
  };

  const reset = key => {
    setTimers(prev => ({
      ...prev,
      [key]: { ...prev[key], left: prev[key].total, running: false, updatedAt: 0 },
    }));
  };

  const doneCount = Object.values(checks).filter(Boolean).length;

  return (
    <div className="atlas-tool">
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 12 }}>
        Таймеры сохраняются при переключении вкладок. По <b>ПК ст. 14.2</b> время задержания ставится на паузу на время допроса, ожидания адвоката или руководства.
      </p>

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

      <div className="atlas-checklist">
        <div className="atlas-checklist-head">
          <b>Чеклист задержания и ареста (ПК ст. 10, 18) · {doneCount}/{DETENTION_STEPS.length}</b>
          {doneCount > 0 && (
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
    </div>
  );
}
