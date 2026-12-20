// Система званий и повышений Академии УВД (АУСБ).
// Хранится в db.ranks (миграция в lib/store.js), редактируется в админке.

export const DEFAULT_RANKS = {
  // Курсантские курсы: что нужно сделать, чтобы перейти на следующее звание.
  courses: [
    {
      id: 'course-1',
      title: '1-й курс обучения',
      from: 'Рядовой',
      to: 'Младший Сержант',
      requirements: [
        'Прослушать Вступительную лекцию от сотрудника АУВД',
        'Прослушать Основную лекцию 1 курса УВД от сотрудника АУВД',
        'Участие в тренировке по строевой подготовке',
        'Участие в тренировке по физической подготовке',
        'Принять присягу в присутствии сотрудника АУВД',
        'Пройти промежуточную аттестацию у сотрудника АУВД',
      ],
    },
    {
      id: 'course-2',
      title: '2-й курс обучения',
      from: 'Младший Сержант',
      to: 'Сержант Полиции',
      requirements: [
        'Прослушать Основную лекцию 2-го курса',
        'Прослушать первую часть лекции по законодательству от сотрудника АУВД',
        'Прослушать вторую часть лекции по законодательству от сотрудника АУВД',
        'Отстоять на посту у боллард 30 минут, делая доклад каждые 10 минут',
        'Участие в тренировке по задержанию в присутствии сотрудника АУВД',
        'Запросить роли в МОССЕТИ, упомянув начальство; к рапорту приложить ссылку на запрос ролей',
        'Скачать оверлей «Памятка» по законодательству, прослушать обучение от преподавателя АУВД по использованию памяток',
        'Пройти аттестацию 2-го курса у сотрудника АУВД',
      ],
    },
  ],
  // Звания сотрудников АУСБ: повышение по совокупности заслуг (инструкторская + не инструкторская деятельность).
  ranks: [
    {
      id: 'r-sergeant',
      from: 'Сержант Полиции',
      to: 'Ст. Сержант Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 2 },
        { key: 'lectures', label: 'Лекции курсантам', need: 2 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 2 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 2 },
        { key: 'postavki', label: 'Поставки', need: 1 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 150 },
      ],
    },
    {
      id: 'r-st-sergeant',
      from: 'Ст. Сержант Полиции',
      to: 'Старшина Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 3 },
        { key: 'lectures', label: 'Лекции курсантам', need: 4 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 4 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 4 },
        { key: 'postavki', label: 'Поставки', need: 2 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 200 },
      ],
    },
    {
      id: 'r-starshina',
      from: 'Старшина Полиции',
      to: 'Прапорщик Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 3 },
        { key: 'lectures', label: 'Лекции курсантам', need: 5 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 4 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 4 },
        { key: 'postavki', label: 'Поставки', need: 4 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 300 },
      ],
    },
    {
      id: 'r-praporshchik',
      from: 'Прапорщик Полиции',
      to: 'Старший Прапорщик Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 3 },
        { key: 'lectures', label: 'Лекции курсантам', need: 6 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 5 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 6 },
        { key: 'postavki', label: 'Поставки', need: 6 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 500 },
      ],
    },
    {
      id: 'r-st-praporshchik',
      from: 'Старший Прапорщик Полиции',
      to: 'Мл. Лейтенант Полиции',
      requirements: [
        { key: 'militaryId', label: 'Наличие военного билета', need: 1, boolean: true },
        { key: 'interviews', label: 'Собеседования', need: 4 },
        { key: 'lectures', label: 'Лекции курсантам', need: 7 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 7 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 7 },
        { key: 'postavki', label: 'Поставки', need: 6 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 650 },
      ],
    },
    {
      id: 'r-ml-lieutenant',
      from: 'Мл. Лейтенант Полиции',
      to: 'Лейтенант Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 4 },
        { key: 'lectures', label: 'Лекции курсантам', need: 7 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 7 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 7 },
        { key: 'postavki', label: 'Поставки', need: 7 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 700 },
      ],
    },
    {
      id: 'r-lieutenant',
      from: 'Лейтенант Полиции',
      to: 'Ст. Лейтенант Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 4 },
        { key: 'lectures', label: 'Лекции курсантам', need: 7 },
        { key: 'trainings', label: 'Тренировки курсантам', need: 7 },
        { key: 'attestations', label: 'Аттестации курсантам', need: 7 },
        { key: 'postavki', label: 'Поставки', need: 7 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 800 },
      ],
    },
    {
      id: 'r-st-lieutenant',
      from: 'Ст. Лейтенант Полиции',
      to: 'Капитан Полиции',
      requirements: [
        { key: 'interviews', label: 'Собеседования', need: 6 },
        { key: 'nonInstructor', label: 'Баллы не инструкторской деятельности', need: 1000 },
      ],
    },
  ],
  // Инструкторская ветка (АУСБ): от практиканта до старшего преподавателя.
  instructorLadder: [
    { id: 'i-intern', from: 'Практикант АУВД', to: 'Младший инструктор', requirements: [{ key: 'internship', label: 'Прохождение стажировки', need: 1, boolean: true }] },
    { id: 'i-junior', from: 'Младший инструктор', to: 'Преподаватель АУВД', requirements: [{ key: 'instructorPoints', label: 'Баллы инструкторской деятельности', need: 600 }] },
    { id: 'i-prepod', from: 'Преподаватель АУВД', to: 'Старший преподаватель АУВД', requirements: [{ key: 'instructorPoints', label: 'Баллы инструкторской деятельности', need: 1500 }, { key: 'captain', label: 'Иметь звание Капитан полиции', need: 1, boolean: true }] },
  ],
  // Деятельность инструктора: за что начисляются баллы.
  activities: [
    { id: 'a-intro', title: 'Проведение Вступительной лекции 1 курса', category: 'instructor', points: 15, metric: 'lectures' },
    { id: 'a-main1', title: 'Проведение Основной лекции 1 курса', category: 'instructor', points: 15, metric: 'lectures' },
    { id: 'a-main2', title: 'Проведение Основной лекции 2 курса', category: 'instructor', points: 25, metric: 'lectures' },
    { id: 'a-law1', title: 'Проведение лекции «Законодательство 1-я часть»', category: 'instructor', points: 25, metric: 'lectures' },
    { id: 'a-law2', title: 'Проведение лекции «Законодательство 2-я часть»', category: 'instructor', points: 25, metric: 'lectures' },
    { id: 'a-oath', title: 'Проведение присяги', category: 'instructor', points: 20, metric: 'oaths' },
    { id: 'a-drill', title: 'Проведение тренировки по строевой подготовке', category: 'instructor', points: 25, metric: 'trainings' },
    { id: 'a-detention', title: 'Проведение тренировки по задержанию', category: 'instructor', points: 30, metric: 'trainings' },
    { id: 'a-reports', title: 'Проверка рапортов курсантов', category: 'instructor', points: 10, metric: 'checks' },
    { id: 'a-interview', title: 'Участие в организации и проведении собеседования', category: 'instructor', points: 30, metric: 'interviews' },
    { id: 'a-statements', title: 'Проверка электронных заявлений', category: 'instructor', points: 20, metric: 'checks' },
    { id: 'a-attest', title: 'Проведение аттестации курсантов', category: 'instructor', points: 25, metric: 'attestations' },

    { id: 'a-arrest', title: 'Арест', category: 'other', points: 15, metric: 'other' },
    { id: 'a-fine', title: 'Штраф', category: 'other', points: 10, metric: 'other' },
    { id: 'a-event', title: 'Участие в мероприятии организации', category: 'other', points: 75, metric: 'other' },
    { id: 'a-global-event', title: 'Участие в глобальном мероприятии', category: 'other', points: 100, metric: 'other' },
    { id: 'a-postavka', title: 'Участие в поставке', category: 'other', points: 25, metric: 'postavki' },
    { id: 'a-raid', title: 'Участие в налёте', category: 'other', points: 20, metric: 'other' },
    { id: 'a-apartments', title: 'Участие в ограблении квартир', category: 'other', points: 25, metric: 'other' },
    { id: 'a-kraz', title: 'Участие на ВЗК «Война За КРАЗ»', category: 'other', points: 40, metric: 'other' },
    { id: 'a-defense', title: 'Успешное отбитие грабежа квартиры', category: 'other', points: 20, metric: 'other' },
    { id: 'a-fsin', title: 'Участие в нападении на ФСИН', category: 'other', points: 75, metric: 'other' },
    { id: 'a-post', title: 'Пост/патруль 30 минут с докладом каждые 10 минут', category: 'other', points: 40, metric: 'other' },
  ],
};

