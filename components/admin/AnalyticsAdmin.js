'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Download, X } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

export default function AnalyticsAdmin({ adminAction, onAddToGlossary }) {
  const [stats, setStats] = useState(null);
  const [days, setDays] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch(`/api/admin?what=analytics${days ? `&days=${days}` : ''}`, { cache: 'no-store' });
      const j = await r.json();
      if (r.ok) setStats(j);
    } catch {}
  }, [days]);

  useEffect(() => { load(); }, [load]);

  if (!stats) return <div className="panel empty">Загрузка аналитики...</div>;
  const c = stats.counts || {};
  const hard = stats.hardQuestions || [];
  const unanswered = stats.atlasUnanswered || [];

  return (
    <div>
      <div className="panel" style={{ marginBottom: 14, padding: '10px 14px' }}>
        <div className="users-toolbar" style={{ margin: 0 }}>
          <b style={{ fontSize: 12.5 }}>Период:</b>
          {[[0, 'За всё время'], [7, '7 дней'], [30, '30 дней'], [90, '90 дней']].map(([d, label]) => (
            <button key={d} className={`btn-mini ${days === d ? 'is-active' : ''}`} onClick={() => setDays(d)} style={days === d ? { borderColor: 'var(--primary)', color: 'var(--primary)', background: 'var(--primary-soft)' } : undefined}>{label}</button>
          ))}
          <span className="muted" style={{ fontSize: 11.5 }}>результаты за период: {c.resultsRange ?? c.results ?? 0} из {c.results ?? 0}</span>
        </div>
      </div>

      <div className="stats" style={{ marginTop: 0 }}>
        {[
          ['Пользователей', c.users], ['Курсантов 1 курса', c.cadets1], ['Курсантов 2 курса', c.cadets2],
          ['Состава (инстр./рук.)', c.staff], ['В архиве', c.archived], ['Материалов', c.content],
          ['Экзаменов', c.exams], ['Заявок', c.applications], ['Отчётов', c.reports],
          ['Результатов', c.results],
        ].map(([label, val]) => (
          <div className="stat" key={label}><small>{label.toUpperCase()}</small><strong>{val ?? 0}</strong></div>
        ))}
      </div>

      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-title" style={{ marginBottom: 0 }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>Экспорт отчётности (CSV / Excel)</h2>
            <small className="muted">Кодировка UTF-8 (BOM), разделитель «;» — открывается сразу в Excel с кириллицей.</small>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <a className="btn-mini" href={withBase('/api/export?what=members')}><Download size={13} /> Состав</a>
            <a className="btn-mini" href={withBase('/api/export?what=results')}><Download size={13} /> Результаты тестов</a>
            <a className="btn-mini" href={withBase('/api/export?what=ranks')}><Download size={13} /> Журнал баллов</a>
            <a className="btn-mini" href={withBase('/api/export?what=applications')}><Download size={13} /> Заявки / тикеты</a>
          </div>
        </div>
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
