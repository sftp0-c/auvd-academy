'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock, BookOpen, Check, CheckCircle2, Copy, FileText, GraduationCap,
  Megaphone, RefreshCw, Shield, TimerReset,
} from 'lucide-react';
import { SectionHead } from './ui';

const COURSE_OPTIONS = [
  '1-й курс: Вводная лекция',
  '1-й курс: Лекция о строевой подготовке',
  '1-й курс: Тренировка по строевой подготовке',
  '1-й курс: Тренировка по физподготовке',
  '1-й курс: Принятие присяги',
  '1-й курс: Промежуточная аттестация 1-го курса',
  '2-й курс: Лекция о выборе подразделения',
  '2-й курс: Лекция о процессуальных действиях',
  '2-й курс: Пост у боллардов',
  '2-й курс: Тренировка по задержанию',
  '2-й курс: Запрос ролей в МОССЕТИ',
  '2-й курс: Аттестация 2-го курса',
];

function pad(n) { return String(n).padStart(2, '0'); }
function fmtTime(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 880;
    g.gain.value = 0.06;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    setTimeout(() => { try { o.stop(); ctx.close(); } catch {} }, 350);
  } catch {}
}

export default function CadetsTab({ member }) {
  // Report generator
  const [rank, setRank] = useState('');
  const [surname, setSurname] = useState('');
  const [post, setPost] = useState('Болларды');
  const [composition, setComposition] = useState('');
  const [code, setCode] = useState('1');
  const [copied, setCopied] = useState('');

  // Timer 10:00
  const TOTAL = 10 * 60;
  const [secondsLeft, setSecondsLeft] = useState(TOTAL);
  const [running, setRunning] = useState(false);
  const [timerSignal, setTimerSignal] = useState(false);
  const endAtRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        setRunning(false);
        setTimerSignal(true);
        beep();
        setTimeout(beep, 450);
        setTimeout(beep, 900);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [running]);

  const startTimer = () => {
    setTimerSignal(false);
    const base = secondsLeft > 0 ? secondsLeft : TOTAL;
    endAtRef.current = Date.now() + base * 1000;
    setSecondsLeft(base);
    setRunning(true);
  };
  const pauseTimer = () => {
    if (!running) return;
    const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
    setSecondsLeft(left);
    setRunning(false);
  };
  const resetTimer = () => {
    setRunning(false);
    setTimerSignal(false);
    setSecondsLeft(TOTAL);
  };

  const reportText = useMemo(() => {
    const r = (rank || '[звание]').trim();
    const s = (surname || '[фамилия]').trim();
    const p = (post || '[пост]').trim();
    const comp = (composition || '[число]').trim();
    const c = code || '1';
    return `Докладывает: ${r}, ${s} | Пост ${p} принял | Состав ${comp} | Код ${c} | Доклад окончен.`;
  }, [rank, surname, post, composition, code]);

  // Application generator
  const [appName, setAppName] = useState('');
  const [appRank, setAppRank] = useState('');
  const [appCourses, setAppCourses] = useState([]);
  const [appTime, setAppTime] = useState('');
  const [appDate, setAppDate] = useState('');

  const toggleCourse = (name) => {
    setAppCourses(prev => prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]);
  };

  const applicationText = useMemo(() => {
    const courses = appCourses.length ? appCourses.map((c, i) => `${i + 1}) ${c}`).join('\n') : '—';
    return [
      'Заявка на прохождение курсов',
      `1. Имя Фамилия: ${appName || '—'}`,
      `2. Звание: ${appRank || '—'}`,
      `3. Курсы:`,
      courses,
      `4. Удобное время: ${appTime || '—'}`,
      `5. Дата: ${appDate || '—'}`,
    ].join('\n');
  }, [appName, appRank, appCourses, appTime, appDate]);

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(prev => (prev === key ? '' : prev)), 1600);
    } catch {}
  };

  const timerWarn = secondsLeft <= 60 && secondsLeft > 0;
  const timerDone = secondsLeft === 0;

  return (
    <>
      <SectionHead
        overline="КУРСАНТАМ / РЯДОВОЙ — СЕРЖАНТ"
        title="Памятка академистов и инструменты"
        sub="Актуальная памятка, программа курсов и встроенные генераторы для докладов и заявок."
      />

      <div className="panel" style={{ marginBottom: 16 }}>
        <span className="overline">МОЙ ПРОГРЕСС</span>
        <h2 style={{ margin: '6px 0 10px' }}>Статус обучения</h2>
        {member?.cadetProgress?.stage || member?.cadetProgress?.course || member?.cadetProgress?.note ? (
          <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="card"><div className="overline">Этап</div><p style={{ margin: '6px 0 0' }}><b>{member.cadetProgress.stage || '-'}</b></p></div>
            <div className="card"><div className="overline">Курс</div><p style={{ margin: '6px 0 0' }}><b>{member.cadetProgress.course || '-'}</b></p></div>
            <div className="card"><div className="overline">Комментарий инструктора</div><p style={{ margin: '6px 0 0' }}>{member.cadetProgress.note || '-'}</p></div>
          </div>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Прогресс пока не указан. Его выставляет инструктор.</p>
        )}
        {member?.cadetProgress?.updatedAt ? (
          <p className="muted" style={{ marginTop: 10, marginBottom: 0, fontSize: 12 }}>
            Обновлено: {new Date(member.cadetProgress.updatedAt).toLocaleString('ru-RU')} {member.cadetProgress.updatedBy ? ('- ' + member.cadetProgress.updatedBy) : ''}
          </p>
        ) : null}
      </div>

      <div className="two-col" style={{ marginBottom: 20 }}>
        <div className="panel">
          <span className="overline">ГЛАВА I–III</span>
          <h2 style={{ marginTop: 6 }}><Shield size={20} style={{ verticalAlign: -3 }} /> Памятка академистов</h2>

          <div className="card" style={{ padding: 14, marginBottom: 10 }}>
            <h4 style={{ marginTop: 0 }}>Глава I. Общие правила</h4>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Курсантам (Рядовой — Сержант) <b>запрещено покидать территорию УВД по ЦАО</b> до звания Сержант без разрешения старшего состава. Разрешены посты внутри территории УВД.</li>
              <li>Представление: <b>«Академист УВД по ЦАО, [звание] [фамилия имя]»</b> + передача удостоверения.</li>
            </ul>
          </div>

          <div className="card" style={{ padding: 14, marginBottom: 10 }}>
            <h4 style={{ marginTop: 0 }}>Глава II. Кодовые сигналы</h4>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li><b>Код 1</b> — обстановка в норме.</li>
              <li><b>Код 2</b> — подозрительное лицо / ситуация требует внимания.</li>
              <li><b>Код 3</b> — нападение / проникновение на территорию УВД, требуется немедленная реакция.</li>
              <li><b>Код 4</b> — чрезвычайная ситуация (ЧС). Объявляется только Начальником УВД или его заместителями.</li>
            </ul>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <h4 style={{ marginTop: 0 }}>Глава III. Выпуск и перевод</h4>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Выпуск с курса — при достижении звания <b>Сержант</b> (после успешного прохождения аттестации 2-го курса).</li>
              <li>Перевод в подразделения возможен после выпуска; по решению руководства может быть назначена стажировка в подразделении.</li>
            </ul>
          </div>
        </div>

        <div className="panel">
          <span className="overline">ПРОГРАММА</span>
          <h2 style={{ marginTop: 6 }}><GraduationCap size={20} style={{ verticalAlign: -3 }} /> Актуальная программа обучения</h2>

          <div className="card" style={{ padding: 14, marginBottom: 10 }}>
            <h4 style={{ marginTop: 0 }}>1-й курс (Рядовой → Младший Сержант)</h4>
            <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Вводная лекция.</li>
              <li>Лекция о строевой подготовке.</li>
              <li>Тренировка по строевой подготовке.</li>
              <li>Тренировка по физподготовке.</li>
              <li>Принятие присяги.</li>
              <li>Промежуточная аттестация 1-го курса.</li>
            </ol>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <h4 style={{ marginTop: 0 }}>2-й курс (Младший Сержант → Сержант)</h4>
            <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Лекция о выборе подразделения.</li>
              <li>Лекция о процессуальных действиях.</li>
              <li>Пост у боллардов (30 минут, доклад каждые 10 минут).</li>
              <li>Тренировка по задержанию.</li>
              <li>Запрос ролей в МОССЕТИ с упоминанием руководства.</li>
              <li>Аттестация 2-го курса.</li>
            </ol>
          </div>

          <p style={{ margin: '12px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Лекции по программе доступны во вкладке «Лекции». Аттестация 2-го курса — во вкладке «Экзамены».
          </p>
        </div>
      </div>

      <div className="two-col">
        <div className="panel">
          <span className="overline">ИНСТРУМЕНТ КУРСАНТА</span>
          <h2 style={{ marginTop: 6 }}><Megaphone size={20} style={{ verticalAlign: -3 }} /> Генератор докладов + таймер</h2>
          <p style={{ marginTop: 0, color: 'var(--muted)' }}>Для поста у боллардов: доклад каждые 10 минут.</p>

          <div style={{ display: 'grid', gap: 10 }}>
            <label className="field">
              Звание
              <input value={rank} onChange={e => setRank(e.target.value)} placeholder="Например: Рядовой" />
            </label>
            <label className="field">
              Фамилия
              <input value={surname} onChange={e => setSurname(e.target.value)} placeholder="Например: Иванов" />
            </label>
            <label className="field">
              Пост
              <input value={post} onChange={e => setPost(e.target.value)} placeholder="Болларды" />
            </label>
            <label className="field">
              Состав (число)
              <input value={composition} onChange={e => setComposition(e.target.value)} placeholder="Например: 2" />
            </label>
            <label className="field">
              Код
              <select value={code} onChange={e => setCode(e.target.value)}>
                <option value="1">Код 1 — норма</option>
                <option value="2">Код 2 — подозрительное лицо</option>
                <option value="3">Код 3 — нападение / проникновение</option>
              </select>
            </label>
          </div>

          <div className="card" style={{ padding: 14, marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <span className="overline">ГОТОВЫЙ ДОКЛАД</span>
                <div style={{ marginTop: 8, lineHeight: 1.7, wordBreak: 'break-word' }}>{reportText}</div>
              </div>
              <button type="button" className="btn-mini" onClick={() => copy(reportText, 'report')}>
                {copied === 'report' ? <><Check size={13} /> Скопировано</> : <><Copy size={13} /> Скопировать</>}
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 14, marginTop: 12, borderColor: timerDone ? 'rgba(239,68,68,.45)' : timerWarn ? 'rgba(245,158,11,.45)' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <span className="overline">ТАЙМЕР ДОКЛАДА</span>
                <div style={{ fontSize: 34, fontWeight: 700, marginTop: 4, fontVariantNumeric: 'tabular-nums', color: timerDone ? '#ef4444' : timerWarn ? '#f59e0b' : 'inherit' }}>
                  <AlarmClock size={22} style={{ verticalAlign: -2, marginRight: 8 }} />
                  {fmtTime(secondsLeft)}
                </div>
                <div style={{ marginTop: 4, color: 'var(--muted)', fontSize: 13 }}>
                  {timerDone ? 'Время вышло — отправьте следующий доклад.' : running ? 'Таймер запущен. Следующий доклад через 10 минут.' : 'Обратный отсчёт 10:00 для следующего доклада.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {!running ? (
                  <button type="button" className="btn btn-primary" onClick={startTimer}>{secondsLeft === TOTAL ? 'Старт' : 'Продолжить'}</button>
                ) : (
                  <button type="button" className="btn btn-ghost" onClick={pauseTimer}>Пауза</button>
                )}
                <button type="button" className="btn btn-ghost" onClick={resetTimer}><TimerReset size={14} /> Сброс</button>
              </div>
            </div>
            {timerSignal && (
              <div className="notice is-error" style={{ marginTop: 12, marginBottom: 0 }}>
                <AlarmClock size={15} /> <span style={{ marginLeft: 8 }}>10 минут прошло. Пора отправить доклад по посту.</span>
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <span className="overline">ЗАЯВКА</span>
          <h2 style={{ marginTop: 6 }}><FileText size={20} style={{ verticalAlign: -3 }} /> Генератор заявки на прохождение курсов</h2>
          <p style={{ marginTop: 0, color: 'var(--muted)' }}>Заполните поля и скопируйте готовую заявку для Discord.</p>

          <div style={{ display: 'grid', gap: 10 }}>
            <label className="field">
              1. Имя Фамилия
              <input value={appName} onChange={e => setAppName(e.target.value)} placeholder="Например: Иван Иванов" />
            </label>
            <label className="field">
              2. Звание
              <input value={appRank} onChange={e => setAppRank(e.target.value)} placeholder="Например: Рядовой" />
            </label>

            <div className="field">
              <span>3. Курсы (выберите нужные)</span>
              <div style={{ marginTop: 6, color: 'var(--muted)', fontSize: 12 }}>
                Подсказка: указывать поочерёдно, без «фулл 1-й курс».
              </div>
              <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                {COURSE_OPTIONS.map(name => (
                  <label key={name} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={appCourses.includes(name)}
                      onChange={() => toggleCourse(name)}
                      style={{ marginTop: 3 }}
                    />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="field">
              4. Удобное время
              <input value={appTime} onChange={e => setAppTime(e.target.value)} placeholder="Например: после 18:00 МСК" />
            </label>
            <label className="field">
              5. Дата
              <input value={appDate} onChange={e => setAppDate(e.target.value)} placeholder="Например: 27.12.2026" />
            </label>
          </div>

          <div className="card" style={{ padding: 14, marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <span className="overline">ПРЕВЬЮ ЗАЯВКИ</span>
                <pre style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', lineHeight: 1.7 }}>{applicationText}</pre>
              </div>
              <button type="button" className="btn-mini" onClick={() => copy(applicationText, 'app')}>
                {copied === 'app' ? <><Check size={13} /> Скопировано</> : <><Copy size={13} /> Скопировать заявку для Discord</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
