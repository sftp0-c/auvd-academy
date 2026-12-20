'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Newspaper, ListChecks, ClipboardCheck, BookOpen, Settings2, ShieldCheck,
  Database, History, BarChart3, Plus, Pencil, Trash2, Check, X, Save, Pin,
  RotateCcw, Download, Upload, GripVertical, ChevronUp, ChevronDown, Trash,
  Users, Eye, EyeOff, KeyRound, Filter,
} from 'lucide-react';

const ROLE_LABELS = {
  guest: 'Гость', cadet: 'Курсант', instructor: 'Инструктор',
  leadership: 'Руководство', admin: 'Администратор', public: 'Все',
};
const TYPE_LABELS = { lecture: 'Лекция', exam: 'Экзамен', news: 'Новость', guide: 'Документ', junior: 'Рядовой состав' };
const PERMISSION_LABELS = [
  ['news:edit', 'Редактировать новости'],
  ['content:edit', 'Редактировать лекции и материалы'],
  ['interviews:edit', 'Вопросы обзвонов и критерии'],
  ['exams:edit', 'Экзамены и вопросы'],
  ['glossary:edit', 'Глоссарий Атласа'],
  ['applications:respond', 'Отвечать на заявки'],
  ['results:add', 'Записывать результаты'],
  ['reports:view', 'Смотреть отчёты о лекциях'],
  ['reports:create', 'Создавать отчёты о лекциях'],
  ['reports:edit', 'Редактировать все отчёты'],
  ['events:edit', 'События календаря'],
  ['settings:edit', 'Настройки сайта'],
  ['users:edit', 'Пользователи'],
  ['backup:manage', 'Резервные копии'],
  ['audit:view', 'Журнал действий'],
];

const TABS = [
  { id: 'news', label: 'Новости', icon: Newspaper },
  { id: 'questions', label: 'Обзвоны', icon: ListChecks },
  { id: 'exams', label: 'Экзамены', icon: ClipboardCheck },
  { id: 'glossary', label: 'Глоссарий', icon: BookOpen },
  { id: 'content', label: 'Материалы', icon: Newspaper },
  { id: 'users', label: 'Пользователи', icon: Users },
  { id: 'permissions', label: 'Права', icon: KeyRound },
  { id: 'settings', label: 'Настройки', icon: Settings2 },
  { id: 'backup', label: 'Бэкап', icon: Database },
  { id: 'audit', label: 'Журнал', icon: History },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
];

export default function AdminCenter({ data, postAction, adminAction, reload, admin }) {
  const [tab, setTab] = useState('news');
  const can = data?.can || {};
  const isStaff = admin || ['instructor', 'leadership'].includes(data?.member?.role);

  if (!isStaff) {
    return <div className="panel empty">Недостаточно прав для управления академией.</div>;
  }

  const access = id => {
    if (admin) return true;
    const map = {
      news: can.newsEdit,
      questions: can.interviewsEdit,
      exams: can.examsEdit,
      glossary: can.glossaryEdit,
      content: can.contentEdit,
      settings: can.settingsEdit,
      users: false,
      permissions: false,
      backup: false,
      audit: false,
      analytics: false,
    };
    return !!map[id];
  };

  const allowed = TABS.filter(t => access(t.id)).map(t => t.id);

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">УПРАВЛЕНИЕ</span>
          <h1>Админ-панель</h1>
          <p>Новости, вопросы обзвонов, экзамены, материалы, права и журнал действий.</p>
        </div>
      </div>

      <div className="admin-tabs">
        {TABS.filter(t => allowed.includes(t.id)).map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} className={`admin-tab ${tab === t.id ? 'is-active' : ''}`} onClick={() => setTab(t.id)}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'news' && <NewsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'questions' && <QuestionsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'exams' && <ExamsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'glossary' && <GlossaryAdmin adminAction={adminAction} reload={reload} />}
      {tab === 'content' && <ContentAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'users' && <UsersAdmin data={data} postAction={postAction} />}
      {tab === 'permissions' && <PermissionsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'settings' && <SettingsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {tab === 'backup' && <BackupAdmin adminAction={adminAction} reload={reload} />}
      {tab === 'audit' && <AuditAdmin />}
      {tab === 'analytics' && <AnalyticsAdmin data={data} />}
    </>
  );
}

