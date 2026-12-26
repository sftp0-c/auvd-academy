import { isStaff, isAdmin } from './access';

/**
 * Can this role do action?
 * admin has '*' (everything). Others have explicit list in db.permissions[role].
 */
export function can(role, action, db) {
  if (!role) return false;
  if (role === 'admin') return true;
  const list = (db?.permissions && db.permissions[role]) || [];
  if (list.includes('*')) return true;
  return list.includes(action);
}

export function canAny(role, actions, db) {
  return actions.some(a => can(role, a, db));
}

export function assertCan(role, action, db) {
  return can(role, action, db);
}

export function listPermissions() {
  return [
    { id: 'news:edit', label: 'Редактировать новости' },
    { id: 'content:edit', label: 'Редактировать лекции и материалы' },
    { id: 'interviews:edit', label: 'Редактировать вопросы обзвонов и критерии' },
    { id: 'exams:edit', label: 'Редактировать экзамены и вопросы' },
    { id: 'glossary:edit', label: 'Редактировать глоссарий Атласа' },
    { id: 'applications:respond', label: 'Отвечать на заявки и назначать время' },
    { id: 'results:add', label: 'Записывать результаты экзаменов' },
    { id: 'reports:view', label: 'Смотреть отчёты о лекциях' },
    { id: 'reports:create', label: 'Создавать отчёты о лекциях' },
    { id: 'reports:edit', label: 'Редактировать все отчёты' },
    { id: 'events:edit', label: 'Создавать и редактировать события календаря' },
    { id: 'ranks:edit', label: 'Редактировать правила повышений и справочник баллов' },
    { id: 'tickets:edit', label: 'Управлять тикетами (назначать, закрывать)' },
    { id: 'settings:edit', label: 'Менять настройки сайта' },
    { id: 'users:edit', label: 'Управлять пользователями' },
    { id: 'backup:manage', label: 'Резервные копии' },
    { id: 'audit:view', label: 'Журнал действий' },
  ];
}

export { isStaff, isAdmin };
