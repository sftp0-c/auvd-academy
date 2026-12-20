'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Bookmark, ChevronRight, ClipboardCheck, Trophy } from 'lucide-react';
import { ROLE_LABELS, SectionHead, fmtDate, fmtDuration, initials } from './ui';

export default function ProfileTab({ data, go }) {
  const member = data.member;
  const results = (data.results || []).filter(r => !member || r.memberId === member.id);
  const views = data.views || [];
  const bookmarks = data.bookmarks || [];
  const content = data.content || [];
  const examState = data.examState || {};

  const exams = content.filter(c => c.type === 'exam');
  const passed = exams.filter(e => examState[e.id]?.passed).length;
  const pct = exams.length ? Math.round((passed / exams.length) * 100) : 0;

  const bestByExam = useMemo(() => {
    const m = {};
    for (const r of results) {
      const p = Math.round((r.score / Math.max(1, r.maxScore)) * 100);
      if (!m[r.examTitle] || p > m[r.examTitle]) m[r.examTitle] = p;
    }
    return m;
  }, [results]);

  const viewedIds = new Set(views.map(v => v.contentId));
  const reading = content.filter(c => c.type === 'lecture' || c.type === 'guide' || c.type === 'junior');
  const readCount = reading.filter(c => viewedIds.has(c.id)).length;
  const readPct = reading.length ? Math.round((readCount / reading.length) * 100) : 0;

  return (
    <>
      <SectionHead overline="ЛИЧНЫЙ КАБИНЕТ" title="Мой профиль" sub="Прогресс обучения, результаты экзаменов и закладки." />

      {!member ? (
        <div className="panel empty">
          <p style={{ margin: '0 0 14px' }}>Войдите в аккаунт, чтобы увидеть личный прогресс.</p>
          <Link className="btn btn-primary" href="/login">Войти <ArrowRight size={15} /></Link>
        </div>
      ) : (
        <>
          <div className="profile-hero">
            <div className="profile-hero-avatar">
              {member.avatarData ? <img src={member.avatarData} alt="" /> : initials(member.characterName || member.name)}
            </div>
            <div className="profile-hero-info">
              <h2>{member.characterName || member.name}</h2>
              <p>
                {member.rank || ROLE_LABELS[member.role]}
                {member.department ? ` · ${member.department}` : ''}
                {member.staticId ? ` · статик ${member.staticId}` : ''}
              </p>
            </div>
            <div className="profile-ring" style={{ '--p': pct }}>
              <svg viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" />
                <circle cx="40" cy="40" r="34" className="ring-fill" style={{ strokeDasharray: `${(pct / 100) * 213.6} 213.6` }} />
              </svg>
              <span>{pct}%</span>
            </div>
          </div>

          <div className="progress-cards">
            <div className="progress-card">
              <div className="progress-card-head"><ClipboardCheck size={17} /> Экзамены сданы</div>
              <strong>{passed} / {exams.length}</strong>
              <div className="progress-bar"><i style={{ width: `${pct}%` }} /></div>
              <small>Проходной порог — 90% по каждому тесту</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><BookOpen size={17} /> Материалы изучены</div>
              <strong>{readCount} / {reading.length}</strong>
              <div className="progress-bar"><i style={{ width: `${readPct}%` }} /></div>
              <small>Открытые лекции и документы</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><Trophy size={17} /> Попыток тестов</div>
              <strong>{results.length}</strong>
              <small>Записано результатов в журнале</small>
            </div>
            <div className="progress-card">
              <div className="progress-card-head"><Bookmark size={17} /> В закладках</div>
              <strong>{bookmarks.length}</strong>
              <small>Сохранённые материалы и документы</small>
            </div>
          </div>

          <div className="two-col" style={{ marginTop: 18 }}>
            <div className="panel">
              <h2>Результаты по экзаменам</h2>
              {exams.length ? exams.map(e => {
                const st = examState[e.id];
                const best = bestByExam[e.title];
                return (
                  <div className="list-row" key={e.id}>
                    <ClipboardCheck size={18} />
                    <span className="grow">
                      <b>{e.title}</b>
                      <small>
                        {st?.passed ? 'Сдан' : st?.attempts ? `Попыток: ${st.attempts}` : 'Не начат'}
                        {typeof best === 'number' ? ` · лучший результат ${best}%` : ''}
                      </small>
                    </span>
                    {st?.passed
                      ? <span className="pill approved">Зачёт</span>
                      : <span className="pill pending">В процессе</span>}
                  </div>
                );
              }) : <div className="empty">Экзамены не найдены.</div>}
              <button className="btn-mini" style={{ marginTop: 12 }} onClick={() => go('exams')}>
                Перейти к экзаменам <ChevronRight size={14} />
              </button>
            </div>

            <div className="panel">
              <h2>Последние результаты</h2>
              {results.length ? results.slice(-8).reverse().map(r => (
                <div className="list-row" key={r.id}>
                  <span className="grow">
                    <b>{r.examTitle}</b>
                    <small>
                      {fmtDate(r.createdAt)} · {r.status === 'passed' ? 'Зачёт' : r.status === 'failed' ? 'Незачёт' : 'Записан'}
                      {r.durationSec ? ` · ${fmtDuration(r.durationSec)}` : ''}
                    </small>
                  </span>
                  <strong className="score">{r.score}/{r.maxScore}</strong>
                </div>
              )) : <div className="empty">Результатов пока нет.</div>}
            </div>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <h2>Мои закладки</h2>
            {bookmarks.length ? bookmarks.map(b => (
              <div className="list-row" key={b.id}>
                <Bookmark size={16} />
                <span className="grow">
                  <b>{b.title}</b>
                  <small>{b.kind === 'doc' ? 'Документ базы знаний' : b.kind === 'term' ? 'Термин' : 'Материал'}</small>
                </span>
                {b.kind === 'doc' && (
                  <button className="btn-mini" onClick={() => { window.location.hash = ''; go('kb'); }}>Открыть</button>
                )}
              </div>
            )) : <div className="empty">Закладок пока нет. Добавляйте документы из базы знаний и материалы.</div>}
          </div>
        </>
      )}
    </>
  );
}
