'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapIcon, MapPin, ZoomIn, ZoomOut, RotateCcw, Search, X, Crosshair } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

const COLOR_STYLES = {
  blue: { bg: '#2563eb', ring: 'rgba(37,99,235,.28)' },
  green: { bg: '#059669', ring: 'rgba(5,150,105,.28)' },
  pink: { bg: '#ec4899', ring: 'rgba(236,72,153,.28)' },
  cyan: { bg: '#0891b2', ring: 'rgba(8,145,178,.28)' },
  red: { bg: '#dc2626', ring: 'rgba(220,38,38,.28)' },
  amber: { bg: '#d97706', ring: 'rgba(217,119,6,.28)' },
  purple: { bg: '#7c3aed', ring: 'rgba(124,58,237,.28)' },
};

export default function MapTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [hover, setHover] = useState(null);
  const dragRef = useRef(null);
  const stageRef = useRef(null);

  useEffect(() => {
    apiFetch('/api/map', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => setData(j))
      .catch(() => setData({ image: '/maps/tagansky-law-map.png', points: [], title: 'Карта', note: '' }))
      .finally(() => setLoading(false));
  }, []);

  const points = data?.points || [];
  const kinds = useMemo(() => ['all', ...Array.from(new Set(points.map(p => p.kind).filter(Boolean)))], [points]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return points.filter(p => {
      if (filter !== 'all' && p.kind !== filter) return false;
      if (!s) return true;
      return `${p.title} ${p.short || ''} ${p.description || ''} ${p.kind || ''}`.toLowerCase().includes(s);
    });
  }, [points, q, filter]);

  const clampZoom = z => Math.max(1, Math.min(3.5, Math.round(z * 100) / 100));
  const changeZoom = z => {
    const nz = clampZoom(z);
    setZoom(nz);
    if (nz === 1) setOffset({ x: 0, y: 0 });
  };

  const onPointerDown = e => {
    if (e.button !== 0) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = e => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (zoom > 1) {
      const lim = 500 * (zoom - 1);
      setOffset({ x: Math.max(-lim, Math.min(lim, d.ox + dx)), y: Math.max(-lim, Math.min(lim, d.oy + dy)) });
    }
  };
  const onPointerUp = () => { dragRef.current = null; };

  const onWheel = e => {
    if (!e.ctrlKey && !e.metaKey && zoom === 1) return; // не мешаем прокрутке страницы
    e.preventDefault();
    changeZoom(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  };

  const focusPoint = p => {
    setSelected(p);
    setZoom(2);
    setOffset({ x: (50 - p.x) * 6.5, y: (50 - p.y) * 6.5 });
  };

  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); };

  if (loading) return <div className="kb-loading"><span className="spinner" /> Загрузка карты...</div>;

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">СЛУЖЕБНАЯ КАРТА</span>
          <h1>{data?.title || 'Карта Таганского округа'}</h1>
          <p>{data?.note || 'Учебная карта-схема постов и объектов УВД.'}</p>
        </div>
        <div className="map-tools">
          <button className="btn-mini" onClick={() => changeZoom(zoom + 0.35)} title="Приблизить"><ZoomIn size={14} /></button>
          <button className="btn-mini" onClick={() => changeZoom(zoom - 0.35)} title="Отдалить"><ZoomOut size={14} /></button>
          <button className="btn-mini" onClick={reset} title="Сбросить масштаб"><RotateCcw size={14} /></button>
          <span className="map-zoom">{Math.round(zoom * 100)}%</span>
        </div>
      </div>

      <div className="map-layout">
        <div className="map-stage-wrap">
          <div className="map-stage" ref={stageRef}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onWheel={onWheel}
            style={{ cursor: zoom > 1 ? 'grab' : 'default' }}>
            <div className="map-inner" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
              <img
                src={withBase(data?.image || '/maps/tagansky-law-map.png')}
                alt="Карта Таганского округа"
                draggable={false}
                onError={e => { e.currentTarget.style.display = 'none'; }}
              />
              {shown.map(p => {
                const st = COLOR_STYLES[p.color] || COLOR_STYLES.blue;
                const on = selected?.id === p.id || hover?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`map-pin ${on ? 'is-active' : ''}`}
                    style={{ left: `${p.x}%`, top: `${p.y}%`, '--pin-color': st.bg, '--pin-ring': st.ring }}
                    onClick={e => { e.stopPropagation(); if (!dragRef.current?.moved) setSelected(p); }}
                    onMouseEnter={() => setHover(p)}
                    onMouseLeave={() => setHover(null)}
                    title={p.title}
                    aria-label={p.title}
                  >
                    <span className="map-pin-dot"><MapPin size={14} /></span>
                    <span className="map-pin-label">{p.short || p.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="map-hint">
            <Crosshair size={13} /> Колесо мыши с Ctrl — масштаб, перетаскивание — сдвиг карты. Нажмите на метку, чтобы открыть описание.
          </div>
        </div>

        <aside className="map-side">
          <label className="searchbox" style={{ width: '100%', marginBottom: 10 }}>
            <Search size={15} />
            <input placeholder="Поиск по объектам..." value={q} onChange={e => setQ(e.target.value)} />
            {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Очистить"><X size={13} /></button>}
          </label>
          <div className="map-filters">
            {kinds.map(k => (
              <button key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
                {k === 'all' ? 'Все' : k}
              </button>
            ))}
          </div>

          {selected ? (
            <div className="map-card">
              <button className="map-card-close" onClick={() => setSelected(null)} aria-label="Закрыть"><X size={14} /></button>
              <span className="map-card-kind" style={{ background: (COLOR_STYLES[selected.color] || COLOR_STYLES.blue).bg }}>{selected.kind || 'объект'}</span>
              <h3>{selected.title}</h3>
              {selected.description && <p>{selected.description}</p>}
              <button className="btn-mini" onClick={() => focusPoint(selected)}><Crosshair size={13} /> Показать на карте</button>
            </div>
          ) : (
            <div className="map-card map-card--empty">
              <MapIcon size={26} />
              <p>Выберите метку на карте или в списке ниже.</p>
            </div>
          )}

          <div className="map-list">
            {shown.length === 0 && <div className="empty">Ничего не найдено.</div>}
            {shown.map(p => {
              const st = COLOR_STYLES[p.color] || COLOR_STYLES.blue;
              return (
                <button key={p.id} className={`map-list-row ${selected?.id === p.id ? 'is-active' : ''}`}
                  onClick={() => focusPoint(p)} onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)}>
                  <span className="map-list-dot" style={{ background: st.bg }} />
                  <span className="map-list-main">
                    <b>{p.short || p.title}</b>
                    <small>{p.title}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </>
  );
}
