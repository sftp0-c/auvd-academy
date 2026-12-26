'use client';

import { useState } from 'react';
import { Check, Copy, Users } from 'lucide-react';
import { SectionHead, fmtDate } from './ui';

export default function InterviewsTab({ data, candidate, setCandidate, scores, setScores, notes, setNotes, busy, postAction }) {
  const [copiedId, setCopiedId] = useState('');
  const criteria = (data.criteria && data.criteria.length ? data.criteria : [
    { id: 'c1', title: 'RP-термины', max: 5 },
    { id: 'c2', title: 'Законодательство', max: 5 },
    { id: 'c3', title: 'Служебные ситуации', max: 5 },
    { id: 'c4', title: 'Коммуникация', max: 5 },
    { id: 'c5', title: 'Дисциплина', max: 5 },
  ]);
  const maxTotal = criteria.reduce((s, c) => s + (Number(c.max) || 0), 0);
  const sc = criteria.map((_, i) => Number(scores[i] ?? 0));

  return (
    <>
      <SectionHead overline="КАДРОВЫЙ ОТБОР" title="Обзвоны" sub="Единые вопросы и проверяемый оценочный лист." />
      <div className="two-col">
        <div className="panel">
          <h2>Контрольные вопросы</h2>
          <ol className="questions">
            {(data.interviewQuestions || []).map((q, i) => <li key={q.id || i}>{q.text || q}</li>)}
          </ol>
          <p className="warning">Перед официальным обзвоном сверяйте вопросы с актуальными правилами сервера.</p>
        </div>
        <div className="panel">
          <h2>Оценочный лист</h2>
          <label className="field">
            ФИО / ник кандидата
            <input value={candidate} onChange={e => setCandidate(e.target.value)} placeholder="Имя Фамилия" />
          </label>
          {criteria.map((c, i) => (
            <div className="criterion" key={c.id || i}>
              <div>
                <b>{c.title}</b>
                <small>От 0 до {c.max}</small>
              </div>
              <input
                type="range" min="0" max={c.max} value={sc[i] ?? 0}
                onChange={e => { const next = [...sc]; next[i] = Number(e.target.value); setScores(next); }}
              />
              <strong>{sc[i] ?? 0}</strong>
            </div>
          ))}
          <div className="total">
            <span>ИТОГ</span>
            <strong>{sc.reduce((a, b) => a + b, 0)}/{maxTotal}</strong>
          </div>
          <label className="field">
            Примечания
            <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
          </label>
          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={async () => {
              if (await postAction('interview:add', { candidate, scores: sc, notes })) {
                setCandidate(''); setNotes('');
              }
            }}
          >
            Сохранить протокол <Check size={15} />
          </button>
        </div>
      </div>
      <div className="section-head compact" style={{ marginTop: 30 }}>
        <h2>Проведённые обзвоны</h2>
      </div>
      <div className="panel">
        {(data.interviews || []).length ? data.interviews.map(it => (
          <div className="list-row" key={it.id}>
            <Users size={18} />
            <span className="grow"><b>{it.candidate}</b><small>{fmtDate(it.createdAt)} · {it.notes || 'Без примечаний'}</small></span>
            <strong className="score">{it.total}/{it.maxTotal || maxTotal}</strong>
            <button
              type="button"
              className="btn-mini"
              title="Скопировать протокол для Discord"
              onClick={async () => {
                const lines = [
                  `**Протокол обзвона**`,
                  `• **Кандидат:** ${it.candidate || '—'}`,
                  `• **Дата:** ${fmtDate(it.createdAt)}`,
                  `• **Итог:** ${it.total}/${it.maxTotal || maxTotal}`,
                ];
                if (it.notes) lines.push(`• **Примечания:** ${it.notes}`);
                try {
                  await navigator.clipboard.writeText(lines.join('\n'));
                  setCopiedId(it.id);
                  setTimeout(() => setCopiedId(prev => (prev === it.id ? '' : prev)), 1600);
                } catch {}
              }}
            >
              {copiedId === it.id ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Discord</>}
            </button>
          </div>
        )) : <div className="empty">Протоколов пока нет.</div>}
      </div>
    </>
  );
}