export function getRanks(db) {
  return db?.ranks || DEFAULT_RANKS;
}

export function rankTitle(ranks, id) {
  const list = [...(ranks.courses || []), ...(ranks.ranks || []), ...(ranks.instructorLadder || [])];
  const item = list.find(x => x.id === id);
  return item ? item.to : '';
}

export function nextRank(ranks, current) {
  if (!current) return null;
  const all = [...(ranks.courses || []), ...(ranks.ranks || []), ...(ranks.instructorLadder || [])];
  return all.find(x => x.from === current) || null;
}

export function activityMeta(ranks, activityId) {
  return (ranks.activities || []).find(x => x.id === activityId) || null;
}

export function activityPoints(ranks, activityId) {
  const a = activityMeta(ranks, activityId);
  return a ? Number(a.points) || 0 : 0;
}

export function metricValue(key, entries, ranks) {
  const list = entries || [];
  // количество единиц деятельности: запись с count=2 считается за две
  const count = metric => list
    .filter(e => (activityMeta(ranks, e.activityId)?.metric) === metric)
    .reduce((s, e) => s + Math.max(1, Number(e.count) || 1), 0);
  if (key === 'nonInstructor') {
    return list.reduce((s, e) => {
      const m = activityMeta(ranks, e.activityId);
      return s + (m && m.category === 'other' ? (Number(e.points) || 0) : 0);
    }, 0);
  }
  if (key === 'instructorPoints') {
    return list.reduce((s, e) => {
      const m = activityMeta(ranks, e.activityId);
      return s + (m && m.category === 'instructor' ? (Number(e.points) || 0) : 0);
    }, 0);
  }
  return count(key);
}

