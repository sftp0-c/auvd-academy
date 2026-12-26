import {
  Newspaper, ListChecks, ClipboardCheck, BookOpen, Settings2,
  Database, History, BarChart3, Users, KeyRound, Medal, Map as MapIcon, Wrench, FileText,
} from 'lucide-react';
import { ROLE_LABELS, ACCESS_OPTIONS, USER_ROLES, accessLabel, roleLabel } from '@/lib/roles';

export { ROLE_LABELS, ACCESS_OPTIONS, USER_ROLES, accessLabel, roleLabel };

export const TYPE_LABELS = {
  lecture: 'Лекция', exam: 'Экзамен', news: 'Новость', guide: 'Документ', junior: 'Рядовой состав', hidden: 'Скрыто',
};

export const PERMISSION_LABELS = [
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
  ['ranks:edit', 'Правила повышений и баллы'],
  ['tickets:edit', 'Управление тикетами'],
  ['settings:edit', 'Настройки сайта'],
  ['users:edit', 'Пользователи'],
  ['backup:manage', 'Резервные копии'],
  ['audit:view', 'Журнал действий'],
];

export const TABS = [
  { id: 'news', label: 'Новости', icon: Newspaper },
  { id: 'questions', label: 'Обзвоны', icon: ListChecks },
  { id: 'exams', label: 'Экзамены', icon: ClipboardCheck },
  { id: 'glossary', label: 'Глоссарий', icon: BookOpen },
  { id: 'content', label: 'Материалы', icon: FileText },
  { id: 'ranks', label: 'Повышения', icon: Medal },
  { id: 'map', label: 'Карта', icon: MapIcon },
  { id: 'users', label: 'Пользователи', icon: Users },
  { id: 'permissions', label: 'Права', icon: KeyRound },
  { id: 'settings', label: 'Настройки', icon: Settings2 },
  { id: 'backup', label: 'Бэкап', icon: Database },
  { id: 'audit', label: 'Журнал', icon: History },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
  { id: 'system', label: 'Система', icon: Wrench },
];

export function renderMarkdown(src) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = String(src || '').split('\n');
  const out = [];
  let inList = false;
  const fmt = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  for (const line of lines) {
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
