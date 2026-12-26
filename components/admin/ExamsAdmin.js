'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Filter, Pencil, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';
import { ACCESS_OPTIONS, accessLabel } from './constants';

const EMPTY_Q = { id: '', text: '', options: ['', '', '', ''], answer: 0, explanation: '' };
const EMPTY_EXAM = {
  id: '', title: '', description: '', minScore: 0, timeLimitMin: 0, questionCount: 0,
  attemptLimit: 3, retryDelayMin: 60, passPercent: 90, access: 'cadet', published: true,
};

export default function ExamsAdmin({ adminAction, reload }) {
  const [exams, setExams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [qForm, setQForm] = useState(EMPTY_Q);
  const [examForm, setExamForm] = useState(EMPTY_EXAM);
  const [importJson, setImportJson] = useState('');
  const [onlyHard, setOnlyHard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/exams-admin', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) setExams(j.exams || []);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  const current = selected ? exams.find(e => e.spec.id === selected) : null;

  const displayedQuestions = useMemo(() => {
    if (!current) return [];
    let list = current.questions.map((q, idx) => ({ ...q, idx }));
    if (onlyHard) {
      list = list.filter(q => (q.stats?.wrong || 0) > 0 && (q.stats?.wrongPct || 0) >= 30);
      list.sort((a, b) => (b.stats?.wrongPct || 0) - (a.stats?.wrongPct || 0) || (b.stats?.wrong || 0) - (a.stats?.wrong || 0));
    }
    return list;
  }, [current, onlyHard]);

  const fillExamForm = e => {
    const s = e.spec || {};
    setExamForm({
      id: s.id,
      title: s.title || '',
      description: s.description || '',
      minScore: Number(s.minScore) || 0,
      timeLimitMin: Number(s.timeLimitMin) || 0,
      questionCount: Number(s.questionCountRaw ?? s.questionCount) || 0,
      attemptLimit: Number(s.attemptLimit) || 3,
      retryDelayMin: Number.isFinite(Number(s.retryDelayMin)) ? Number(s.retryDelayMin) : 60,
      passPercent: Number(s.passPercent) || 0,
      access: s.access || 'cadet',
      published: s.published !== false,
    });
    setError('');
  };

  const saveQuestion = async () => {
    if (!current) return;
    setError('');
    setBusy(true);
    const res = await adminAction('exam:question:save', {
      examId: current.spec.id, id: qForm.id || undefined,
      text: qForm.text, options: qForm.options, answer: qForm.answer, explanation: qForm.explanation,
    }, true);
    setBusy(false);
    if (res?.ok) {
      setQForm(EMPTY_Q);
      await load(); await reload();
    } else setError(res?.error || 'Ошибка сохранения');
  };

  const saveExam = async () => {
    setError('');
    if (!examForm.title.trim()) return setError('Укажите название экзамена');
    setBusy(true);
    const res = await adminAction('exam:save', {
      id: examForm.id || undefined,
      title: examForm.title,
      description: examForm.description,
      minScore: examForm.minScore,
      timeLimitMin: examForm.timeLimitMin,
      questionCount: examForm.questionCount,
      attemptLimit: examForm.attemptLimit,
      retryDelayMin: examForm.retryDelayMin,
      passPercent: examForm.passPercent,
      access: examForm.access,
      published: examForm.published,
    }, true);
    setBusy(false);
    if (!res?.ok) { setError(res?.error || 'Ошибка сохранения'); return; }
    setExamForm(EMPTY_EXAM);
    await load(); await reload();
  };

  const poolSize = current ? current.questions.length : 0;
  const effCount = examForm.questionCount > 0 ? Math.min(examForm.questionCount, poolSize || examForm.questionCount) : (poolSize || 0);
  const effMin = examForm.passPercent > 0
    ? Math.max(1, Math.ceil((effCount * examForm.passPercent) / 100))
    : examForm.minScore;

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <h2>Экзамены <span className="count">{exams.length}</span></h2>
        <p className="muted" style={{ marginTop: 0 }}>
          «Вопросов в билете» — сколько случайных вопросов получит каждый курсант (из общего банка, вопросы и варианты перемешиваются персонально).
          0 — все вопросы банка. «Порог зачёта» в процентах важнее ручного проходного балла.
        </p>
        <div className="two-col">
          <div>
            {exams.map(e => (
              <div className={`q-edit-row ${selected === e.spec.id ? 'is-sel' : ''}`} key={e.spec.id}>
                <span className="q-edit-text">
                  <b>{e.spec.title}</b>
                  <em>
                    {' '}· билет {e.spec.questionCount} из {e.poolSize}
                    {e.spec.passPercent > 0 ? ` · зачёт ${e.spec.passPercent}%` : ` · порог ${e.spec.minScore}`}
                    {e.spec.passPercent > 0 ? ` (${e.spec.minScore} б.)` : ''}
                    {e.spec.timeLimitMin > 0 ? ` · ${e.spec.timeLimitMin} мин` : ''}
                    {` · ${e.spec.attemptLimit} попыт.`}
                    {` · ${accessLabel(e.spec.access)}`}
                    {e.spec.published === false ? ' · черновик' : ''}
                  </em>
                </span>
                <button className="btn-mini" onClick={() => { setSelected(e.spec.id); setQForm(EMPTY_Q); }}>Вопросы</button>
                <button className="btn-mini" onClick={() => { setSelected(e.spec.id); fillExamForm(e); }}><Pencil size={13} /></button>
                <button className="btn-mini danger" onClick={async () => {
                  if (confirm(`Удалить экзамен «${e.spec.title}»? Карточка в материалах тоже будет удалена.`)) {
                    await adminAction('exam:delete', { id: e.spec.id });
                    if (selected === e.spec.id) setSelected(null);
                    await load(); await reload();
                  }
                }}><Trash2 size={13} /></button>
              </div>
            ))}
            {!exams.length && <div className="empty">Экзаменов нет. Создайте первый справа.</div>}
          </div>
          <div className="add-box">
            <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>{examForm.id ? 'Редактировать экзамен' : 'Новый экзамен'}</h3>
            <label className="field">Название экзамена<input value={examForm.title} onChange={e => setExamForm({ ...examForm, title: e.target.value })} /></label>
            <label className="field">Описание (для карточки)<input value={examForm.description} onChange={e => setExamForm({ ...examForm, description: e.target.value })} placeholder="Кратко: что проверяет экзамен" /></label>
            <div className="form-grid">
              <label className="field">Доступ для роли
                <select value={examForm.access} onChange={e => setExamForm({ ...examForm, access: e.target.value })}>
                  {ACCESS_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
              <label className="field">Вопросов в билете <small>0 — все {poolSize || 'из банка'}</small>
                <input type="number" min="0" max="500" value={examForm.questionCount} onChange={e => setExamForm({ ...examForm, questionCount: Number(e.target.value) })} />
              </label>
            </div>
            <div className="form-grid">
              <label className="field">Порог зачёта, % <small>0 — по баллам</small>
                <input type="number" min="0" max="100" value={examForm.passPercent} onChange={e => setExamForm({ ...examForm, passPercent: Number(e.target.value) })} />
              </label>
              <label className="field">Проходной балл <small>Если % = 0</small>
                <input type="number" min="0" value={examForm.minScore} onChange={e => setExamForm({ ...examForm, minScore: Number(e.target.value) })} />
              </label>
            </div>
            <div className="form-grid">
              <label className="field">Лимит времени (мин) <small>0 — без таймера</small>
                <input type="number" min="0" max="240" value={examForm.timeLimitMin} onChange={e => setExamForm({ ...examForm, timeLimitMin: Number(e.target.value) })} />
              </label>
              <label className="field">Попыток <small>1–20</small>
                <input type="number" min="1" max="20" value={examForm.attemptLimit} onChange={e => setExamForm({ ...examForm, attemptLimit: Number(e.target.value) })} />
              </label>
            </div>
            <div className="form-grid">
              <label className="field">Пауза между попытками (мин) <small>0 — сразу</small>
                <input type="number" min="0" max="1440" value={examForm.retryDelayMin} onChange={e => setExamForm({ ...examForm, retryDelayMin: Number(e.target.value) })} />
              </label>
              <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 22 }}>
                <input type="checkbox" checked={examForm.published} onChange={e => setExamForm({ ...examForm, published: e.target.checked })} />
                Опубликован для курсантов
              </label>
            </div>
            <div className="exam-calc">
              Итог: билет <b>{effCount || '—'}</b> вопр. · зачёт от <b>{effMin || '—'}</b> правильных
            </div>
            {error && <p className="profile-error">{error}</p>}
            <div className="row-buttons">
              <button className="btn btn-primary" onClick={saveExam} disabled={busy || !examForm.title.trim()}>
                <Save size={15} /> {examForm.id ? 'Сохранить экзамен' : 'Создать экзамен'}
              </button>
              {examForm.id && <button className="btn-mini" onClick={() => setExamForm(EMPTY_EXAM)}>Новый</button>}
            </div>
          </div>
        </div>
      </div>

      {current && (
        <div className="two-col">
          <div className="panel">
            <div className="panel-title">
              <h2>Вопросы «{current.spec.title}» <span className="count">{displayedQuestions.length}</span></h2>
              <button
                className={`btn-mini ${onlyHard ? 'is-active' : ''}`}
                onClick={() => setOnlyHard(v => !v)}
                title="Показать вопросы с долей ошибок от 30%"
              >
                <Filter size={13} /> {onlyHard ? 'Только сложные ✓' : 'Сложные вопросы'}
              </button>
            </div>
            <div className="q-edit-list">
              {displayedQuestions.map(q => (
                <div className="q-edit-row" key={q.id}>
                  <span className="q-edit-num">{q.idx + 1}</span>
                  <span className="q-edit-text">
                    {q.text.slice(0, 90)}
                    {q.stats?.asked > 0 && (
                      <em className={q.stats.wrongPct >= 40 ? 'hard-badge' : ''}>
                        {' '}· ошибок {q.stats.wrong}/{q.stats.asked} ({q.stats.wrongPct}%)
                      </em>
                    )}
                  </span>
                  <button className="btn-mini" title="Дублировать" onClick={() => setQForm({ id: '', text: q.text + ' (копия)', options: [...q.options], answer: q.answer, explanation: q.explanation || '' })}><Copy size={13} /></button>
                  <button className="btn-mini" onClick={() => setQForm({ id: q.id, text: q.text, options: [...q.options], answer: q.answer, explanation: q.explanation || '' })}><Pencil size={13} /></button>
                  <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить вопрос?')) { await adminAction('exam:question:delete', { examId: current.spec.id, id: q.id }); await load(); await reload(); } }}><Trash2 size={13} /></button>
                </div>
              ))}
              {!displayedQuestions.length && (
                <div className="empty">{onlyHard ? 'Сложных вопросов (от 30% ошибок) пока нет.' : 'Вопросов нет.'}</div>
              )}
            </div>
          </div>

          <div className="panel">
            <h2>{qForm.id ? 'Редактировать вопрос' : qForm.text.endsWith('(копия)') ? 'Новый вопрос (копия)' : 'Новый вопрос'}</h2>
            <label className="field">Текст вопроса<textarea rows={2} value={qForm.text} onChange={e => setQForm({ ...qForm, text: e.target.value })} /></label>
            {qForm.options.map((o, i) => (
              <label className="field" key={i}>
                Вариант {i + 1}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="radio" name="correct" checked={qForm.answer === i} onChange={() => setQForm({ ...qForm, answer: i })} style={{ flex: 'none' }} />
                  <input value={o} onChange={e => setQForm({ ...qForm, options: qForm.options.map((x, k) => k === i ? e.target.value : x) })} placeholder={`Вариант ${i + 1}`} />
                  {qForm.options.length > 2 && <button className="btn-mini danger" onClick={() => { const opts = qForm.options.filter((_, k) => k !== i); const ans = qForm.answer === i ? 0 : (qForm.answer > i ? qForm.answer - 1 : qForm.answer); setQForm({ ...qForm, options: opts, answer: ans }); }}><X size={12} /></button>}
                </div>
              </label>
            ))}
            <button className="btn-mini" onClick={() => setQForm({ ...qForm, options: [...qForm.options, ''] })}><Plus size={13} /> Добавить вариант</button>
            <label className="field" style={{ marginTop: 12 }}>Пояснение (разбор ошибки)<textarea rows={2} value={qForm.explanation} onChange={e => setQForm({ ...qForm, explanation: e.target.value })} /></label>
            {error && <p className="profile-error">{error}</p>}
            <div className="row-buttons" style={{ marginTop: 10 }}>
              <button className="btn btn-primary" onClick={saveQuestion} disabled={busy}><Check size={15} /> {qForm.id ? 'Сохранить вопрос' : 'Добавить вопрос'}</button>
              {qForm.id && <button className="btn-mini" onClick={() => setQForm(EMPTY_Q)}>Отмена</button>}
            </div>
            <div style={{ marginTop: 18, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <label className="field">Импорт вопросов из JSON (заменит текущие)
                <textarea rows={4} value={importJson} onChange={e => setImportJson(e.target.value)} placeholder='[{"text":"...","options":["a","b"],"answer":0,"explanation":"..."}]' />
              </label>
              <button className="btn-mini" onClick={async () => {
                if (!importJson.trim()) return;
                const r = await adminAction('exam:import', { examId: current.spec.id, json: importJson }, true);
                if (r?.ok) setImportJson('');
                setError(r?.ok ? '' : (r?.error || 'Ошибка импорта'));
                await load(); await reload();
              }}>
                <Upload size={13} /> Импортировать
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
