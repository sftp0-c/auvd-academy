'use client';

import { useEffect, useState } from 'react';
import { Snowflake } from 'lucide-react';

const KEY = 'auvd-seasonal-fx';

export default function SeasonalFx() {
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(KEY);
      setOn(v === null ? true : v === '1');
    } catch {
      setOn(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  }, [on, ready]);

  const flakes = Array.from({ length: 36 }, (_, i) => i);

  return (
    <>
      <button
        type="button"
        className={`seasonal-toggle ${on ? 'is-on' : ''}`}
        onClick={() => setOn(v => !v)}
        title={on ? 'Выключить новогодний эффект' : 'Включить новогодний эффект'}
        aria-pressed={on}
      >
        <Snowflake size={16} />
        <span className="seasonal-toggle-label">{on ? 'Снег вкл' : 'Снег выкл'}</span>
      </button>

      {on && (
        <div className="seasonal-fx" aria-hidden="true">
          <div className="seasonal-garland">
            {Array.from({ length: 28 }, (_, i) => (
              <span key={i} className={`garland-bulb c${i % 5}`} style={{ animationDelay: `${(i % 7) * 0.18}s` }} />
            ))}
          </div>
          <div className="seasonal-snow">
            {flakes.map((i) => (
              <span
                key={i}
                className="snowflake"
                style={{
                  left: `${(i * 37) % 100}%`,
                  animationDuration: `${9 + (i % 7) * 2}s`,
                  animationDelay: `${(i % 10) * 0.7}s`,
                  fontSize: `${10 + (i % 4) * 4}px`,
                  opacity: 0.35 + (i % 5) * 0.1,
                }}
              >
                ❄
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
