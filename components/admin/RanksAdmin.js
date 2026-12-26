'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/basePath';

const METRICS = [
  ['lectures', 'Лекции'], ['trainings', 'Тренировки'], ['attestations', 'Аттестации'],
  ['interviews', 'Собеседования'], ['postavki', 'Поставки'], ['oaths', 'Присяги'],
  ['checks', 'Проверки'], ['other', 'Прочее'],
];

function clone(o) { return JSON.parse(JSON.stringify(o || {})); }

export default function RanksAdmin({ adminAction, reload }) {
  const [ranks, setRanks] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('auvd-admin-ranks-tab') || 'ranks'; } catch { return 'ranks'; } }); // courses | ranks | ladder | activities

  useEffect(() => { try { localStorage.setItem('auvd-admin-ranks-tab', tab); } catch {} }, [tab]);

  const load = async () => {
    try {
      const res = await apiFetch('/api/ranks', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) setRanks(clone(j.ranks || {}));
    } catch {}
  };
  useEffect(() => { load(); }, []);

  if (!ranks) return <div className="panel empty">Загрузка справочника...</div>;

  const set = (key, value) => setRanks(prev => ({ ...prev, [key]: value }));

  const save = async () => {
    setBusy(true); setMsg('');
    const r = await adminAction('ranks:save', { ranks }, true);
    setBusy(false);
    setMsg(r?.ok ? 'Справочник сохранён' : (r?.error || 'Ошибка сохранения'));
    if (r?.ok) { await reload(); await load(); }
  };

  const reset = async () => {
    if (!confirm('Сбросить правила повышений и справочник баллов к стандартным? Текущие правки будут потеряны.')) return;
    setBusy(true);
    const r = await adminAction('ranks:reset', {}, true);
    setBusy(false);
    setMsg(r?.ok ? 'Сброшено к стандартному справочнику' : (r?.error || 'Ошибка'));
    if (r?.ok) { await load(); await reload(); }
  };

  /* ------- helpers: requirements ------- */
  const updateList = (key, idx, patch) => {
    const list = clone(ranks[key] || []);
    list[idx] = { ...list[idx], ...patch };
    set(key, list);
  };
  const addStep = key => {
    const list = clone(ranks[key] || []);
    list.push({ id: `${key}-${Date.now()}`, title: '', from: '', to: '', requirements: key === 'courses' ? [''] : [{ key: 'lectures', label: 'Лекции курсантам', need: 1 }] });
    set(key, list);
  };
  const removeStep = (key, idx) => set(key, (ranks[key] || []).filter((_, i) => i !== idx));
  const moveStep = (key, idx, dir) => {
    const list = clone(ranks[key] || []);
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    set(key, list);
  };

  const updateReq = (key, idx, ridx, patch) => {
    const list = clone(ranks[key] || []);
    const reqs = clone(list[idx].requirements || []);
    reqs[ridx] = { ...reqs[ridx], ...patch };
    list[idx].requirements = reqs;
    set(key, list);
  };
  const addReq = (key, idx) => {
    const list = clone(ranks[key] || []);
    list[idx].requirements = [...(list[idx].requirements || []), key === 'courses' ? '' : { key: 'lectures', label: 'Лекции курсантам', need: 1 }];
    set(key, list);
  };
  const removeReq = (key, idx, ridx) => {
    const list = clone(ranks[key] || []);
    list[idx].requirements = (list[idx].requirements || []).filter((_, i) => i !== ridx);
    set(key, list);
  };

  const renderStepCard = (key, s, idx, withTitle) => (
    <div className="rank-edit-card" key={s.id || idx}>
      <div className="rank-edit-head">
        <b>{withTitle ? (s.title || `Курс ${idx + 1}`) : `${s.from || '—'} → ${s.to || '—'}`}</b>
        <div className="rank-edit-actions">
          <button className="btn-mini" onClick={() => moveStep(key, idx, -1)} title="Выше"><ChevronUp size={13} /></button>
          <button className="btn-mini" onClick={() => moveStep(key, idx, 1)} title="Ниже"><ChevronDown size={13} /></button>
          <button className="btn-mini danger" onClick={() => { if (confirm('Удалить ступень?')) removeStep(key, idx); }}><Trash2 size={13} /></button>
        </div>
      </div>
      {withTitle && (
        <div className="form-grid">
          <label className="field">Название курса<input value={s.title || ''} onChange={e => updateList(key, idx, { title: e.target.value })} placeholder="1-й курс обучения" /></label>
          <label className="field">С какого звания<input value={s.from || ''} onChange={e => updateList(key, idx, { from: e.target.value })} placeholder="Рядовой" /></label>
        </div>
      )}
      <div className="form-grid">
        {!withTitle && <label className="field">С какого звания<input value={s.from || ''} onChange={e => updateList(key, idx, { from: e.target.value })} placeholder="Сержант Полиции" /></label>}
        <label className="field">На какое звание<input value={s.to || ''} onChange={e => updateList(key, idx, { to: e.target.value })} placeholder="Ст. Сержант Полиции" /></label>
      </div>
      <div className="rank-edit-reqs">
        <small className="rank-edit-label">Требования</small>
        {(s.requirements || []).map((r, ridx) => (
          <div className="rank-req-edit" key={ridx}>
            {typeof r === 'string' ? (
              <input value={r} onChange={e => {
                const list = clone(ranks[key]);
                list[idx].requirements[ridx] = e.target.value;
                set(key, list);
              }} placeholder="Что нужно сделать" />
            ) : (
              <>
                <select value={r.key || 'lectures'} onChange={e => updateReq(key, idx, ridx, { key: e.target.value })} title="Что считается">
                  {METRICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  <option value="nonInstructor">Баллы не инструкторской деятельности</option>
                  <option value="instructorPoints">Баллы инструкторской деятельности</option>
                  <option value="militaryId">Военный билет (да/нет)</option>
                  <option value="captain">Звание Капитан (да/нет)</option>
                  <option value="internship">Стажировка (да/нет)</option>
                </select>
                <input value={r.label || ''} onChange={e => updateReq(key, idx, ridx, { label: e.target.value })} placeholder="Подпись требования" />
                <input type="number" min="1" value={r.need ?? 1} onChange={e => updateReq(key, idx, ridx, { need: Math.max(1, Number(e.target.value) || 1) })} style={{ width: 74 }} title="Сколько нужно" />
                <label className="rank-req-bool" title="Галочка «выполнено» вручную">
                  <input type="checkbox" checked={!!r.boolean} onChange={e => updateReq(key, idx, ridx, { boolean: e.target.checked })} /> вручную
                </label>
              </>
            )}
            <button className="btn-mini danger" onClick={() => removeReq(key, idx, ridx)} title="Удалить требование"><Trash2 size={12} /></button>
          </div>
        ))}
        <button className="btn-mini" onClick={() => addReq(key, idx)}><Plus size={13} /> Добавить требование</button>
      </div>
    </div>
  );

  const acts = ranks.activities || [];
  const updateAct = (idx, patch) => { const list = clone(acts); list[idx] = { ...list[idx], ...patch }; set('activities', list); };
  const addAct = () => set('activities', [...acts, { id: 'act-' + Date.now(), title: '', category: 'instructor', points: 10, metric: 'other' }]);
  const removeAct = idx => set('activities', acts.filter((_, i) => i !== idx));

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-title">
          <div>
            <h2>Правила повышений и справочник баллов</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              Здесь редактируются курсы академии, ступени званий сотрудников, инструкторская ветка и виды деятельности с баллами.
              Изменения сразу применяются в разделе «Повышения и баллы».
            </p>
          </div>
          <div className="row-buttons">
            <button className="btn-mini" onClick={reset} disabled={busy}><RotateCcw size={13} /> Сбросить</button>
            <button className="btn btn-primary" onClick={save} disabled={busy}><Save size={15} /> {busy ? 'Сохранение...' : 'Сохранить правила'}</button>
          </div>
        </div>
        {msg && <div className="notice" style={{ marginTop: 10 }}>{msg}</div>}
      </div>

      <div className="admin-tabs" style={{ marginBottom: 14 }}>
        {[
          ['courses', 'Курсы курсантов'], ['ranks', 'Звания сотрудников'], ['ladder', 'Инструкторская ветка'], ['activities', 'Баллы за деятельность'],
        ].map(([id, label]) => (
          <button key={id} className={`admin-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'courses' && (
        <div>
          <p className="muted" style={{ marginTop: 0 }}>Курсы для курсантов: например «Рядовой → Младший Сержант» с чек-листом из пунктов. Курсант отмечает пункты в своем профиле.</p>
          {(ranks.courses || []).map((s, i) => renderStepCard('courses', s, i, true))}
          <button className="btn-mini" onClick={() => addStep('courses')}><Plus size={13} /> Добавить курс</button>
        </div>
      )}

      {tab === 'ranks' && (
        <div>
          <p className="muted" style={{ marginTop: 0 }}>Ступени званий сотрудников. Для количественных требований выберите показатель и число — прогресс считается по журналу баллов автоматически. Для «вручную» — сотрудник отмечает галочкой.</p>
          {(ranks.ranks || []).map((s, i) => renderStepCard('ranks', s, i, false))}
          <button className="btn-mini" onClick={() => addStep('ranks')}><Plus size={13} /> Добавить ступень</button>
        </div>
      )}

      {tab === 'ladder' && (
        <div>
          <p className="muted" style={{ marginTop: 0 }}>Инструкторская ветка АУСБ: Практикант → Младший инструктор → Преподаватель → Старший преподаватель.</p>
          {(ranks.instructorLadder || []).map((s, i) => renderStepCard('instructorLadder', s, i, false))}
          <button className="btn-mini" onClick={() => addStep('instructorLadder')}><Plus size={13} /> Добавить ступень</button>
        </div>
      )}

      {tab === 'activities' && (
        <div className="panel">
          <p className="muted" style={{ marginTop: 0 }}>Виды деятельности, за которые инструктор вносит запись в журнал баллов. «Категория» определяет, идёт ли запись в инструкторскую или не инструкторскую деятельность.</p>
          <div className="rank-act-table">
            <div className="rank-act-head"><span>Название</span><span>Категория</span><span>Баллы</span><span>Показатель</span><span /></div>
            {acts.map((a, i) => (
              <div className="rank-act-row" key={a.id || i}>
                <input value={a.title || ''} onChange={e => updateAct(i, { title: e.target.value })} placeholder="Название деятельности" />
                <select value={a.category === 'other' ? 'other' : 'instructor'} onChange={e => updateAct(i, { category: e.target.value })}>
                  <option value="instructor">Инструкторская</option>
                  <option value="other">Не инструкторская</option>
                </select>
                <input type="number" min="0" value={a.points ?? 0} onChange={e => updateAct(i, { points: Math.max(0, Number(e.target.value) || 0) })} />
                <select value={a.metric || 'other'} onChange={e => updateAct(i, { metric: e.target.value })}>
                  {METRICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <button className="btn-mini danger" onClick={() => removeAct(i)} title="Удалить"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
          <button className="btn-mini" style={{ marginTop: 10 }} onClick={addAct}><Plus size={13} /> Добавить вид деятельности</button>
        </div>
      )}
    </div>
  );
}
