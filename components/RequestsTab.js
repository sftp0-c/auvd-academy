'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap, Send, ArrowRight, Check, X, CalendarClock, MessageSquare,
} from 'lucide-react';

const STATUS_LABELS = {
  pending: 'Ожидает', approved: 'Одобрена', rejected: 'Отклонена', completed: 'Завершена',
};

function fmtDate(ts) {
  return ts ? new Date(ts).toLocaleDateString('ru-RU') : '—';
}
function fmtDateTime(ts) {
  return ts ? new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}
function toLocalInput(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function RequestsTab({ data, member, staff, busy, postAction }) {
  const courses = (data.settings && data.settings.courses) || ['Вводный курс АУВД'];
  const [course, setCourse] = useState(courses[0] || 'Вводный курс АУВД');
  const [note, setNote] = useState('');
  const [medium, setMedium] = useState('');

  const apps = data.applications || [];
  const canRespond = staff && (data.can ? data.can.applicationsRespond : true);

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">КУРСЫ</span>
          <h1>Заявки на обучение</h1>
          <p>Оставьте запрос на курс — инструктор назначит время и ответит в личном кабинете.</p>
        </div>
      </div>

      {member ? (
        <>
          <div className="panel form-panel">
            <h2>Запись на курс</h2>
            <div className="form-grid">
              <label className="field">
                Курс
                <select value={course} onChange={e => setCourse(e.target.value)}>
                  {courses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="field">
                Удобное время / способ связи
                <input value={medium} onChange={e => setMedium(e.target.value)} placeholder="Например: после 18:00, Discord" />
              </label>
            </div>
            <label className="field">
              Комментарий
              <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Ник, подразделение, удобное время" />
            </label>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                if (await postAction('application:create', { course, note, medium })) {
                  setNote(''); setMedium('');
                }
              }}
            >
              Отправить заявку <Send size={15} />
            </button>
          </div>

          <div className="section-head compact" style={{ marginTop: 30 }}>
            <h2>{staff ? 'Заявки курсантов' : 'Мои заявки'}</h2>
          </div>

          <div className="panel">
            {apps.length ? apps.map(a => (
              <ApplicationRow
                key={a.id}
                app={a}
                staff={staff}
                canRespond={canRespond}
                busy={busy}
                postAction={postAction}
                memberName={a.memberName}
              />
            )) : <div className="empty">Пока нет заявок.</div>}
          </div>
        </>
      ) : (
        <div className="panel empty">
          <p style={{ margin: '0 0 14px' }}>Войдите в академию, чтобы записаться на курс и видеть ответы инструктора.</p>
          <Link className="btn btn-primary" href="/login">Войти или зарегистрироваться <ArrowRight size={15} /></Link>
        </div>
      )}
    </>
  );
}

function ApplicationRow({ app, staff, canRespond, busy, postAction }) {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState(app.status);
  const [answer, setAnswer] = useState(app.answer || '');
  const [when, setWhen] = useState(toLocalInput(app.scheduledAt));

  const save = async () => {
    const scheduledAt = when ? new Date(when).getTime() : 0;
    const ok = await postAction('application:answer', { id: app.id, status, answer, scheduledAt });
    if (ok) setEditing(false);
  };

  return (
    <div className="list-row wrap app-row">
      <GraduationCap size={19} />
      <span className="grow">
        <b>{app.course}</b>
        <small>
          {fmtDate(app.createdAt)} · {app.note || 'Без комментария'}
          {app.medium ? ` · ${app.medium}` : ''}
          {staff && app.memberName ? ` · ${app.memberName}` : ''}
        </small>
        {app.scheduledAt > 0 && (
          <small className="app-when"><CalendarClock size={12} /> Назначено: {fmtDateTime(app.scheduledAt)}</small>
        )}
        {app.answer && (
          <small className="app-answer"><MessageSquare size={12} /> Ответ: {app.answer}</small>
        )}
      </span>
      <span className={`pill ${app.status}`}>{STATUS_LABELS[app.status]}</span>

      {canRespond && !editing && (
        <div className="row-buttons">
          {app.status === 'pending' && (
            <>
              <button onClick={() => postAction('application:status', { id: app.id, status: 'approved' })}>Одобрить</button>
              <button onClick={() => postAction('application:status', { id: app.id, status: 'rejected' })}>Отклонить</button>
            </>
          )}
          {app.status === 'approved' && (
            <button onClick={() => postAction('application:status', { id: app.id, status: 'completed' })}>Завершить</button>
          )}
          <button className="btn-mini" onClick={() => setEditing(true)}>
            <CalendarClock size={13} /> Ответить и назначить время
          </button>
        </div>
      )}

      {canRespond && editing && (
        <div className="app-answer-form">
          <div className="form-grid">
            <label className="field">
              Статус заявки
              <select value={status} onChange={e => setStatus(e.target.value)}>
                <option value="pending">Ожидает</option>
                <option value="approved">Одобрена</option>
                <option value="rejected">Отклонена</option>
                <option value="completed">Завершена</option>
              </select>
            </label>
            <label className="field">
              Назначить время
              <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} />
            </label>
          </div>
          <label className="field">
            Ответ курсанту
            <textarea rows={2} value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Например: приходите на собеседование в 18:30, Малая Ордынка" />
          </label>
          <div className="row-buttons">
            <button className="btn-mini" onClick={save} disabled={busy}><Check size={13} /> Отправить ответ</button>
            <button className="btn-mini" onClick={() => setEditing(false)}><X size={13} /> Отмена</button>
          </div>
        </div>
      )}
    </div>
  );
}
