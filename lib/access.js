export const ROLE_LEVEL = { guest: 0, cadet: 1, instructor: 2, leadership: 3, admin: 4 };
export const ACCESS_LEVEL = { public: 0, cadet: 1, instructor: 2, leadership: 3, admin: 4 };

export const ROLE_LABELS = {
  guest: 'Гость',
  cadet: 'Курсант',
  instructor: 'Инструктор',
  leadership: 'Руководство',
  admin: 'Администратор',
  public: 'Все',
};

export const TYPE_LABELS = {
  lecture: 'Лекция',
  exam: 'Экзамен',
  news: 'Новость',
  guide: 'Документ',
  junior: 'Рядовой состав',
  hidden: 'Скрыто',
};

export const STATUS_LABELS = {
  pending: 'Ожидает',
  approved: 'Одобрена',
  rejected: 'Отклонена',
  completed: 'Завершена',
};

export const RESULT_LABELS = {
  passed: 'Зачёт',
  failed: 'Незачёт',
  recorded: 'Записан',
};

export function canSee(role, access) {
  const a = ACCESS_LEVEL[access] ?? 99;
  return a <= (ROLE_LEVEL[role] ?? 0);
}

export function isStaff(role) {
  return role === 'instructor' || role === 'leadership' || role === 'admin';
}

export function isAdmin(role) {
  return role === 'admin';
}

export function accessLabel(access) {
  return ROLE_LABELS[access] || access;
}

export function typeLabel(type) {
  return TYPE_LABELS[type] || type;
}
