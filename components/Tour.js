'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, BrainCircuit, CalendarDays, Check, ClipboardCheck,
  FileSpreadsheet, FileText, GraduationCap, LayoutDashboard, Map, Medal, Radio,
  Scale, Search, Settings2, Shield, Sparkles, Target, UserCheck, Users, X,
} from 'lucide-react';

const ICONS = {
  home: LayoutDashboard, lectures: BookOpen, exams: ClipboardCheck, kb: Scale, cheat: FileText,
  materials: FileText, requests: GraduationCap, reports: FileSpreadsheet, events: CalendarDays,
  ranks: Medal, map: Map, dossier: UserCheck, interviews: Radio, atlas: BrainCircuit,
  profile: Target, admin: Settings2, search: Search, bell: BellIcon(), help: Sparkles,
};

function BellIcon() { return Sparkles; }

// Шаги тура по ролям: интерактивное обучение по разделам сайта.
export function tourStepsFor(role) {
  const cadetSteps = [
    { tab: 'home', icon: 'home', title: 'Добро пожаловать в Академию УВД', text: 'Здесь собрано всё для обучения и службы: лекции, экзамены, база знаний, шпаргалка НПА, заявки на курсы и отчёты. Давайте коротко пройдёмся по разделам — это займёт меньше минуты.', noTarget: true },
    { tab: 'home', icon: 'home', title: 'Главная', text: 'На главной — статистика, быстрые действия «На смену», новости академии и объявления. Кнопки-плитки ведут в основные разделы.' },
    { tab: 'lectures', icon: 'lectures', title: 'Лекции и курсы', text: 'Учебные материалы с видео и текстом. Нажмите на карточку, чтобы открыть лекцию; галочка «В закладки» сохранит её в профиле.' },
    { tab: 'exams', icon: 'exams', title: 'Экзамены и аттестации', text: 'Тесты с вопросами, перемешанными под вас. «Пройти тест» расходует попытку, «Тренировка» — нет. После ответа вы увидите разбор ошибок.' },
    { tab: 'kb', icon: 'kb', title: 'База знаний', text: 'Полные тексты правил проекта и устава УВД по ЦАО с поиском по пунктам. Можно копировать пункты и печатать документы.' },
    { tab: 'cheat', icon: 'cheat', title: 'Шпаргалка НПА', text: '30 законов RMRP: УК, КоАП, ПК, ФЗ. Ищите по номеру статьи или словам, добавляйте статьи в подборку — сроки и штрафы посчитаются автоматически.' },
    { tab: 'requests', icon: 'requests', title: 'Заявки на курсы', text: 'Запишитесь на курс или создайте обращение. Инструктор ответит, назначит время, а вы сможете переписываться в тикете.' },
    { tab: 'reports', icon: 'reports', title: 'Отчёты и лекции', text: 'Оставьте запрос на лекцию: кто вы, что хотите пройти и когда. Проведённые занятия инструкторы фиксируют в отчётах.' },
    { tab: 'events', icon: 'events', title: 'Календарь сборов', text: 'Общие сборы, построения и тренировки. Отмечайтесь «Буду» или «Не смогу», чтобы руководство видело явку.' },
    { tab: 'ranks', icon: 'ranks', title: 'Повышения и баллы', text: 'Ваше звание и требования к следующему. Отмечайте выполненные пункты, а баллы инструкторов считаются автоматически.' },
    { tab: 'atlas', icon: 'atlas', title: 'Атлас AI', text: 'Дежурный помощник: отвечает по уставу, правилам и 30 законам, считает наказания, подсказывает отыгровки и доклады в рацию.' },
    { tab: 'profile', icon: 'profile', title: 'Мой профиль', text: 'Прогресс обучения, результаты экзаменов, закладки, смена пароля и активные сессии. Здесь же можно перезапустить это обучение.' },
    { tab: 'profile', icon: 'help', title: 'Обучение можно пройти заново', text: 'Кнопка «Пройти обучение заново» в профиле или значок ✨ в верхней панели запустят этот тур в любой момент.', noTarget: false, targetKey: 'tour-restart' },
  ];
  const staffSteps = [
    { tab: 'home', icon: 'home', title: 'Панель инструктора', text: 'Вам доступны расширенные разделы: отчёты, обзвоны, досье личного состава, журнал баллов и управление академией.', noTarget: true },
    { tab: 'reports', icon: 'reports', title: 'Отчёты о лекциях', text: 'Подтверждайте запросы курсантов и фиксируйте проведённые лекции: что провели, кто, кому, дата и фото/видео.' },
    { tab: 'requests', icon: 'requests', title: 'Заявки и тикеты', text: 'Отвечайте курсантам, назначайте время занятия и ведите переписку в тикете.' },
    { tab: 'events', icon: 'events', title: 'Календарь сборов', text: 'Создавайте события, смотрите списки ответивших и отправляйте напоминания.' },
    { tab: 'ranks', icon: 'ranks', title: 'Повышения и баллы', text: 'Вносите баллы за инструкторскую и не инструкторскую деятельность, повышайте сотрудников. При наличии права — редактируйте правила повышений.' },
    { tab: 'dossier', icon: 'dossier', title: 'Досье состава', text: 'Сводная карточка сотрудника: прогресс к званию, экзамены, отчёты, заметки руководства.' },
    { tab: 'interviews', icon: 'interviews', title: 'Обзвоны', text: 'Контрольные вопросы и оценочный лист кандидата, архив протоколов.' },
    { tab: 'admin', icon: 'admin', title: 'Администрирование', text: 'Новости, вопросы, экзамены, материалы, глоссарий, права и настройки — в зависимости от ваших прав.' },
    { tab: 'atlas', icon: 'atlas', title: 'Атлас AI', text: 'Помощник по уставу, законам и отработкам — используйте в работе с составом.' },
  ];
  const adminExtra = [
    { tab: 'admin', icon: 'admin', title: 'Центр управления', text: 'В админке теперь можно редактировать правила повышений, карту, количество вопросов в билете, роли академистов 1 и 2 курса, а также править данные через «Систему».', noTarget: false },
  ];
  const commonTop = [
    { tab: null, icon: 'search', title: 'Поиск по всему сайту', text: 'Кнопка «Поиск» или Ctrl+K ищет по базе знаний, шпаргалке, материалам и терминам.', targetKey: 'topbar-search' },
    { tab: null, icon: 'bell', title: 'Уведомления', text: 'Здесь ответы инструкторов, события, напоминания и результаты экзаменов.', targetKey: 'topbar-bell' },
  ];

  if (role === 'admin') return [...cadetSteps.slice(0, 1), ...commonTop, ...staffSteps, ...adminExtra, cadetSteps[cadetSteps.length - 1]];
  if (role === 'instructor' || role === 'leadership') return [staffSteps[0], ...commonTop, ...staffSteps.slice(1), cadetSteps[cadetSteps.length - 1]];
  return [cadetSteps[0], ...commonTop, ...cadetSteps.slice(1)];
}

