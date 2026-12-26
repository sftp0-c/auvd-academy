'use client';

import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ROLE_LABELS, ACCESS_OPTIONS, USER_ROLES, accessLabel, roleLabel } from '@/lib/roles';

export { ROLE_LABELS, ACCESS_OPTIONS, USER_ROLES, accessLabel, roleLabel };

export const TYPE_LABELS = {
  lecture: 'Лекция', exam: 'Экзамен', news: 'Новость', guide: 'Документ', junior: 'Рядовой состав', hidden: 'Скрыто',
};

export const STATUS_LABELS = {
  pending: 'Ожидает', approved: 'Одобрена', rejected: 'Отклонена', completed: 'Завершена',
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

export function SectionHead({ overline, title, sub, children }) {
  return (
    <div className="section-head">
      <div>
        <span className="overline">{overline}</span>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Поиск по материалам...' }) {
  return (
    <label className="searchbox" style={{ marginBottom: 20 }}>
      <Search size={17} />
      <input placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
      {value && (
        <button type="button" className="search-clear" onClick={() => onChange('')} aria-label="Очистить">
          <X size={13} />
        </button>
      )}
    </label>
  );
}

// Плавный счётчик чисел для статистики
export function CountUp({ value, duration = 700, className = '' }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return undefined;
    let raf = 0;
    const start = performance.now();
    const tick = now => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return <span className={className}>{display}</span>;
}