// Прогресс по шагу повышения (курс или звание).
// step.requirements: строки (курс) или объекты { key, label, need, boolean } (звание).
export function computeProgress(ranks, step, { entries = [], checks = {}, user = null } = {}) {
  if (!step) return null;
  const items = (step.requirements || []).map((req, i) => {
    if (typeof req === 'string') {
      return { key: String(i), label: req, have: checks[String(i)] ? 1 : 0, need: 1, boolean: true, done: !!checks[String(i)] };
    }
    if (req.boolean) {
      let done = !!checks[req.key];
      if (req.key === 'captain' && /капитан/i.test(user?.rank || '')) done = true;
      return { key: req.key, label: req.label, have: done ? 1 : 0, need: 1, boolean: true, done };
    }
    const need = Number(req.need) || 1;
    const have = metricValue(req.key, entries, ranks);
    return { key: req.key, label: req.label, have, need, boolean: false, done: have >= need };
  });
  const doneCount = items.filter(it => it.done).length;
  return {
    stepId: step.id,
    from: step.from,
    to: step.to,
    items,
    doneAll: items.length > 0 && doneCount === items.length,
    doneCount,
    total: items.length,
    pct: items.length ? Math.round((doneCount / items.length) * 100) : 0,
  };
}

// Сводка по записям журнала: суммы по каждой метрике и категории.
export function journalSummary(ranks, entries) {
  const totals = {};
  const byActivity = {};
  for (const e of entries || []) {
    const pts = Number(e.points) || 0;
    const meta = activityMeta(ranks, e.activityId);
    const metric = meta?.metric || 'other';
    totals[metric] = (totals[metric] || 0) + pts;
    const cat = meta?.category || 'other';
    totals[cat] = (totals[cat] || 0) + pts;
    totals.all = (totals.all || 0) + pts;
    if (!byActivity[e.activityId]) byActivity[e.activityId] = { count: 0, points: 0 };
    byActivity[e.activityId].count += 1;
    byActivity[e.activityId].points += pts;
  }
  const units = metric => (entries || [])
    .filter(e => (activityMeta(ranks, e.activityId)?.metric) === metric)
    .reduce((s, e) => s + Math.max(1, Number(e.count) || 1), 0);
  totals.interviewsCount = units('interviews');
  totals.postavkiCount = units('postavki');
  return { totals, byActivity };
}