function getRect(selector) {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  if (r.bottom < 0 || r.top > window.innerHeight) return null;
  return r;
}

export default function Tour({ role, open, onClose, onGo, onFinish, busy }) {
  const steps = useMemo(() => tourStepsFor(role), [role]);
  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState(null);
  const [vw, setVw] = useState(1280);
  const step = steps[Math.min(idx, steps.length - 1)];

  const finish = useCallback(async () => {
    await onFinish?.();
    onClose?.();
  }, [onFinish, onClose]);

  const goTab = useCallback(tab => {
    if (tab && onGo) onGo(tab);
  }, [onGo]);

  // при смене шага — переходим на нужную вкладку и ждём отрисовку
  useEffect(() => {
    if (!open) return undefined;
    setIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open || !step) return undefined;
    if (step.tab) goTab(step.tab);
    setRect(null);
    const measure = () => {
      setVw(window.innerWidth);
      let selector = null;
      if (step.targetKey) selector = `[data-tour="${step.targetKey}"]`;
      else if (step.tab) selector = `[data-tour="nav-${step.tab}"]`;
      if (step.noTarget || !selector) { setRect(null); return; }
      const r = getRect(selector);
      setRect(r);
    };
    const t1 = setTimeout(measure, 80);
    const t2 = setTimeout(measure, 380);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idx]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight') setIdx(i => Math.min(i + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setIdx(i => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, steps.length, finish]);

  if (!open || !step) return null;

  const Icon = ICONS[step.icon] || Sparkles;
  const pad = 6;
  const isLast = idx === steps.length - 1;
  const css = rect ? {
    position: 'fixed',
    left: rect.left - pad, top: rect.top - pad,
    width: rect.width + pad * 2, height: rect.height + pad * 2,
    borderRadius: 12,
    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58), 0 0 0 3px rgba(96, 165, 250, 0.9)',
    zIndex: 120,
    pointerEvents: 'none',
    transition: 'all 0.28s cubic-bezier(.4,0,.2,1)',
  } : null;

  // позиция подсказки
  const cardW = Math.min(360, vw - 24);
  let cardStyle = { position: 'fixed', zIndex: 121, width: cardW, left: (vw - cardW) / 2, top: '50%', transform: 'translateY(-50%)' };
  if (rect) {
    const spaceRight = vw - rect.right;
    const spaceLeft = rect.left;
    const spaceBelow = window.innerHeight - rect.bottom;
    const cardH = 220;
    if (spaceRight > cardW + 30) {
      cardStyle = { position: 'fixed', zIndex: 121, width: cardW, left: rect.right + 18, top: Math.max(16, Math.min(rect.top - 20, window.innerHeight - cardH - 16)) };
    } else if (spaceLeft > cardW + 30) {
      cardStyle = { position: 'fixed', zIndex: 121, width: cardW, left: rect.left - cardW - 18, top: Math.max(16, Math.min(rect.top - 20, window.innerHeight - cardH - 16)) };
    } else if (spaceBelow > 190) {
      cardStyle = { position: 'fixed', zIndex: 121, width: cardW, left: Math.max(12, Math.min(rect.left, vw - cardW - 12)), top: rect.bottom + 16 };
    } else {
      cardStyle = { position: 'fixed', zIndex: 121, width: cardW, left: Math.max(12, Math.min(rect.left, vw - cardW - 12)), top: Math.max(16, rect.top - cardH - 16) };
    }
  }

  return (
    <>
      {css ? <div style={css} /> : <div className="tour-shade" onClick={finish} />}
      <div className="tour-card" style={cardStyle} role="dialog" aria-modal="true" aria-label="Обучение по сайту">
        <div className="tour-top">
          <span className="tour-step">{idx + 1} / {steps.length}</span>
          <button className="tour-close" onClick={finish} aria-label="Закрыть обучение" title="Закрыть (Esc)"><X size={16} /></button>
        </div>
        <div className="tour-icon"><Icon size={22} /></div>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        <div className="tour-dots">
          {steps.map((_, i) => <span key={i} className={i === idx ? 'is-on' : i < idx ? 'is-done' : ''} onClick={() => setIdx(i)} />)}
        </div>
        <div className="tour-actions">
          {idx > 0 ? (
            <button className="tour-btn tour-btn--ghost" onClick={() => setIdx(i => i - 1)}><ArrowLeft size={14} /> Назад</button>
          ) : <button className="tour-btn tour-btn--ghost" onClick={finish}>Пропустить</button>}
          {isLast ? (
            <button className="tour-btn tour-btn--primary" disabled={busy} onClick={finish}><Check size={15} /> Завершить</button>
          ) : (
            <button className="tour-btn tour-btn--primary" onClick={() => setIdx(i => i + 1)}>Далее <ArrowRight size={14} /></button>
          )}
        </div>
      </div>
    </>
  );
}