/* ============ NEWS ============ */
function NewsAdmin({ data, adminAction, reload }) {
  const all = data.allContent || [];
  const news = all.filter(c => c.type === 'news');
  const [form, setForm] = useState({ id: '', title: '', description: '', body: '', url: '', access: 'public', pinned: false, published: true, cover: '' });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    await adminAction('news:save', form);
    setBusy(false);
    setForm({ id: '', title: '', description: '', body: '', url: '', access: 'public', pinned: false, published: true, cover: '' });
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <div className="panel-title">
          <h2>{form.id ? 'Редактировать новость' : 'Новая новость'}</h2>
          <button className="btn-mini" onClick={() => setForm({ id: '', title: '', description: '', body: '', url: '', access: 'public', pinned: false, published: true, cover: '' })}>
            <Plus size={14} /> Очистить
          </button>
        </div>
        <label className="field">Заголовок<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="field">Краткое описание<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="field">Текст<textarea rows={6} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /></label>
        <div className="form-grid">
          <label className="field">Доступ
            <select value={form.access} onChange={e => setForm({ ...form, access: e.target.value })}>
              {['public', 'cadet', 'instructor', 'leadership', 'admin'].map(v => <option key={v} value={v}>{ROLE_LABELS[v]}</option>)}
            </select>
          </label>
          <label className="field">Ссылка (необязательно)<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></label>
        </div>
        <label className="field">Обложка (URL)<input value={form.cover} onChange={e => setForm({ ...form, cover: e.target.value })} placeholder="/uploads/..." /></label>
        <div className="check-row">
          <label className="leadership-override"><input type="checkbox" checked={form.pinned} onChange={e => setForm({ ...form, pinned: e.target.checked })} /> Закрепить</label>
          <label className="leadership-override"><input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /> Опубликовано</label>
        </div>
        <button className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={save}>
          <Save size={15} /> {form.id ? 'Сохранить изменения' : 'Опубликовать'}
        </button>
      </div>

      <div className="panel">
        <h2>Все новости <span className="count">{news.length}</span></h2>
        {news.length ? news.map(n => (
          <div className="list-row wrap" key={n.id}>
            <span className="grow">
              <b>{n.title} {n.pinned ? <Pin size={13} style={{ color: 'var(--gold)' }} /> : null}</b>
              <small>{new Date(n.updatedAt || n.createdAt).toLocaleString('ru-RU')} · {ROLE_LABELS[n.access]}{n.published === false ? ' · черновик' : ''}</small>
            </span>
            <button className="btn-mini" onClick={() => setForm({ ...n, pinned: !!n.pinned, published: n.published !== false, cover: n.cover || '' })}>
              <Pencil size={13} /> Изменить
            </button>
            <button className="btn-mini" onClick={async () => { await adminAction('news:pin', { id: n.id, pinned: !n.pinned }); await reload(); }}>
              <Pin size={13} /> {n.pinned ? 'Открепить' : 'Закрепить'}
            </button>
            <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить «${n.title}»?`)) { await adminAction('news:delete', { id: n.id }); await reload(); } }}>
              <Trash2 size={13} /> Удалить
            </button>
          </div>
        )) : <div className="empty">Новостей пока нет.</div>}
        {data.trash && data.trash.length > 0 && (
          <div style={{ marginTop: 22, borderTop: '1px solid var(--rule)', paddingTop: 16 }}>
            <h3 style={{ fontSize: 14, marginBottom: 10 }}>Корзина <span className="count">{data.trash.length}</span></h3>
            {data.trash.map(t => (
              <div className="list-row" key={t.item?.id || t.deletedAt}>
                <span className="grow"><b>{t.item?.title}</b><small>Удалено {new Date(t.deletedAt).toLocaleString('ru-RU')} ({t.deletedBy})</small></span>
                <button className="btn-mini" onClick={async () => { await adminAction('trash:restore', { id: t.item?.id }); await reload(); }}>
                  <RotateCcw size={13} /> Восстановить
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============ INTERVIEW QUESTIONS ============ */
function QuestionsAdmin({ data, adminAction, reload }) {
  const questions = data.interviewQuestions || [];
  const [form, setForm] = useState({ id: '', text: '', category: '' });
  const [criteria, setCriteria] = useState(data.criteria || []);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setCriteria(data.criteria || []); }, [data.criteria]);

  const saveQ = async () => {
    if (!form.text.trim()) return;
    setBusy(true);
    await adminAction('question:save', form);
    setBusy(false);
    setForm({ id: '', text: '', category: '' });
    await reload();
  };
  const move = async (idx, dir) => {
    const next = [...questions];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    await adminAction('question:reorder', { ids: next.map(q => q.id) });
    await reload();
  };
  const saveCriteria = async () => {
    await adminAction('criteria:save', { criteria });
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Контрольные вопросы <span className="count">{questions.length}</span></h2>
        <div className="q-edit-list">
          {questions.map((q, i) => (
            <div className="q-edit-row" key={q.id}>
              <span className="q-edit-num">{i + 1}</span>
              <span className="q-edit-text">{q.text}{q.category ? <em> · {q.category}</em> : ''}</span>
              <button className="btn-mini" onClick={() => move(i, -1)} title="Выше"><ChevronUp size={13} /></button>
              <button className="btn-mini" onClick={() => move(i, 1)} title="Ниже"><ChevronDown size={13} /></button>
              <button className="btn-mini" onClick={() => setForm({ id: q.id, text: q.text, category: q.category || '' })}><Pencil size={13} /></button>
              <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить вопрос?')) { await adminAction('question:delete', { id: q.id }); await reload(); } }}><Trash2 size={13} /></button>
            </div>
          ))}
          {!questions.length && <div className="empty">Вопросов пока нет.</div>}
        </div>

        <div className="add-box">
          <label className="field">Текст вопроса<textarea rows={2} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} /></label>
          <label className="field">Категория (необязательно)<input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="RP-термины, Законодательство..." /></label>
          <div className="row-buttons">
            <button className="btn btn-primary" disabled={busy || !form.text.trim()} onClick={saveQ}>
              <Check size={15} /> {form.id ? 'Сохранить вопрос' : 'Добавить вопрос'}
            </button>
            {form.id && <button className="btn-mini" onClick={() => setForm({ id: '', text: '', category: '' })}><X size={13} /> Отмена</button>}
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>Критерии оценочного листа</h2>
        <p className="muted" style={{ marginTop: 0 }}>Используются в оценочном листе при обзвоне. Максимум баллов по каждому критерию можно менять.</p>
        {criteria.map((c, i) => (
          <div className="criterion-edit" key={c.id || i}>
            <input value={c.title} onChange={e => setCriteria(prev => prev.map((x, k) => k === i ? { ...x, title: e.target.value } : x))} />
            <input type="number" min="1" max="10" value={c.max} onChange={e => setCriteria(prev => prev.map((x, k) => k === i ? { ...x, max: Number(e.target.value) || 1 } : x))} aria-label="Максимум" />
            <button className="btn-mini danger" onClick={() => setCriteria(prev => prev.filter((_, k) => k !== i))}><Trash2 size={13} /></button>
          </div>
        ))}
        <div className="row-buttons" style={{ marginTop: 10 }}>
          <button className="btn-mini" onClick={() => setCriteria(prev => [...prev, { id: 'c' + Date.now(), title: 'Новый критерий', max: 5 }])}><Plus size={13} /> Добавить критерий</button>
          <button className="btn btn-primary" onClick={saveCriteria}><Save size={14} /> Сохранить критерии</button>
        </div>
        <div className="total" style={{ marginTop: 14 }}>
          <span>МАКСИМУМ</span>
          <strong>{criteria.reduce((s, c) => s + (Number(c.max) || 0), 0)}</strong>
        </div>
      </div>
    </div>
  );
}

/* ============ EXAMS ============ */
function ExamsAdmin({ data, adminAction, reload }) {
  const [exams, setExams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [qForm, setQForm] = useState({ id: '', text: '', options: ['', '', '', ''], answer: 0, explanation: '' });
  const [examForm, setExamForm] = useState({ id: '', title: '', minScore: 0 });
  const [importJson, setImportJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/exams-admin', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) { setExams(j.exams || []); }
    } catch {}
  }, []);

  useEffect(() => { load(); }, [load]);

  const current = selected ? exams.find(e => e.spec.id === selected) : null;

  const saveQuestion = async () => {
    if (!current) return;
    setError('');
    setBusy(true);
    const res = await adminAction('exam:question:save', {
      examId: current.spec.id, id: qForm.id || undefined,
      text: qForm.text, options: qForm.options, answer: qForm.answer, explanation: qForm.explanation,
    }, true);
    setBusy(false);
    if (res?.ok) {
      setQForm({ id: '', text: '', options: ['', '', '', ''], answer: 0, explanation: '' });
      await load(); await reload();
    } else setError(res?.error || 'Ошибка сохранения');
  };

  const saveExam = async () => {
    setBusy(true);
    await adminAction('exam:save', { id: examForm.id || undefined, title: examForm.title, minScore: examForm.minScore });
    setBusy(false);
    setExamForm({ id: '', title: '', minScore: 0 });
    await load(); await reload();
  };

  return (
    <div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <h2>Экзамены <span className="count">{exams.length}</span></h2>
        <div className="two-col">
          <div>
            {exams.map(e => (
              <div className={`q-edit-row ${selected === e.spec.id ? 'is-sel' : ''}`} key={e.spec.id}>
                <span className="q-edit-text"><b>{e.spec.title}</b><em> · порог {e.spec.minScore} · {e.questions.length} вопросов</em></span>
                <button className="btn-mini" onClick={() => { setSelected(e.spec.id); setQForm({ id: '', text: '', options: ['', '', '', ''], answer: 0, explanation: '' }); }}>Открыть</button>
                <button className="btn-mini" onClick={() => setExamForm({ id: e.spec.id, title: e.spec.title, minScore: e.spec.minScore })}><Pencil size={13} /></button>
                <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить экзамен «${e.spec.title}»?`)) { await adminAction('exam:delete', { id: e.spec.id }); await load(); } }}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
          <div className="add-box">
            <label className="field">Название экзамена<input value={examForm.title} onChange={e => setExamForm({ ...examForm, title: e.target.value })} /></label>
            <label className="field">Проходной балл<input type="number" min="0" value={examForm.minScore} onChange={e => setExamForm({ ...examForm, minScore: Number(e.target.value) })} /></label>
            <button className="btn btn-primary" onClick={saveExam} disabled={busy || !examForm.title.trim()}>
              <Save size={15} /> {examForm.id ? 'Сохранить экзамен' : 'Создать экзамен'}
            </button>
            {examForm.id && <button className="btn-mini" style={{ marginLeft: 8 }} onClick={() => setExamForm({ id: '', title: '', minScore: 0 })}>Новый</button>}
          </div>
        </div>
      </div>

      {current && (
        <div className="two-col">
          <div className="panel">
            <h2>Вопросы «{current.spec.title}» <span className="count">{current.questions.length}</span></h2>
            <div className="q-edit-list">
              {current.questions.map((q, i) => (
                <div className="q-edit-row" key={q.id}>
                  <span className="q-edit-num">{i + 1}</span>
                  <span className="q-edit-text">{q.text.slice(0, 90)}</span>
                  <button className="btn-mini" onClick={() => setQForm({ id: q.id, text: q.text, options: [...q.options], answer: q.answer, explanation: q.explanation || '' })}><Pencil size={13} /></button>
                  <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить вопрос?')) { await adminAction('exam:question:delete', { examId: current.spec.id, id: q.id }); await load(); await reload(); } }}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <h2>{qForm.id ? 'Редактировать вопрос' : 'Новый вопрос'}</h2>
            <label className="field">Текст вопроса<textarea rows={2} value={qForm.text} onChange={e => setQForm({ ...qForm, text: e.target.value })} /></label>
            {qForm.options.map((o, i) => (
              <label className="field" key={i}>
                Вариант {i + 1}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="radio" name="correct" checked={qForm.answer === i} onChange={() => setQForm({ ...qForm, answer: i })} style={{ flex: 'none' }} />
                  <input value={o} onChange={e => setQForm({ ...qForm, options: qForm.options.map((x, k) => k === i ? e.target.value : x) })} placeholder={`Вариант ${i + 1}`} />
                  {qForm.options.length > 2 && <button className="btn-mini danger" onClick={() => { const opts = qForm.options.filter((_, k) => k !== i); const ans = qForm.answer === i ? 0 : (qForm.answer > i ? qForm.answer - 1 : qForm.answer); setQForm({ ...qForm, options: opts, answer: ans }); }}><X size={12} /></button>}
                </div>
              </label>
            ))}
            <button className="btn-mini" onClick={() => setQForm({ ...qForm, options: [...qForm.options, ''] })}><Plus size={13} /> Добавить вариант</button>
            <label className="field" style={{ marginTop: 12 }}>Пояснение (разбор ошибки)<textarea rows={2} value={qForm.explanation} onChange={e => setQForm({ ...qForm, explanation: e.target.value })} /></label>
            {error && <p className="profile-error">{error}</p>}
            <div className="row-buttons" style={{ marginTop: 10 }}>
              <button className="btn btn-primary" onClick={saveQuestion} disabled={busy}><Check size={15} /> {qForm.id ? 'Сохранить вопрос' : 'Добавить вопрос'}</button>
              {qForm.id && <button className="btn-mini" onClick={() => setQForm({ id: '', text: '', options: ['', '', '', ''], answer: 0, explanation: '' })}>Отмена</button>}
            </div>
            <div style={{ marginTop: 18, borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
              <label className="field">Импорт вопросов из JSON (заменит текущие)
                <textarea rows={4} value={importJson} onChange={e => setImportJson(e.target.value)} placeholder='[{"text":"...","options":["a","b"],"answer":0,"explanation":"..."}]' />
              </label>
              <button className="btn-mini" onClick={async () => { if (!importJson.trim()) return; await adminAction('exam:import', { examId: current.spec.id, json: importJson }, true); setImportJson(''); await load(); await reload(); }}>
                <Upload size={13} /> Импортировать
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============ GLOSSARY ============ */
function GlossaryAdmin({ adminAction, reload }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ id: '', q: '', a: '' });
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/glossary', { cache: 'no-store' });
      const j = await res.json();
      if (res.ok) setList(j.glossary || []);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter(g => `${g.q} ${g.a}`.toLowerCase().includes(s));
  }, [list, q]);

  const save = async () => {
    if (!form.q.trim() || !form.a.trim()) return;
    setBusy(true);
    await adminAction('glossary:save', form);
    setBusy(false);
    setForm({ id: '', q: '', a: '' });
    await load();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Глоссарий Атласа <span className="count">{list.length}</span></h2>
        <label className="searchbox" style={{ marginBottom: 14 }}>
          <input placeholder="Поиск по терминам..." value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <div className="q-edit-list" style={{ maxHeight: 520, overflowY: 'auto' }}>
          {filtered.map(g => (
            <div className="q-edit-row" key={g.id}>
              <span className="q-edit-text"><b>{g.q}</b></span>
              <button className="btn-mini" onClick={() => setForm({ id: g.id, q: g.q, a: g.a })}><Pencil size={13} /></button>
              <button className="btn-mini danger" onClick={async () => { if (confirm('Удалить термин?')) { await adminAction('glossary:delete', { id: g.id }); await load(); } }}><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <h2>{form.id ? 'Редактировать термин' : 'Новый термин'}</h2>
        <label className="field">Вопрос<textarea rows={2} value={form.q} onChange={e => setForm({ ...form, q: e.target.value })} placeholder="Что такое MG?" /></label>
        <label className="field">Ответ<textarea rows={8} value={form.a} onChange={e => setForm({ ...form, a: e.target.value })} placeholder="MG (MetaGaming) — ..." /></label>
        <div className="row-buttons">
          <button className="btn btn-primary" disabled={busy} onClick={save}><Save size={15} /> Сохранить</button>
          {form.id && <button className="btn-mini" onClick={() => setForm({ id: '', q: '', a: '' })}>Новый</button>}
        </div>
      </div>
    </div>
  );
}

/* ============ CONTENT (lectures & materials) ============ */
function ContentAdmin({ data, adminAction, reload }) {
  const all = (data.allContent || []).filter(c => c.type !== 'news');
  const [form, setForm] = useState({ id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet', cover: '', published: true });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const save = async () => {
    setBusy(true);
    await adminAction('content:save', form);
    setBusy(false);
    setForm({ id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet', cover: '', published: true });
    await reload();
  };

  const move = async (id, dir) => {
    const ids = all.map(c => c.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await adminAction('content:reorder', { ids });
    await reload();
  };

  return (
    <div className="two-col">
      <div className="panel">
        <div className="panel-title"><h2>{form.id ? 'Редактировать материал' : 'Новый материал'}</h2>
          <button className="btn-mini" onClick={() => setForm({ id: '', type: 'lecture', title: '', description: '', body: '', url: '', access: 'cadet', cover: '', published: true })}>Очистить</button>
        </div>
        <div className="form-grid">
          <label className="field">Тип
            <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
              {['lecture', 'guide', 'junior'].map(v => <option key={v} value={v}>{TYPE_LABELS[v]}</option>)}
            </select>
          </label>
          <label className="field">Доступ
            <select value={form.access} onChange={e => setForm({ ...form, access: e.target.value })}>
              {['public', 'cadet', 'instructor', 'leadership', 'admin'].map(v => <option key={v} value={v}>{ROLE_LABELS[v]}</option>)}
            </select>
          </label>
        </div>
        <label className="field">Название<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="field">Описание<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="field">Текст <small>Поддерживается Markdown: **жирный**, *курсив*, - списки, # заголовки</small>
          <textarea rows={7} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
        </label>
        {form.body && (
          <button className="btn-mini" style={{ marginBottom: 12 }} onClick={() => setPreview(v => !v)}>
            {preview ? 'Скрыть предпросмотр' : 'Предпросмотр'}
          </button>
        )}
        {preview && form.body && (
          <div className="md-preview" dangerouslySetInnerHTML={{ __html: renderMarkdown(form.body) }} />
        )}
        <label className="field">Ссылка на видео (YouTube) / источник<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." /></label>
        <label className="field">Обложка (URL) <small>Пусто — возьмётся обложка YouTube автоматически</small><input value={form.cover} onChange={e => setForm({ ...form, cover: e.target.value })} placeholder="/uploads/..." /></label>
        <label className="leadership-override" style={{ marginBottom: 12 }}><input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /> Опубликовано</label>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy} onClick={save}><Save size={15} /> Сохранить</button>
      </div>
      <div className="panel">
        <h2>Материалы <span className="count">{all.length}</span></h2>
        {all.map(c => (
          <div className="list-row wrap" key={c.id}>
            <span className="grow"><b>{c.title}</b><small>{TYPE_LABELS[c.type]} · {ROLE_LABELS[c.access]}{c.published === false ? ' · черновик' : ''}</small></span>
            <button className="btn-mini" title="Выше" onClick={() => move(c.id, -1)}><ChevronUp size={13} /></button>
            <button className="btn-mini" title="Ниже" onClick={() => move(c.id, 1)}><ChevronDown size={13} /></button>
            <button className="btn-mini" onClick={() => setForm({ ...c, published: c.published !== false, cover: c.cover || '' })}><Pencil size={13} /></button>
            <button className="btn-mini danger" onClick={async () => { if (confirm(`Удалить «${c.title}»?`)) { await adminAction('content:delete', { id: c.id }); await reload(); } }}><Trash2 size={13} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============ MARKDOWN (мини-рендер) ============ */
function renderMarkdown(src) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = String(src || '').split('\n');
  const out = [];
  let inList = false;
  const fmt = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  for (let line of lines) {
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { if (inList) { out.push('</ul>'); inList = false; } out.push(`<h${h[1].length + 1}>${fmt(h[2])}</h${h[1].length + 1}>`); continue; }
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li>${fmt(li[1])}</li>`); continue; }
    if (inList) { out.push('</ul>'); inList = false; }
    if (line.trim()) out.push(`<p>${fmt(line)}</p>`);
  }
  if (inList) out.push('</ul>');
  return out.join('');
}

/* ============ USERS ============ */
function UsersAdmin({ data, postAction }) {
  const members = data.members || [];
  return (
    <div className="panel">
      <h2>Состав академии <span className="count">{members.length}</span></h2>
      {members.map(m => (
        <div className="member-editor" key={m.id}>
          <span className="avatar">{String(m.name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
          <span className="who"><b>{m.name}</b><small>{(m.login || m.email) || '—'}{m.staticId ? ' · ' + m.staticId : ''}</small></span>
          <div className="member-inputs">
            <select defaultValue={m.role} onChange={e => e.currentTarget.dataset.role = e.target.value}>
              <option value="cadet">Курсант</option>
              <option value="instructor">Инструктор</option>
              <option value="leadership">Руководство</option>
              <option value="admin">Администратор</option>
            </select>
            <input aria-label="Звание" defaultValue={m.rank || ''} />
            <input aria-label="Отдел" defaultValue={m.department || ''} />
            <button className="btn-mini" onClick={e => {
              const row = e.currentTarget.closest('.member-editor');
              const sel = row.querySelector('select').value;
              const [rank, department] = [...row.querySelectorAll('input')].map(i => i.value);
              postAction('member:update', { id: m.id, role: sel, rank, department });
            }}>Сохранить</button>
          </div>
        </div>
      ))}
      {!members.length && <div className="empty">Пользователей нет.</div>}
    </div>
  );
}

/* ============ PERMISSIONS ============ */
function PermissionsAdmin({ data, adminAction, reload }) {
  const [perms, setPerms] = useState(data.permissions || {});
  useEffect(() => { setPerms(data.permissions || {}); }, [data.permissions]);

  const toggle = (role, id) => {
    setPerms(prev => {
      const cur = new Set(prev[role] || []);
      cur.has(id) ? cur.delete(id) : cur.add(id);
      return { ...prev, [role]: [...cur] };
    });
  };

  const save = async () => {
    await adminAction('permissions:save', { permissions: { instructor: perms.instructor || [], leadership: perms.leadership || [] } });
    await reload();
  };

  return (
    <div className="panel">
      <h2>Права доступа по ролям</h2>
      <p className="muted" style={{ marginTop: 0 }}>Администратор всегда имеет полные права. Настройте, что могут делать инструкторы и руководство.</p>
      <div className="perm-table">
        <div className="perm-head"><span>Действие</span><span>Инструктор</span><span>Руководство</span></div>
        {PERMISSION_LABELS.map(([id, label]) => (
          <div className="perm-row" key={id}>
            <span>{label}</span>
            <input type="checkbox" checked={(perms.instructor || []).includes(id)} onChange={() => toggle('instructor', id)} />
            <input type="checkbox" checked={(perms.leadership || []).includes(id)} onChange={() => toggle('leadership', id)} />
          </div>
        ))}
      </div>
      <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={save}><Save size={15} /> Сохранить права</button>
    </div>
  );
}

/* ============ SETTINGS ============ */
function SettingsAdmin({ data, adminAction, reload }) {
  const [s, setS] = useState(data.settings || {});
  const [coursesText, setCoursesText] = useState((data.settings?.courses || []).join('\n'));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setS(data.settings || {}); setCoursesText((data.settings?.courses || []).join('\n')); }, [data.settings]);

  const save = async () => {
    setBusy(true);
    await adminAction('settings:save', { ...s, courses: coursesText.split('\n').map(x => x.trim()).filter(Boolean) });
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
      <button className="btn btn-primary" disabled={busy} onClick={save}><Save size={15} /> Сохранить настройки</button>
    </div>
    <BroadcastPanel adminAction={adminAction} />
    </div>
  );
}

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
          <option value="cadet">Курсантам</option>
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

/* ============ BACKUP ============ */
function BackupAdmin({ adminAction, reload }) {
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const download = async () => {
    const res = await fetch('/api/admin?what=backup', { cache: 'no-store' });
    const j = await res.json();
    const blob = new Blob([JSON.stringify(j.backup, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `auvd-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const restore = async () => {
    if (!json.trim()) return;
    if (!confirm('Заменить данные сайта содержимым файла? Текущие данные будут перезаписаны.')) return;
    setBusy(true);
    const r = await adminAction('backup:import', { json }, true);
    setBusy(false);
    setMsg(r?.ok ? 'Данные восстановлены' : (r?.error || 'Ошибка восстановления'));
    if (r?.ok) { setJson(''); await reload(); }
  };

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Выгрузка</h2>
        <p className="muted">Скачайте полную резервную копию данных: пользователи, контент, экзамены, отчёты, настройки.</p>
        <button className="btn btn-primary" onClick={download}><Download size={15} /> Скачать резервную копию</button>
      </div>
      <div className="panel">
        <h2>Восстановление</h2>
        <p className="muted">Вставьте содержимое файла резервной копии. Данные будут заменены.</p>
        <label className="field">JSON резервной копии<textarea rows={8} value={json} onChange={e => setJson(e.target.value)} /></label>
        {msg && <div className="notice">{msg}</div>}
        <button className="btn btn-primary" disabled={busy || !json.trim()} onClick={restore}><Upload size={15} /> Восстановить данные</button>
      </div>
    </div>
  );
}

/* ============ AUDIT ============ */
function AuditAdmin() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch('/api/admin?what=audit', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { setRows(j.audit || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);
  return (
    <div className="panel">
      <h2>Журнал действий администраторов</h2>
      {loading ? <div className="empty">Загрузка...</div> : rows.length ? rows.map(a => (
        <div className="list-row" key={a.id}>
          <span className="grow"><b>{a.action} — {a.target}</b><small>{a.userName} · {new Date(a.createdAt).toLocaleString('ru-RU')} {a.details ? `· ${a.details}` : ''}</small></span>
        </div>
      )) : <div className="empty">Записей пока нет.</div>}
    </div>
  );
}

/* ============ ANALYTICS ============ */
function AnalyticsAdmin({ data }) {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    fetch('/api/admin?what=analytics', { cache: 'no-store' }).then(r => r.json()).then(setStats).catch(() => {});
  }, []);
  if (!stats) return <div className="panel empty">Загрузка аналитики...</div>;
  const c = stats.counts || {};
  return (
    <div>
      <div className="stats" style={{ marginTop: 0 }}>
        {[
          ['Пользователей', c.users], ['Курсантов', c.cadets], ['Материалов', c.content],
          ['Экзаменов', c.exams], ['Заявок', c.applications], ['Отчётов', c.reports],
          ['Результатов', c.results],
        ].map(([label, val]) => (
          <div className="stat" key={label}><small>{label.toUpperCase()}</small><strong>{val ?? 0}</strong></div>
        ))}
      </div>
      <div className="panel">
        <h2>Сдаваемость экзаменов</h2>
        {Object.keys(stats.byExam || {}).length ? Object.entries(stats.byExam).map(([title, v]) => (
          <div className="list-row" key={title}>
            <span className="grow"><b>{title}</b><small>Попыток: {v.attempts} · Сдано: {v.passed} · Лучший результат: {v.best}%</small></span>
            <div className="progress-bar" style={{ width: 140 }}><i style={{ width: `${v.attempts ? Math.round(v.passed / v.attempts * 100) : 0}%` }} /></div>
          </div>
        )) : <div className="empty">Данных пока нет.</div>}
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <h2>Атлас: вопросы без ответа <span className="count">{(stats.atlasUnanswered || []).length}</span></h2>
        <p className="muted" style={{ marginTop: 0 }}>Что спрашивали курсанты, но база знаний не смогла ответить — повод добавить материал.</p>
        {(stats.atlasUnanswered || []).length ? stats.atlasUnanswered.map(a => (
          <div className="list-row" key={a.id}>
            <span className="grow">
              <b>{a.question}</b>
              <small>{new Date(a.createdAt).toLocaleString('ru-RU')}</small>
            </span>
          </div>
        )) : <div className="empty">Таких вопросов нет — база знаний покрывает запросы.</div>}
      </div>
    </div>
  );
}
