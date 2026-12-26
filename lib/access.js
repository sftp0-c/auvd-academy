// Совместимость: логика ролей и доступа теперь в lib/roles.js
export {
  ROLE_LABELS, ROLE_LEVEL, ACCESS_LEVEL, ACCESS_OPTIONS, USER_ROLES,
  CADET_ROLES, isCadetRole, isStaff, isAdmin, canSee, roleLabel,
  ACCESS_VALUES, USER_ROLE_VALUES, accessLabel,
} from './roles';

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

export function typeLabel(type) {
  return TYPE_LABELS[type] || type;
}
