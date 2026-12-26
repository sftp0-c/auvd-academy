'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Clock3, Dumbbell, RotateCcw, Target, X } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { fmtDuration } from './ui';

function draftKey(examId, attemptId) {
  return `auvd-exam-draft:${examId}:${attemptId || 'active'}`;
}

function loadDraft(examId, attemptId) {
  try {
    const raw = localStorage.getItem(draftKey(examId, attemptId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDraft(examId, attemptId, answers) {
  try {
    localStorage.setItem(draftKey(examId, attemptId), JSON.stringify(answers));
  } catch {}
}

function clearDraft(examId, attemptId) {
  try {
    localStorage.removeItem(draftKey(examId, attemptId));
  } catch {}
}

function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function ExamModal({ examId, mode = 'exam', onClose, onDone, onProfile, onTrain }) {
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [restoredCount, setRestoredCount] = useState(0);
  const [remainingSec, setRemainingSec] = useState(null);
  const [clockOffset, setClockOffset] = useState(0);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef(answers);
  const isTrain = mode === 'train';

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const loadExam = useCallback(() => {
    let alive = true;
    setExam(null);
    setResult(null);
    setAnswers({});
    setRestoredCount(0);
    setRemainingSec(null);
    setError('');
    autoSubmittedRef.current = false;

    const url = isTrain
      ? `/api/exams?id=${encodeURIComponent(examId)}&mode=train&count=10`
      : `/api/exams?id=${encodeURIComponent(examId)}`;

    apiFetch(url, { cache: 'no-store' })
      .then(async res => {
        const j = await res.json();
        if (!alive) return;
        if (!res.ok) { setError(j.error || 'Не удалось загрузить тест'); return; }
        setExam(j);
        if (!isTrain && !j.blocked && j.questions?.length) {
          const validIds = new Set(j.questions.map(q => q.id));
          const saved = loadDraft(examId, j.attemptId);
          const clean = {};
          for (const [k, v] of Object.entries(saved)) {
            if (validIds.has(k) && Number.isInteger(Number(v))) clean[k] = Number(v);
          }
          const cnt = Object.keys(clean).length;
          if (cnt > 0) {
            setAnswers(clean);
            setRestoredCount(cnt);
          }
          if (j.expiresAt && j.expiresAt > 0) {
            const offset = j.serverNow ? j.serverNow - Date.now() : 0;
            setClockOffset(offset);
            const left = Math.max(0, Math.floor((j.expiresAt - (Date.now() + offset)) / 1000));
            setRemainingSec(left);
          }
        }
      })
      .catch(() => { if (alive) setError('Проблема с подключением к экзаменам'); });

    return () => { alive = false; };
  }, [examId, isTrain]);

  useEffect(() => loadExam(), [loadExam]);

  const selectOption = (qid, oi) => {
    setAnswers(prev => {
      const next = { ...prev, [qid]: oi };
      if (!isTrain && exam?.attemptId) saveDraft(examId, exam.attemptId, next);
      return next;
    });
  };

  const submitExam = useCallback(async ({ force = false, timedOut = false } = {}) => {
    if (!exam || sending || result) return;
    const curAnswers = answersRef.current;
    const cnt = Object.keys(curAnswers).length;
    if (!force && cnt !== exam.questions.length) return;
    setSending(true);
    setError('');
    try {
      const payload = isTrain
        ? { examId, mode: 'train', trainId: exam.trainId, answers: curAnswers }
        : { examId, answers: curAnswers, timedOut };
      const res = await apiFetch('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Не удалось сдать тест');
      if (!isTrain && exam.attemptId) clearDraft(examId, exam.attemptId);
      setResult(j);
      if (!isTrain) onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка отправки');
    } finally {
      setSending(false);
    }
  }, [exam, examId, isTrain, onDone, result, sending]);

  useEffect(() => {
    if (isTrain || !exam || exam.blocked || result || !exam.expiresAt || exam.expiresAt <= 0) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((exam.expiresAt - (Date.now() + clockOffset)) / 1000));
      setRemainingSec(left);
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitExam({ force: true, timedOut: true });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [clockOffset, exam, isTrain, result, submitExam]);

  const answered = Object.keys(answers).length;
  const totalQ = exam?.questions?.length || 0;
  const attemptLimit = exam?.attemptLimit || 3;
  const attemptsLeft = exam?.attemptsLeft ?? Math.max(0, attemptLimit - (exam?.attempts || 0));
  const timerWarn = remainingSec !== null && remainingSec <= 120;

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal modal-wide" role="dialog" aria-modal="true" aria-label={isTrain ? 'Тренировка' : 'Экзамен академии'}>
        <div className="modal-head">
          <div>
            <span className="overline">{isTrain ? 'ТРЕНИРОВКА / БЕЗ ПОПЫТОК' : 'АТТЕСТАЦИЯ / ТАГАНСКИЙ'}</span>
            <h2>{exam?.spec?.title || 'Загрузка экзамена'}</h2>
            {exam && !isTrain && (
              <p>
                Зачёт: {exam.spec.minScore} из {totalQ || exam.spec.maxScore || '—'}
                {exam.spec.passPercent > 0 ? ` (${exam.spec.passPercent}%)` : ''}
                {exam.poolSize && exam.poolSize !== totalQ ? ` · билет ${totalQ} из ${exam.poolSize} вопросов` : ''}
                {' '}· Осталось попыток: {attemptsLeft}/{attemptLimit}
                {exam.timeLimitMin > 0 ? ` · Лимит: ${exam.timeLimitMin} мин` : ''}
              </p>
            )}
            {exam && isTrain && <p>{totalQ || 10} случайных вопросов · результат не влияет на попытки</p>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {remainingSec !== null && !result && !exam?.blocked && (
              <span className={`exam-timer ${timerWarn ? 'is-warn' : ''}`} title="Оставшееся время">
                <Clock3 size={14} /> {fmtCountdown(remainingSec)}
              </span>
            )}
            <button className="modal-close" style={{ position: 'static' }} onClick={onClose} aria-label="Закрыть"><X size={20} /></button>
          </div>
        </div>

        {error && (
          <div className="exam-warning" role="alert">
            {error}
            {error.toLowerCase().includes('профиль') && (
              <button onClick={onProfile}>Открыть профиль</button>
            )}
          </div>
        )}

        {!exam && !error && <p className="exam-loading">Подготовка вопросов...</p>}

        {exam && !result && !isTrain && exam.blocked && (
          <>
            <div className="exam-warning">
              {attemptsLeft <= 0
                ? `Лимит попыток (${attemptLimit}) исчерпан. За дополнительным допуском обратитесь к руководству.`
                : `Следующая попытка не раньше ${new Date(exam.nextAt).toLocaleString('ru-RU')}.`}
            </div>
            {exam.nextAt > Date.now() && (
              <div className="exam-retry-timer" data-until={exam.nextAt}>Ожидание: <b>{fmtCountdown(Math.max(0, Math.floor((exam.nextAt - Date.now()) / 1000)))}</b></div>
            )}
            {onTrain && (
              <button className="btn-mini" style={{ marginTop: 12 }} onClick={onTrain}>
                <Dumbbell size={14} /> Пройти тренировку вместо экзамена
              </button>
            )}
          </>
        )}

        {exam && !result && (isTrain || !exam.blocked) && (
          <>
            {restoredCount > 0 && (
              <div className="exam-draft-note">
                Восстановлено сохранённых ответов: {restoredCount}. Прогресс сохраняется автоматически.
              </div>
            )}

            <div className="exam-progress">
              <div className="exam-progress-top">
                <span>Ответы: {answered} из {totalQ}</span>
                {answered < totalQ && (
                  <button
                    type="button"
                    className="mini-link"
                    onClick={() => {
                      const first = exam.questions.findIndex(q => !(q.id in answers));
                      if (first >= 0) {
                        const el = document.getElementById('exam-q-' + first);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                  >
                    К первому без ответа
                  </button>
                )}
              </div>
              <div className="exam-progress-bar"><i style={{ width: `${totalQ ? (answered / totalQ) * 100 : 0}%` }} /></div>
              {totalQ > 1 && (
                <div className="exam-nav" aria-label="Навигатор по вопросам">
                  {exam.questions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      className={`exam-nav-btn ${q.id in answers ? 'is-answered' : ''}`}
                      onClick={() => {
                        const el = document.getElementById('exam-q-' + idx);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      title={`Вопрос ${idx + 1}${q.id in answers ? ' (отвечен)' : ''}`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="exam-questions">
              {exam.questions.map((q, idx) => (
                <fieldset id={`exam-q-${idx}`} className="exam-question" key={q.id}>
                  <legend>
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    {q.text}
                  </legend>
                  {q.options.map((opt, oi) => (
                    <label key={oi} className={answers[q.id] === oi ? 'selected' : ''}>
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === oi}
                        onChange={() => selectOption(q.id, oi)}
                      />
                      {opt}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>

            <div className="exam-actions">
              <span>{answered !== totalQ ? 'Ответьте на все вопросы' : 'Готово к проверке'}</span>
              <button disabled={sending || answered !== totalQ} onClick={() => submitExam()}>
                {sending ? 'Проверка...' : isTrain ? 'Проверить ответы' : 'Завершить тест'} <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}

        {result && isTrain && (
          <div className="exam-finish">
            <span className={result.score === result.total ? 'passed' : 'failed'}>
              {result.score === result.total ? <Check size={32} /> : <Target size={32} />}
            </span>
            <h3>Тренировка завершена</h3>
            <strong>{result.score} / {result.total}</strong>
            <p>Правильных ответов: {result.score} из {result.total}. Попытки экзамена не расходовались.</p>
            <MistakesList mistakes={result.mistakes} />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button className="btn-mini" onClick={() => loadExam()}><RotateCcw size={14} /> Ещё тренировка</button>
              <button className="btn-mini" onClick={onClose}>Закрыть</button>
            </div>
          </div>
        )}

        {result && !isTrain && (
          <div className="exam-finish">
            {result.passed && <ConfettiBurst />}
            <span className={result.passed ? 'passed' : 'failed'}>
              {result.passed ? <Check size={32} /> : <X size={32} />}
            </span>
            <h3>{result.passed ? 'Экзамен сдан!' : result.timedOut ? 'Время вышло — незачёт' : 'Незачёт'}</h3>
            <strong>{result.score} / {result.maxScore}</strong>
            <p>
              Проходной балл: {result.minScore}. Попытка {result.attempts} из {result.attemptLimit || attemptLimit}.
              {result.durationSec ? ` Время: ${fmtDuration(result.durationSec)}.` : ''}
              {!result.passed && result.attemptsLeft > 0 ? ` Осталось попыток: ${result.attemptsLeft}.` : ''}
              {!result.passed && result.attemptsLeft > 0 && result.nextAt > 0 ? ` Следующая попытка не раньше ${new Date(result.nextAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}.` : ''}
              {!result.passed && result.attemptsLeft === 0 ? ' Лимит попыток исчерпан.' : ''}
            </p>
            <MistakesList mistakes={result.mistakes} />
            <button onClick={onClose}>Вернуться в академию</button>
          </div>
        )}
      </section>
    </div>
  );
}

function ConfettiBurst() {
  const pieces = Array.from({ length: 28 }, (_, i) => i);
  const colors = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map(i => (
        <span key={i} style={{
          left: `${(i * 37) % 100}%`,
          background: colors[i % colors.length],
          animationDelay: `${(i % 7) * 0.07}s`,
          animationDuration: `${0.9 + (i % 5) * 0.18}s`,
          transform: `rotate(${(i * 47) % 360}deg)`,
        }} />
      ))}
    </div>
  );
}

function MistakesList({ mistakes }) {
  if (!mistakes || !mistakes.length) return null;
  return (
    <div className="exam-mistakes">
      <p className="exam-mistakes-title">Разбор ошибок ({mistakes.length})</p>
      {mistakes.map((m, idx) => (
        <div className="exam-mistake-card" key={m.questionId || idx}>
          {m.question && <div className="exam-mistake-q">{idx + 1}. {m.question}</div>}
          {m.givenText !== undefined && (
            <div className="exam-mistake-row is-wrong">Ваш ответ: <b>{m.givenText}</b></div>
          )}
          {m.correctText !== undefined && m.correctText !== '' && (
            <div className="exam-mistake-row is-right">Верно: <b>{m.correctText}</b></div>
          )}
          {m.explanation && <div className="exam-mistake-exp">{m.explanation}</div>}
          {!m.question && !m.explanation && <div className="exam-mistake-exp">Повторите соответствующую тему лекции.</div>}
        </div>
      ))}
    </div>
  );
}
