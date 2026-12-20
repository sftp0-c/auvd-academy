'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';

export default function AnalyticsAdmin({ adminAction, onAddToGlossary }) {
  const [stats, setStats] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch('/api/admin?what=analytics', { cache: 'no-store' });
      const j = await r.json();
      if (r.ok) setStats(j);
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!stats) return <div className="panel empty">Загрузка аналитики...</div>;
  const c = stats.counts || {};
  const hard = stats.hardQuestions || [];
  const unanswered = stats.atlasUnanswered || [];

  return (
    <div>
      <div className="stats" style={{ marginTop: 0 }}>
        {[
          ['Пользователей', c.users], ['Курсантов', c.cadets], ['Материалов', c.content],
          ['Экзаменов', c.exams], ['Заявок', c.applications], ['Отчётов', c.reports],
          ['Результатов', c.results],
        ].map(([label, val]) => (
          <div className="stat" key={label}><small>{label.toUpperCase()}</small><strong>{val ?? 0}</strong></div>
        ))}
      </div>

      <div className="two-col">
        <div className="panel">
          <h2>Сдаваемость экзаменов</h2>
          {Object.keys(stats.byExam || {}).length ? Object.entries(stats.byExam).map(([title, v]) => (
            <div className="list-row" key={title}>
              <span className="grow"><b>{title}</b><small>Попыток: {v.attempts} · Сдано: {v.passed} · Лучший результат: {v.best}%</small></span>
              <div className="progress-bar" style={{ width: 120 }}><i style={{ width: `${v.attempts ? Math.round(v.passed / v.attempts * 100) : 0}%` }} /></div>
            </div>
          )) : <div className="empty">Данных пока нет.</div>}
        </div>

        <div className="panel">
          <h2>Сложные вопросы <span className="count">{hard.length}</span></h2>
          <p className="muted" style={{ marginTop: 0 }}>Вопросы с наибольшей долей ошибок на реальных экзаменах.</p>
          {hard.length ? hard.map(q => (
            <div className="list-row" key={`${q.examId}:${q.questionId}`}>
              <span className="grow">
                <b>{q.text.slice(0, 110)}{q.text.length > 110 ? '…' : ''}</b>
                <small>{q.examTitle} · ошибок: {q.wrong} из {q.asked}</small>
              </span>
              <span className={`pill ${q.wrongPct >= 50 ? 'rejected' : 'pending'}`}>{q.wrongPct}%</span>
            </div>
          )) : <div className="empty">Статистика накопится после первых сданных экзаменов.</div>}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <h2>Атлас: вопросы без ответа <span className="count">{unanswered.length}</span></h2>
        <p className="muted" style={{ marginTop: 0 }}>Что спрашивали курсанты, но база знаний и шпаргалка не нашли ответ — добавьте в глоссарий в один клик.</p>
        {unanswered.length ? unanswered.map(a => (
          <div className="list-row wrap" key={a.id}>
            <span className="grow">
              <b>{a.question}</b>
              <small>{new Date(a.createdAt).toLocaleString('ru-RU')}</small>
            </span>
            {onAddToGlossary && (
              <button className="btn-mini" onClick={() => onAddToGlossary({ id: a.id, q: a.question })}>
                <BookOpen size={13} /> В глоссарий
              </button>
            )}
            <button
              className="btn-mini danger"
              title="Скрыть вопрос"
              onClick={async () => {
                await adminAction('atlas:dismiss', { id: a.id }, true);
                await load();
              }}
            >
              <X size={13} />
            </button>
          </div>
        )) : <div className="empty">Таких вопросов нет — база знаний покрывает запросы.</div>}
      </div>
    </div>
  );
}
