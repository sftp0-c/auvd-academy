// Роли и уровни доступа: единый источник для сервера и клиента.
// Уровни доступа материалов: public < cadet (=1 курс/рядовой) < cadet2 (=2 курс) < instructor < leadership < admin.
// Совместимость: старый access='cadet' видят все курсанты (cadet, cadet1, cadet2); access='cadet1' — только 1 курс,
// access='cadet2' — 2 курс и выше (второкурсник уже прошёл программу 1 курса).

export const ROLE_LABELS = {
  guest: 'Гость',
  cadet: 'Курсант',
  cadet1: 'Академист 1 курса',
  cadet2: 'Академист 2 курса',
  instructor: 'Инструктор',
  leadership: 'Руководство',
  admin: 'Администратор',
  public: 'Все',
};

export const ROLE_LEVEL = {
  guest: 0,
  cadet: 1,
  cadet1: 1,
  cadet2: 2,
  instructor: 3,
  leadership: 4,
  admin: 5,
};

// Для фильтрации материалов: у cadet2 уровень 2 (видит cadet1 и cadet2), у cadet1 — 1.
export const ACCESS_LEVEL = {
  public: 0,
  cadet: 1,
  cadet1: 1,
  cadet2: 2,
  instructor: 3,
  leadership: 4,
  admin: 5,
};

// Значения поля access у материалов (для селектов в админке).
export const ACCESS_OPTIONS = [
  { id: 'public', label: 'Все (включая гостей)' },
  { id: 'cadet', label: 'Все курсанты (1 и 2 курс)' },
  { id: 'cadet1', label: 'Академисты 1 курса и выше' },
  { id: 'cadet2', label: 'Академисты 2 курса и выше' },
  { id: 'instructor', label: 'Инструкторы и выше' },
  { id: 'leadership', label: 'Руководство и выше' },
  { id: 'admin', label: 'Только администратор' },
];

// Роли пользователей (для админки/досье).
export const USER_ROLES = [
  { id: 'cadet', label: 'Курсант' },
  { id: 'cadet1', label: 'Академист 1 курса' },
  { id: 'cadet2', label: 'Академист 2 курса' },
  { id: 'instructor', label: 'Инструктор' },
  { id: 'leadership', label: 'Руководство' },
  { id: 'admin', label: 'Администратор' },
];

export const CADET_ROLES = ['cadet', 'cadet1', 'cadet2'];

export function isCadetRole(role) {
  return CADET_ROLES.includes(role);
}

export function isStaff(role) {
  return role === 'instructor' || role === 'leadership' || role === 'admin';
}

export function isAdmin(role) {
  return role === 'admin';
}

// Строгое разделение курсов: 1-курсники и 2-курсники видят свои материалы,
// общий 'cadet' — все курсанты; инструктор/руководство/админ видят всё.
const ACCESS_VISIBLE = {
  public: ['guest', 'cadet', 'cadet1', 'cadet2', 'instructor', 'leadership', 'admin'],
  cadet: ['cadet', 'cadet1', 'cadet2', 'instructor', 'leadership', 'admin'],
  cadet1: ['cadet1', 'instructor', 'leadership', 'admin'],
  cadet2: ['cadet2', 'instructor', 'leadership', 'admin'],
  instructor: ['instructor', 'leadership', 'admin'],
  leadership: ['leadership', 'admin'],
  admin: ['admin'],
};

export function canSee(role, access) {
  const list = ACCESS_VISIBLE[access];
  return Boolean(list && list.includes(role));
}

export function roleLabel(role) {
  return ROLE_LABELS[role] || role || '—';
}

// Наборы access для использования в API-валидации
export const ACCESS_VALUES = ACCESS_OPTIONS.map(o => o.id);
export const USER_ROLE_VALUES = USER_ROLES.map(o => o.id);

// Человекочитаемое описание уровня
export function accessLabel(access) {
  const o = ACCESS_OPTIONS.find(x => x.id === access);
  return o ? o.label : (ROLE_LABELS[access] || access);
}
