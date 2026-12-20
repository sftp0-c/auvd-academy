'use client';

import { ArrowRight } from 'lucide-react';

export default function Teaser({ onClose, onGo }) {
  return (
    <div className="tz" role="dialog" aria-modal="true" aria-label="Тизер Академии УВД" data-shown="">
      <div className="tz-aura" />
      <button className="tz-skip" onClick={onClose}>Пропустить</button>
      <div className="tz-inner">
        <div className="tz-kicker">Таганский федеральный округ · RMRP</div>
        <div className="tz-logo">
          <svg width="88" height="84" viewBox="0 0 48 46" aria-hidden="true">
            <path fill="currentColor" d="M3 39 18 6h10L13 39zm18-14 8-17 15 31H34l-3-7H18z" />
          </svg>
          <span>А</span><span>У</span><span>В</span><span>Д</span>
        </div>
        <div className="tz-sub">Академия УВД</div>
        <div className="tz-words">
          <span>Учись.</span>
          <span>Сдавай.</span>
          <span><em>Служи.</em></span>
        </div>
        <div className="tz-caps">
          <span>01 · Обучение</span>
          <span>02 · Тесты</span>
          <span>03 · Кабинет</span>
          <span>04 · Атлас</span>
        </div>
        <div style={{ marginTop: 26 }}>
          <button className="btn btn-primary" onClick={onGo}>Начать обучение <ArrowRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}
