'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

const COLORS = ['blue', 'green', 'pink', 'cyan', 'red', 'amber', 'purple'];

export default function MapAdmin() {
  const [data, setData] = useState(null);
  const [points, setPoints] = useState([]);
  const [settings, setSettings] = useState({ mapImage: '', mapTitle: '', mapNote: '' });
  const [selectedId, setSelectedId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState(null);
  const stageRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/map', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) {
        setData(j);
        setPoints(j.points || []);
        setSettings({ mapImage: j.image || '', mapTitle: j.title || '', mapNote: j.note || '' });
      }
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  const post = async (action, payload = {}) => {
    setBusy(true); setErr(''); setMsg('');
    try {
      const res = await apiFetch('/api/map', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка');
      setMsg(j.message || 'Сохранено');
      return j;
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ошибка');
      return null;
    } finally { setBusy(false); }
  };

  const selected = points.find(p => p.id === selectedId) || null;
  const setSel = patch => setPoints(prev => prev.map(p => p.id === selectedId ? { ...p, ...patch } : p));

  const clickStage = e => {
    if (!selected) return;
    const r = stageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    setSel({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  };

  const onPinPointerDown = (e, p) => {
    e.stopPropagation();
    setSelectedId(p.id);
    const r = stageRef.current.getBoundingClientRect();
    const move = ev => {
      const x = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100));
      const y = Math.max(0, Math.min(100, ((ev.clientY - r.top) / r.height) * 100));
      setPoints(prev => prev.map(q => q.id === p.id ? { ...q, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : q));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDragId(null);
    };
    setDragId(p.id);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const savePoint = async () => {
    if (!selected) return;
    const r = await post('point:save', selected);
    if (r) await load();
  };

  const deletePoint = async () => {
    if (!selected || !confirm(`Удалить метку «${selected.title}»?`)) return;
    const r = await post('point:delete', { id: selected.id });
    if (r) { setSelectedId(null); await load(); }
  };

  const addPoint = () => {
    const np = { id: '', title: 'Новый объект', short: 'НО', x: 50, y: 50, color: 'blue', kind: 'объект', description: '' };
    setPoints(prev => [...prev, np]);
    setSelectedId(null);
    // сохраним сразу, чтобы получить id
    post('point:save', np).then(r => { if (r) load(); });
  };

  const saveSettings = async () => {
    const r = await post('map:settings', settings);
    if (r) await load();
  };

  const resetPoints = async () => {
    if (!confirm('Сбросить метки к стандартным? Все ваши метки будут заменены.')) return;
    const r = await post('points:reset');
    if (r) { setSelectedId(null); await load(); }
  };

  const uploadImage = async file => {
    if (!file) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', 'image');
      const res = await apiFetch('/api/upload', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка загрузки');
      setSettings(s => ({ ...s, mapImage: j.url }));
      setMsg('Изображение загружено — нажмите «Сохранить настройки карты»');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Ошибка загрузки'); }
    finally { setBusy(false); }
  };

  if (!data) return <div className="panel empty">Загрузка карты...</div>;

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <div>
            <h2>Карта округа</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>Выберите метку на карте, перетащите её или кликните по карте, чтобы задать координаты. Здесь же можно заменить изображение карты.</p>
          </div>
          <div className="row-buttons">
            <button className="btn-mini" onClick={resetPoints} disabled={busy}><RotateCcw size={13} /> Сбросить метки</button>
            <button className="btn btn-primary" onClick={savePoint} disabled={busy || !selected}><Save size={15} /> Сохранить метку</button>
          </div>
        </div>
        {msg && <div className="notice" style={{ marginBottom: 10 }}>{msg}</div>}
        {err && <div className="notice is-error" style={{ marginBottom: 10 }}>{err}</div>}
        <div className="map-admin-layout">
          <div className="map-admin-stage" ref={stageRef} onClick={clickStage}>
            <img src={withBase(settings.mapImage || data.image || '/maps/tagansky-law-map.png')} alt="Карта" draggable={false} />
            {points.map(p => (
              <button
                key={p.id || p.title}
                type="button"
                className={`map-pin map-pin--admin ${selectedId === p.id ? 'is-active' : ''} ${dragId === p.id ? 'is-dragging' : ''}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                data-color={p.color || 'blue'}
                onClick={e => e.stopPropagation()}
                onPointerDown={e => onPinPointerDown(e, p)}
              >
                <span className="map-pin-dot"><MapPin size={14} /></span>
                <span className="map-pin-label">{p.short || p.title}</span>
              </button>
            ))}
          </div>

          <div className="map-admin-side">
            <div className="map-admin-list">
              {points.map(p => (
                <button key={p.id || p.title} className={`map-list-row ${selectedId === p.id ? 'is-active' : ''}`} onClick={() => setSelectedId(p.id)}>
                  <span className={`map-list-dot map-dot--${p.color || 'blue'}`} />
                  <span className="map-list-main"><b>{p.short || p.title}</b><small>{p.title}</small></span>
                </button>
              ))}
              <button className="btn-mini" onClick={addPoint} disabled={busy}><Plus size={13} /> Добавить метку</button>
            </div>

            {selected && (
              <div className="map-admin-form">
                <label className="field">Название<input value={selected.title} onChange={e => setSel({ title: e.target.value })} /></label>
                <div className="form-grid">
                  <label className="field">Короткая метка<input value={selected.short || ''} onChange={e => setSel({ short: e.target.value })} maxLength={24} placeholder="УВД" /></label>
                  <label className="field">Тип объекта<input value={selected.kind || ''} onChange={e => setSel({ kind: e.target.value })} placeholder="штаб, объект..." /></label>
                </div>
                <div className="form-grid">
                  <label className="field">X, %<input type="number" step="0.1" value={selected.x} onChange={e => setSel({ x: Number(e.target.value) })} /></label>
                  <label className="field">Y, %<input type="number" step="0.1" value={selected.y} onChange={e => setSel({ y: Number(e.target.value) })} /></label>
                </div>
                <label className="field">Цвет
                  <select value={selected.color || 'blue'} onChange={e => setSel({ color: e.target.value })}>
                    {COLORS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="field">Описание<textarea rows={4} value={selected.description || ''} onChange={e => setSel({ description: e.target.value })} /></label>
                <button className="btn-mini danger" onClick={deletePoint} disabled={busy}><Trash2 size={13} /> Удалить метку</button>
              </div>
            )}

            <div className="map-admin-form" style={{ marginTop: 14 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>Настройки карты</h3>
              <label className="field">Заголовок<input value={settings.mapTitle} onChange={e => setSettings(s => ({ ...s, mapTitle: e.target.value }))} /></label>
              <label className="field">Описание<input value={settings.mapNote} onChange={e => setSettings(s => ({ ...s, mapNote: e.target.value }))} /></label>
              <label className="field">Изображение (URL)
                <input value={settings.mapImage} onChange={e => setSettings(s => ({ ...s, mapImage: e.target.value }))} placeholder="/maps/tagansky-law-map.png" />
              </label>
              <label className="btn-mini" style={{ display: 'inline-flex', cursor: 'pointer' }}>
                <Upload size={13} /> Загрузить другое изображение
                <input type="file" accept="image/*" hidden onChange={e => { uploadImage(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              <div style={{ marginTop: 10 }}>
                <button className="btn btn-primary" onClick={saveSettings} disabled={busy}><Save size={15} /> Сохранить настройки карты</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
