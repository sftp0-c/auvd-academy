'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck, BookOpenCheck, Check, CheckCircle2, ChevronLeft, ChevronRight,
  ClipboardCheck, Copy, GraduationCap, ListChecks, RefreshCw, Shield, UserCheck,
} from 'lucide-react';
import { SectionHead } from './ui';

const OATH_TEXT = `Я, (фамилия, имя), поступая на службу в органы внутренних дел Российской Федерации, клянусь:
Честно и добросовестно выполнять свой служебный долг, защищать права, свободы и законные интересы граждан, общества и государства.
Строго соблюдать Конституцию Российской Федерации, законы и требования присяги.
Быть верным Отечеству, мужественно и самоотверженно стоять на страже общественного порядка и безопасности.
Дорожить честью и достоинством сотрудника органов внутренних дел, хранить профессиональную тайну.`;

const INTERVIEW_STEPS = [
  {
    id: 'i1',
    title: 'Представление по форме',
    text: 'Кандидат представляется по форме: «Звание, фамилия, имя». Инструктор оценивает корректность и уверенность представления.',
  },
  {
    id: 'i2',
    title: 'Добровольный осмотр и изъятие нелегала',
    text: 'Провести добровольный осмотр. Важно: патроны, отмычки и материалы нелегалом не считаются. Изъять фактический нелегал при наличии.',
  },
  {
    id: 'i3',
    title: 'Проверка документов',
    text: 'Проверить срок действия паспорта, водительских прав, справки от нарколога и медицинской карты. Документы должны быть действительными.',
  },
  {
    id: 'i4',
    title: 'Проверка РП-терминов в IC-чат',
    text: 'Проверить знание РП-терминов «ДМ», «РК», «ТК» в IC-чат. Кандидат должен дать корректные расшифровки/понимание.',
  },
  {
    id: 'i5',
    title: 'Тест на отжимания (команда «стоп»)',
    text: 'Провести тест на отжимания. Команда «стоп» подаётся в ООС-чат. Оценить выполнение и реакцию на команду.',
  },
  {
    id: 'i6',
    title: 'Проверка на МГ',
    text: 'Проверка на метагейминг: задать вопрос «что над головой?». Оценить ответ кандидата на корректность (без МГ).',
  },
  {
    id: 'i7',
    title: 'Передача терминов через блокнот',
    text: 'Передать кандидату термины через блокнот. Кандидат должен корректно воспринять и обработать информацию.',
  },
  {
    id: 'i8',
    title: 'Ответ кандидата в ООС-чат',
    text: 'Кандидат отвечает в ООС-чат по переданным терминам. Зафиксировать итог и принять решение о допуске/отказе.',
  },
];

