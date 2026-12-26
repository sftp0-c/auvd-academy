'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Save } from 'lucide-react';

function BroadcastPanel({ adminAction }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [scope, setScope] = useState('all');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!title.trim() || !text.trim()) return;
    setBusy(true);
    await adminAction('broadcast', { title, text, scope });
    setBusy(false);
    setTitle(''); setText('');
  };

  return (
    <div className="panel">
      <h2>Рассылка уведомлений</h2>
      <p className="muted" style={{ marginTop: 0 }}>Отправить уведомление всем или выбранной роли.</p>
      <label className="field">Кому
        <select value={scope} onChange={e => setScope(e.target.value)}>
          <option value="all">Всем</option>
          <option value="cadet">Всем курсантам (1 и 2 курс)</option>
          <option value="cadet1">Академистам 1 курса</option>
          <option value="cadet2">Академистам 2 курса</option>
          <option value="instructor">Инструкторам</option>
          <option value="leadership">Руководству</option>
        </select>
      </label>
      <label className="field">Заголовок<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Например: Общее построение" /></label>
      <label className="field">Текст<textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="Сегодня в 19:00 общее построение..." /></label>
      <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy || !title.trim() || !text.trim()} onClick={send}>
        <Save size={15} /> Отправить
      </button>
    </div>
  );
}

export default function SettingsAdmin({ data, adminAction, reload, admin }) {
  const [s, setS] = useState(data.settings || {});
  const [inviteCode, setInviteCode] = useState(data.adminInviteCode || '');
  const [coursesText, setCoursesText] = useState((data.settings?.courses || []).join('\n'));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setS(data.settings || {});
    setInviteCode(data.adminInviteCode || '');
    setCoursesText((data.settings?.courses || []).join('\n'));
  }, [data.settings, data.adminInviteCode]);

  const save = async () => {
    setBusy(true);
    const payload = { ...s, courses: coursesText.split('\n').map(x => x.trim()).filter(Boolean) };
    if (admin) payload.inviteCode = inviteCode;
    await adminAction('settings:save', payload);
    setBusy(false);
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel form-panel" style={{ maxWidth: 760 }}>
        <h2>Настройки сайта</h2>
        <label className="field">Заголовок hero <small>Перенос строки — новая строка</small>
          <textarea rows={2} value={s.heroTitle || ''} onChange={e => setS({ ...s, heroTitle: e.target.value })} /></label>
        <label className="field">Подпись hero<input value={s.heroNote || ''} onChange={e => setS({ ...s, heroNote: e.target.value })} /></label>
        <div className="form-grid">
          <label className="field">Метка hero<input value={s.heroLabel || ''} onChange={e => setS({ ...s, heroLabel: e.target.value })} /></label>
          <label className="field">Серийный номер<input value={s.heroSerial || ''} onChange={e => setS({ ...s, heroSerial: e.target.value })} /></label>
        </div>
        <div className="form-grid">
          <label className="field">Название бренда<input value={s.brandTitle || ''} onChange={e => setS({ ...s, brandTitle: e.target.value })} /></label>
          <label className="field">Подпись бренда<input value={s.brandSub || ''} onChange={e => setS({ ...s, brandSub: e.target.value })} /></label>
        </div>
        <label className="field">Приветствие Атласа<textarea rows={3} value={s.atlasGreeting || ''} onChange={e => setS({ ...s, atlasGreeting: e.target.value })} /></label>
        <label className="field">Объявление (баннер на главной) <small>Оставьте пустым, чтобы скрыть</small>
          <textarea rows={2} value={s.announcement || ''} onChange={e => setS({ ...s, announcement: e.target.value })} /></label>
        <label className="field">Подпись в футере<input value={s.footerNote || ''} onChange={e => setS({ ...s, footerNote: e.target.value })} /></label>
        <label className="field">Курсы для заявок <small>По одному на строку</small>
          <textarea rows={4} value={coursesText} onChange={e => setCoursesText(e.target.value)} /></label>
        <div className="form-grid">
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={s.tourEnabled !== false} onChange={e => setS({ ...s, tourEnabled: e.target.checked })} />
            Показывать интерактивное обучение новым пользователям
          </label>
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={s.hideGradients === true} onChange={e => setS({ ...s, hideGradients: e.target.checked })} />
            Спокойный фон (без градиентов)
          </label>
        </div>
        <div className="form-grid">
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={s.pushEnabled !== false} onChange={e => setS({ ...s, pushEnabled: e.target.checked })} />
            Push-уведомления (Web Push) включены
          </label>
          <label className="field">Автообновление данных, сек <small>Интервал опроса; 0 — выкл</small>
            <input type="number" min="0" max="120" value={Number(s.liveRefreshSec ?? 20)} onChange={e => setS({ ...s, liveRefreshSec: Number(e.target.value) })} />
          </label>
        </div>
        {admin && (
          <label className="field">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <KeyRound size={13} /> Инвайт-код для регистрации
            </span>
            <small>Если задан — новые пользователи смогут зарегистрироваться только с этим кодом. Оставьте пустым для открытой регистрации.</small>
            <input value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="Например: AUVD-2026" maxLength={64} />
          </label>
        )}
        <button className="btn btn-primary" disabled={busy} onClick={save}><Save size={15} /> Сохранить настройки</button>
      </div>
      <BroadcastPanel adminAction={adminAction} />
    </div>
  );
}
