'use client';

import { useEffect, useState } from 'react';
import { Pause, Timer } from 'lucide-react';

const TIMERS_KEY = 'auvd-atlas-timers-v1';

const SHORT_LABELS = {
  main: 'Задержание',
  prelim: 'Предварит.',
  lawyer: 'Адвокат',
  call: 'Звонок',
  govReply: 'Ответ СК',
  govArrive: 'Приезд СК',
};

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function readActiveTimers() {
  try {
    const saved = JSON.parse(localStorage.getItem(TIMERS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return [];
    const now = Date.now();
    const list = [];
    for (const [key, t] of Object.entries(saved)) {
      if (!t || !t.running) continue;
      const elapsed = t.updatedAt ? Math.floor((now - t.updatedAt) / 1000) : 0;
      const left = Math.max(0, (Number(t.left) || 0) - Math.max(0, elapsed));
      if (left > 0) {
        list.push({ key, label: SHORT_LABELS[key] || t.label || 'Таймер', left, running: true });
      }
    }
    list.sort((a, b) => a.left - b.left);
    return list;
  } catch {
    return [];
  }
}

export default function FloatingTimer({ hidden = false, onOpen }) {
  const [active, setActive] = useState([]);

  useEffect(() => {
    const sync = () => setActive(readActiveTimers());
    sync();
    const onCustom = e => {
      if (e?.detail?.source === 'floating') return;
      sync();
    };
    const onStorage = e => {
      if (!e.key || e.key === TIMERS_KEY) sync();
    };
    window.addEventListener('auvd-timers-change', onCustom);
    window.addEventListener('storage', onStorage);
    const id = setInterval(() => {
      setActive(prev => (prev.length ? readActiveTimers() : prev));
    }, 1000);
    return () => {
      window.removeEventListener('auvd-timers-change', onCustom);
      window.removeEventListener('storage', onStorage);
      clearInterval(id);
    };
  }, []);

  if (hidden || !active.length) return null;

  const top = active[0];
  const extra = active.length - 1;
  const warn = top.left <= 60;

  const pauseTop = e => {
    e.stopPropagation();
    try {
      const saved = JSON.parse(localStorage.getItem(TIMERS_KEY) || 'null');
      if (!saved || !saved[top.key]) return;
      const now = Date.now();
      const t = saved[top.key];
      const elapsed = t.updatedAt ? Math.floor((now - t.updatedAt) / 1000) : 0;
      saved[top.key] = {
        ...t,
        left: Math.max(0, (Number(t.left) || 0) - Math.max(0, elapsed)),
        running: false,
        updatedAt: now,
      };
      localStorage.setItem(TIMERS_KEY, JSON.stringify(saved));
      window.dispatchEvent(new CustomEvent('auvd-timers-change', { detail: { source: 'floating' } }));
      setActive(readActiveTimers());
    } catch {}
  };

  return (
    <div
      className={`floating-timer ${warn ? 'is-warn' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.()}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(); } }}
      title="Открыть «Задержание и арест»"
    >
      <Timer size={15} className="floating-timer-ico" />
      <span className="floating-timer-label">{top.label}</span>
      <b className="floating-timer-val">{fmtClock(top.left)}</b>
      {extra > 0 && <span className="floating-timer-more">+{extra}</span>}
      <button
        type="button"
        className="floating-timer-btn"
        onClick={pauseTop}
        title="Поставить на паузу"
        aria-label="Поставить таймер на паузу"
      >
        <Pause size={12} />
      </button>
    </div>
  );
}
