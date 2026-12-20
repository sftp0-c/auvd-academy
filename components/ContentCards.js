'use client';

import { useState } from 'react';
import {
  Bookmark, BookmarkCheck, ChevronRight, ClipboardCheck,
  Dumbbell, ExternalLink, LockKeyhole,
} from 'lucide-react';
import VideoPlayer, { parseVideoUrl } from './VideoPlayer';
import { withBase } from '@/lib/basePath';
import { EXAM_IDS, ROLE_LABELS, TYPE_LABELS } from './ui';

export function Card({ item, onExam, index = 0, bookmarks = [], onBookmark, onView }) {
  const video = parseVideoUrl(item.url);
  const saved = bookmarks.some(b => b.kind === 'content' && b.ref === item.id);
  const [opened, setOpened] = useState(false);
  const isExam = item.type === 'exam' && (EXAM_IDS.includes(item.id) || String(item.id || '').startsWith('exam-'));

  return (
    <article className="card" style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}>
      <div className="card-top">
        <span className={`eyebrow ${item.type}`}>{TYPE_LABELS[item.type] || item.type}</span>
        <span className="card-top-right">
          {onBookmark && (
            <button
              className={`card-bookmark ${saved ? 'is-saved' : ''}`}
              title={saved ? 'Убрать из закладок' : 'В закладки'}
              onClick={() => onBookmark({ kind: 'content', ref: item.id, title: item.title })}
            >
              {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            </button>
          )}
          <span className="access"><LockKeyhole size={12} /> {ROLE_LABELS[item.access] || item.access}</span>
        </span>
      </div>
      <h3>{item.title}</h3>
      <p>{item.description}</p>

      {(item.body || video) && (
        <details onToggle={e => {
          if (e.currentTarget.open && !opened) { setOpened(true); onView?.(item.id); }
        }}>
          <summary>
            {video ? 'Смотреть лекцию и читать' : 'Читать материал'} <ChevronRight size={14} />
          </summary>
          {video && <VideoPlayer url={item.url} title={item.title} cover={item.cover} />}
          {item.body && <div className="card-body">{item.body}</div>}
        </details>
      )}

      {isExam && (
        <div className="exam-card-actions">
          <button className="exam-start-btn" onClick={() => onExam?.(item.id, 'exam')}>
            Пройти тест <ClipboardCheck size={15} />
          </button>
          <button className="train-btn" onClick={() => onExam?.(item.id, 'train')} title="Тренировка: 10 случайных вопросов без влияния на попытки">
            <Dumbbell size={14} /> Тренировка
          </button>
        </div>
      )}

      {item.type !== 'exam' && (
        item.url ? (
          <a className="card-link" href={withBase(item.url)} target="_blank" rel="noreferrer">
            {video ? `Открыть (${video.label})` : 'Открыть источник'} <ExternalLink size={13} />
          </a>
        ) : <small className="muted">Материал на сайте</small>
      )}
    </article>
  );
}

export default function Cards({ items, empty, onExam, bookmarks = [], onBookmark, onView }) {
  if (!items.length) return <div className="panel empty">{empty}</div>;
  return (
    <div className="cards">
      {items.map((c, i) => (
        <Card key={c.id} item={c} onExam={onExam} index={i} bookmarks={bookmarks} onBookmark={onBookmark} onView={onView} />
      ))}
    </div>
  );
}
