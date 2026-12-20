'use client';

import { Search } from 'lucide-react';

export const ROLE_LABELS = {
  guest: 'Гость',
  cadet: 'Курсант',
  instructor: 'Инструктор',
  leadership: 'Руководство',
  admin: 'Администратор',
  public: 'Все',
};

export const TYPE_LABELS = {
  lecture: 'Лекция',
  exam: 'Экзамен',
  news: 'Новость',
  guide: 'Документ',
  junior: 'Рядовой состав',
};

export const STATUS_LABELS = {
  pending: 'Ожидает',
  approved: 'Одобрена',
  rejected: 'Отклонена',
  completed: 'Завершена',
};

export const EXAM_IDS = ['exam-start', 'exam-law', 'exam-events'];

export function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}

export function fmtDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m} мин ${String(r).padStart(2, '0')} с` : `${r} с`;
}

export function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || 'АУ';
}

export function SectionHead({ overline, title, sub }) {
  return (
    <div className="section-head">
      <div>
        <span className="overline">{overline}</span>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Поиск по материалам...' }) {
  return (
    <label className="searchbox" style={{ marginBottom: 20 }}>
      <Search size={17} />
      <input placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
}