const QUIZ = [
  {
    id: 'q1',
    text: 'Что входит в полномочия младшего состава АУВД?',
    options: [
      'Проверка заявок и рапортов АУВД, проведение наборов и стажировок',
      'Проведение 1–2 курсов и участие в наборе',
      'Только проверка электронных заявок',
      'Назначение званий и выпуск курсантов без отчёта',
    ],
    answer: 1,
  },
  {
    id: 'q2',
    text: 'Кто имеет полномочия проверять заявки и рапорты АУВД, а также проводить наборы и стажировки?',
    options: [
      'Только младший состав',
      'Средний состав',
      'Старший состав',
      'Любой курсант 2-го курса',
    ],
    answer: 2,
  },
  {
    id: 'q3',
    text: 'Какие предметы НЕ считаются нелегалом при добровольном осмотре на собеседовании?',
    options: [
      'Наркотические вещества и оружие',
      'Патроны, отмычки и материалы',
      'Любые запрещённые предметы без исключений',
      'Только отмычки',
    ],
    answer: 1,
  },
  {
    id: 'q4',
    text: 'Где подаётся команда «стоп» во время теста на отжимания?',
    options: [
      'В IC-чат',
      'В рацию департамента',
      'В ООС-чат',
      'Через блокнот',
    ],
    answer: 2,
  },
  {
    id: 'q5',
    text: 'Что обязан проверить инструктор по документам кандидата на собеседовании?',
    options: [
      'Только паспорт и права',
      'Срок действия паспорта, прав, справки от нарколога и медкарты',
      'Только медицинскую карту',
      'Документы проверять не требуется, достаточно устного опроса',
    ],
    answer: 1,
  },
];

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function InstructorsTab({ member, postAction, data }) {
  const storageKey = `auvd-onboarding:${member?.id || 'guest'}`;
  const [step, setStep] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [doneAt, setDoneAt] = useState(0);
  const [copied, setCopied] = useState('');
  const [checklist, setChecklist] = useState(() => Object.fromEntries(INTERVIEW_STEPS.map(s => [s.id, false])));

  // Cadet progress (set by instructor)
  const cadetMembers = (data?.members || []).filter(m => m && m.id && m.role !== 'admin');
  const [progressMemberId, setProgressMemberId] = useState('');
  const [progressStage, setProgressStage] = useState('1-й курс');
  const [progressCourse, setProgressCourse] = useState('1-й курс');
  const [progressNote, setProgressNote] = useState('');
  const [progressBusy, setProgressBusy] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const selectedProgressMember = cadetMembers.find(m => m.id === progressMemberId);
  useEffect(() => {
    const p = selectedProgressMember?.cadetProgress;
    if (progressMemberId) {
      setProgressStage(p?.stage || '1-й курс');
      setProgressCourse(p?.course || '1-й курс');
      setProgressNote(p?.note || '');
      setProgressMsg('');
    }
  }, [progressMemberId, selectedProgressMember?.cadetProgress?.updatedAt]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.doneAt) setDoneAt(Number(parsed.doneAt) || 0);
        if (parsed?.quizResult) setQuizResult(parsed.quizResult);
      }
    } catch {}
    // also respect profile value
    if (member?.onboardingDoneAt) {
      setDoneAt(prev => Math.max(prev, Number(member.onboardingDoneAt) || 0));
    }
  }, [storageKey, member?.onboardingDoneAt]);

  const allChecked = useMemo(() => INTERVIEW_STEPS.every(s => checklist[s.id]), [checklist]);
  const checkedCount = useMemo(() => INTERVIEW_STEPS.filter(s => checklist[s.id]).length, [checklist]);

  const copyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(prev => (prev === key ? '' : prev)), 1600);
    } catch {}
  };

  const selectQuiz = (qid, idx) => {
    setQuizAnswers(prev => ({ ...prev, [qid]: idx }));
  };

  const submitQuiz = async () => {
    let score = 0;
    for (const q of QUIZ) {
      if (Number(quizAnswers[q.id]) === q.answer) score += 1;
    }
    const total = QUIZ.length;
    const passed = score >= 4; // 4 из 5
    const result = { score, total, passed, at: Date.now() };
    setQuizResult(result);

    if (passed) {
      const at = Date.now();
      setDoneAt(at);
      try { localStorage.setItem(storageKey, JSON.stringify({ doneAt: at, quizResult: result })); } catch {}
      // Try to persist to profile via API (action added on server; fallback safe)
      try {
        await postAction?.('onboarding:complete', { score, total });
      } catch {}
    }
  };

  const resetQuiz = () => {
    setQuizAnswers({});
    setQuizResult(null);
  };

  const resetChecklist = () => {
    setChecklist(Object.fromEntries(INTERVIEW_STEPS.map(s => [s.id, false])));
  };

  const steps = [
    { id: 's1', title: 'Полномочия по должностям', icon: Shield },
    { id: 's2', title: 'Регламент курсов и присяга', icon: GraduationCap },
    { id: 's3', title: 'Правила собеседования', icon: UserCheck },
    { id: 's4', title: 'Мини-тест', icon: ClipboardCheck },
  ];

  const StepIcon = steps[step]?.icon || Shield;

  return (
    <>
      <SectionHead
        overline="АУВД / ИНСТРУКТОРАМ"
        title="Памятка АУВД и инструктаж"
        sub="Пошаговый онбординг для инструкторов и интерактивный чеклист собеседования. Раздел для инструкторов и старшего состава."
      />

      {doneAt > 0 && (
        <div className="notice" style={{ marginBottom: 16 }}>
          <BadgeCheck size={16} />
          <span style={{ marginLeft: 8 }}>Инструктаж пройден: <b>{fmtDate(doneAt)}</b></span>
        </div>
      )}

      <div className="panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <span className="overline">ОНБОРДИНГ</span>
            <h2 style={{ margin: '4px 0 0' }}>Инструктаж для новых инструкторов</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={`btn-mini ${i === step ? 'is-active' : ''}`}
                onClick={() => setStep(i)}
                title={s.title}
              >
                {i + 1}. {s.title}
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span className="stat-icon"><StepIcon size={18} /></span>
            <div>
              <span className="overline">ШАГ {step + 1} ИЗ {steps.length}</span>
              <h3 style={{ margin: '4px 0 0' }}>{steps[step].title}</h3>
            </div>
          </div>

          {step === 0 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <p style={{ margin: 0, color: 'var(--muted)' }}>Распределение полномочий по составам в АУВД:</p>
              <div className="panel" style={{ margin: 0 }}>
                <h4 style={{ marginTop: 0 }}>Младший состав</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Проведение 1–2 курсов.</li>
                  <li>Участие в наборе.</li>
                </ul>
              </div>
              <div className="panel" style={{ margin: 0 }}>
                <h4 style={{ marginTop: 0 }}>Средний состав</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Проверка рапортов курсантов.</li>
                  <li>Проверка электронных заявок.</li>
                </ul>
              </div>
              <div className="panel" style={{ margin: 0 }}>
                <h4 style={{ marginTop: 0 }}>Старший состав</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Проверка заявок и рапортов АУВД.</li>
                  <li>Проведение наборов и стажировок.</li>
                </ul>
              </div>
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="panel" style={{ margin: 0 }}>
                <h4 style={{ marginTop: 0 }}>Регламент проведения 1-го курса</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Вводная лекция (правила академии, территория, представление, коды).</li>
                  <li>Лекция о строевой подготовке.</li>
                  <li>Тренировка по строевой подготовке (практика).</li>
                  <li>Тренировка по физподготовке.</li>
                  <li>Принятие присяги (по регламенту, с фиксацией).</li>
                  <li>Промежуточная аттестация 1-го курса (Рядовой → Младший Сержант).</li>
                </ul>
              </div>
              <div className="panel" style={{ margin: 0 }}>
                <h4 style={{ marginTop: 0 }}>Регламент проведения 2-го курса</h4>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Лекция о выборе подразделения.</li>
                  <li>Лекция о процессуальных действиях.</li>
                  <li>Пост у боллардов (30 минут, доклад каждые 10 минут).</li>
                  <li>Тренировка по задержанию.</li>
                  <li>Запрос ролей в МОССЕТИ с упоминанием руководства.</li>
                  <li>Аттестация 2-го курса (Младший Сержант → Сержант).</li>
                </ul>
              </div>
              <div className="panel" style={{ margin: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <h4 style={{ margin: 0 }}>Текст Присяги РФ</h4>
                  <button type="button" className="btn-mini" onClick={() => copyText(OATH_TEXT, 'oath')}>
                    {copied === 'oath' ? <><Check size={13} /> Скопировано</> : <><Copy size={13} /> Скопировать текст присяги</>}
                  </button>
                </div>
                <pre style={{ margin: '12px 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', lineHeight: 1.6, color: 'var(--text)' }}>{OATH_TEXT}</pre>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gap: 10 }}>
              <p style={{ margin: 0, color: 'var(--muted)' }}>Порядок проведения собеседования (8 этапов):</p>
              {INTERVIEW_STEPS.map((s, i) => (
                <div className="panel" key={s.id} style={{ margin: 0 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <span className="overline" style={{ minWidth: 28 }}>{i + 1}.</span>
                    <div>
                      <b>{s.title}</b>
                      <div style={{ marginTop: 4, color: 'var(--muted)', lineHeight: 1.6 }}>{s.text}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <p style={{ margin: 0, color: 'var(--muted)' }}>
                Мини-тест на закрепление (5 вопросов). Для зачёта нужно ответить правильно минимум на 4 из 5.
              </p>
              {QUIZ.map((q, qi) => {
                const chosen = quizAnswers[q.id];
                const showResult = !!quizResult;
                const isCorrect = Number(chosen) === q.answer;
                return (
                  <div className="panel" key={q.id} style={{ margin: 0 }}>
                    <div style={{ marginBottom: 8 }}><b>{qi + 1}. {q.text}</b></div>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {q.options.map((opt, oi) => {
                        const selected = Number(chosen) === oi;
                        let border = '1px solid var(--line)';
                        if (showResult && oi === q.answer) border = '1px solid rgba(34,197,94,.55)';
                        else if (showResult && selected && !isCorrect) border = '1px solid rgba(239,68,68,.55)';
                        return (
                          <label key={oi} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 10px', borderRadius: 10, border, cursor: showResult ? 'default' : 'pointer' }}>
                            <input
                              type="radio"
                              name={q.id}
                              checked={selected}
                              disabled={showResult}
                              onChange={() => selectQuiz(q.id, oi)}
                              style={{ marginTop: 3 }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {!quizResult ? (
                  <button type="button" className="btn btn-primary" onClick={submitQuiz} disabled={Object.keys(quizAnswers).length !== QUIZ.length}>
                    Завершить тест <CheckCircle2 size={15} />
                  </button>
                ) : (
                  <>
                    <span className={`pill ${quizResult.passed ? 'approved' : 'pending'}`}>
                      Результат: {quizResult.score}/{quizResult.total} {quizResult.passed ? '— зачёт' : '— не зачёт'}
                    </span>
                    {!quizResult.passed && (
                      <button type="button" className="btn btn-ghost" onClick={resetQuiz}>
                        <RefreshCw size={14} /> Попробовать снова
                      </button>
                    )}
                    {quizResult.passed && (
                      <span style={{ color: 'var(--muted)' }}>Статус «Инструктаж пройден» сохранён.</span>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}>
              <ChevronLeft size={15} /> Назад
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(s => Math.min(steps.length - 1, s + 1))} disabled={step === steps.length - 1}>
              Далее <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <span className="overline">ВО ВРЕМЯ НАБОРА</span>
            <h2 style={{ margin: '4px 0 0' }}><ListChecks size={20} style={{ verticalAlign: -3 }} /> Чеклист собеседования</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>Отмечайте этапы в реальном времени. Прогресс: {checkedCount}/{INTERVIEW_STEPS.length}.</p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={resetChecklist}>
            <RefreshCw size={14} /> Сбросить для следующего кандидата
          </button>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {INTERVIEW_STEPS.map((s, i) => (
            <label key={s.id} className="card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 14px', cursor: 'pointer', borderColor: checklist[s.id] ? 'rgba(34,197,94,.35)' : undefined }}>
              <input
                type="checkbox"
                checked={!!checklist[s.id]}
                onChange={e => setChecklist(prev => ({ ...prev, [s.id]: e.target.checked }))}
                style={{ marginTop: 4 }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b>{i + 1}. {s.title}</b>
                  {checklist[s.id] && <span className="pill approved" style={{ padding: '2px 8px' }}>Готово</span>}
                </div>
                <div style={{ marginTop: 4, color: 'var(--muted)', lineHeight: 1.55 }}>{s.text}</div>
              </div>
            </label>
          ))}
        </div>

        {allChecked && (
          <div className="notice" style={{ marginTop: 14 }}>
            <CheckCircle2 size={16} /> <span style={{ marginLeft: 8 }}>Все этапы собеседования отмечены. Можно принять решение по кандидату.</span>
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <span className="overline">ПРОГРЕСС КУРСАНТА</span>
        <h2 style={{ margin: '6px 0 6px' }}>Отметка прогресса (выставляет инструктор)</h2>
        <p className="muted" style={{ marginTop: 0 }}>Выберите курсанта и укажите его этап/курс. Прогресс увидит курсант у себя во вкладке «Курсантам».</p>

        <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <label className="field">
            <span>Курсант</span>
            <select value={progressMemberId} onChange={(e) => setProgressMemberId(e.target.value)}>
              <option value="">Выберите участника...</option>
              {cadetMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {(m.nickname || m.name || 'Без имени')}{m.staticId ? ` (${m.staticId})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Этап</span>
            <select value={progressStage} onChange={(e) => setProgressStage(e.target.value)}>
              <option value="1-й курс">1-й курс</option>
              <option value="2-й курс">2-й курс</option>
              <option value="Стажировка">Стажировка</option>
              <option value="Допуск к экзамену">Допуск к экзамену</option>
              <option value="Выпуск">Выпуск</option>
            </select>
          </label>

          <label className="field">
            <span>Текущий курс / программа</span>
            <select value={progressCourse} onChange={(e) => setProgressCourse(e.target.value)}>
              <option value="1-й курс">1-й курс</option>
              <option value="2-й курс">2-й курс</option>
              <option value="1-й и 2-й курс (поочерёдно)">1-й и 2-й курс (поочерёдно)</option>
              <option value="Ожидание назначения">Ожидание назначения</option>
            </select>
          </label>
        </div>

        <label className="field" style={{ marginTop: 12 }}>
          <span>Комментарий (необязательно)</span>
          <input value={progressNote} onChange={(e) => setProgressNote(e.target.value)} placeholder="Например: допущен к аттестации 2-го курса" />
        </label>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!progressMemberId || progressBusy}
            onClick={async () => {
              if (!progressMemberId || !postAction) return;
              setProgressBusy(true);
              setProgressMsg('');
              try {
                const ok = await postAction('cadet:setProgress', {
                  memberId: progressMemberId,
                  stage: progressStage,
                  course: progressCourse,
                  note: progressNote,
                });
                setProgressMsg(ok ? 'Прогресс сохранён.' : 'Не удалось сохранить прогресс.');
              } catch (e) {
                setProgressMsg(e?.message || 'Ошибка сохранения');
              } finally {
                setProgressBusy(false);
              }
            }}
          >
            {progressBusy ? 'Сохранение...' : 'Сохранить прогресс'}
          </button>
          {selectedProgressMember?.cadetProgress?.updatedAt && (
            <span className="muted" style={{ fontSize: 12 }}>
              Текущий статус: {selectedProgressMember.cadetProgress.stage || '—'} / {selectedProgressMember.cadetProgress.course || '—'}
            </span>
          )}
        </div>
        {progressMsg && <div className="notice" style={{ marginTop: 12 }}>{progressMsg}</div>}
      </div>
    </>
  );
}
