// Базовые API-проверки: авторизация, экзамены (перемешивание), отчёты, админка.
// Запуск: node tests/api.test.mjs  (сервер должен быть запущен на http://127.0.0.1:3000)
import assert from 'node:assert';

const BASE = process.env.AUVD_BASE || 'http://127.0.0.1:3000';

async function call(method, path, body, cookie) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.get('set-cookie');
  const json = await res.json().catch(() => null);
  return { status: res.status, json, cookie: sc ? sc.split(';')[0] : cookie };
}

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('  FAIL ' + name + ' → ' + e.message); process.exitCode = 1; }
}

const nick = 'ci' + Date.now();
let cookie = '';
let adminCookie = '';

// Bootstrap: на пустой базе первый зарегистрированный становится администратором.
// Тогда заводим отдельного админа заранее, чтобы проверки курсанта шли под курсантом.
{
  const boot = await call('POST', '/api/auth', { action: 'login', login: 'admin@auvd.local', password: 'AUVD-admin-2026' });
  if (boot.status === 200) adminCookie = boot.cookie;
  else {
    const first = await call('POST', '/api/auth', { action: 'register', login: 'bootadmin' + Date.now(), staticId: '000-001', password: 'secret123' });
    if (first.status === 201) adminCookie = first.cookie;
  }
}

await test('регистрация по нику/статику/паролю', async () => {
  const r = await call('POST', '/api/auth', { action: 'register', login: nick, staticId: '123-456', password: 'secret123' });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.member.login, nick);
  cookie = r.cookie;
});

await test('вход по нику', async () => {
  const r = await call('POST', '/api/auth', { action: 'login', login: nick, password: 'secret123' });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
});

await test('вход с неверным паролем отклоняется', async () => {
  const r = await call('POST', '/api/auth', { action: 'login', login: nick, password: 'wrong' });
  assert.equal(r.status, 401);
});

await test('профиль персонажа сохраняется', async () => {
  const r = await call('POST', '/api/portal', { action: 'member:profile', characterName: 'Иван Тестов', staticId: '123-456', avatarData: '' }, cookie);
  assert.equal(r.status, 200);
});

await test('вопросы экзамена сохраняются при F5 и перемешиваются между пользователями', async () => {
  const a = await call('GET', '/api/exams?id=exam-start', null, cookie);
  const b = await call('GET', '/api/exams?id=exam-start', null, cookie);
  assert.equal(a.status, 200);
  assert.equal(a.json.questions.length, 30);
  const orderA = a.json.questions.map(q => q.id).join(',');
  const orderB = b.json.questions.map(q => q.id).join(',');
  assert.equal(orderA, orderB, 'активная попытка должна сохраняться при обновлении');
  const nick2 = 'ci2' + Date.now();
  const r2 = await call('POST', '/api/auth', { action: 'register', login: nick2, staticId: '234-567', password: 'secret123' });
  await call('POST', '/api/portal', { action: 'member:profile', characterName: 'Пётр Тестов', staticId: '234-567', avatarData: '' }, r2.cookie);
  const c = await call('GET', '/api/exams?id=exam-start', null, r2.cookie);
  assert.notEqual(orderA, c.json.questions.map(q => q.id).join(','), 'порядок вопросов должен отличаться у разных пользователей');
});

await test('запрос лекции создаётся курсантом', async () => {
  const r = await call('POST', '/api/reports', { action: 'request:create', nick, topic: 'Начало службы', when: '19:00' }, cookie);
  assert.equal(r.status, 200);
  const list = await call('GET', '/api/reports', null, cookie);
  assert.equal(list.json.staff, false);
  assert.ok(list.json.requests.length >= 1);
});

await test('админ видит запрос и может сменить статус', async () => {
  if (!adminCookie) { console.log('    (пропуск: админ не настроен)'); return; }
  const list = await call('GET', '/api/reports', null, adminCookie);
  assert.equal(list.json.staff, true);
  const req = list.json.requests.find(r => r.nick === nick);
  assert.ok(req, 'запрос не найден');
  const st = await call('POST', '/api/reports', { action: 'request:status', id: req.id, status: 'approved' }, adminCookie);
  assert.equal(st.status, 200);
});

await test('создание отчёта инструктора', async () => {
  if (!adminCookie) return;
  const r = await call('POST', '/api/reports', {
    action: 'report:save', conducted: 'Тестовая лекция', lecturer: 'Инструктор', audience: 'Курсанты', date: '2026-12-20', media: [], notes: '',
  }, adminCookie);
  assert.equal(r.status, 200);
});

await test('админка: настройки и глоссарий', async () => {
  if (!adminCookie) return;
  const s = await call('POST', '/api/admin', { action: 'settings:save', announcement: '' }, adminCookie);
  assert.equal(s.status, 200);
  const g = await call('GET', '/api/glossary', null, adminCookie);
  assert.equal(g.status, 200);
  assert.ok(Array.isArray(g.json.glossary));
});

await test('база знаний и Атлас отвечают', async () => {
  const kb = await call('GET', '/api/kb');
  assert.equal(kb.status, 200);
  assert.ok(kb.json.documents.length >= 20);
  const a = await call('POST', '/api/atlas', { question: 'Что такое MG?' }, cookie);
  assert.equal(a.status, 200);
  assert.ok(a.json.answer.length > 20);
});

await test('health-check отвечает', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
});

await test('шпаргалка: разделы, поиск и статья', async () => {
  const list = await call('GET', '/api/cheatsheet');
  assert.equal(list.status, 200);
  assert.equal(list.json.meta.total, 1410);
  assert.equal(list.json.docs.length, 30);
  assert.ok(list.json.quick['УК'].length >= 40);
  const q = await call('GET', '/api/cheatsheet?q=' + encodeURIComponent('убийство'));
  assert.equal(q.status, 200);
  assert.ok(q.json.results.length > 0);
  const e = await call('GET', '/api/cheatsheet?id=' + encodeURIComponent('1:37.1'));
  assert.equal(e.status, 200);
  assert.ok(e.json.entry.penalty.startsWith('7 г.'));
  assert.ok(e.json.entry.body.includes('\n'), 'в тексте статьи должны быть переносы строк');
  const doc = await call('GET', '/api/cheatsheet?doc=' + encodeURIComponent('УК'));
  assert.equal(doc.status, 200);
  assert.equal(doc.json.entries.length, 305);
});

await test('повышения: справочник и прогресс курсанта', async () => {
  const r = await call('GET', '/api/ranks', null, cookie);
  assert.equal(r.status, 200);
  assert.ok(r.json.ranks.activities.length >= 20);
  assert.ok(r.json.ranks.courses.length >= 2);
  assert.ok(r.json.me.progress, 'у курсанта должен быть прогресс к следующему званию');
  assert.equal(r.json.me.canJournal, false);
});

await test('повышения: курсант не может вносить баллы', async () => {
  const r = await call('POST', '/api/ranks', { action: 'entry:save', activityId: 'a-intro', whoAccepted: '@x', whoFrom: '@y', date: '2026-12-21' }, cookie);
  assert.equal(r.status, 403);
});

await test('повышения: инструктор вносит баллы, они считаются', async () => {
  if (!adminCookie) return;
  const e = await call('POST', '/api/ranks', { action: 'entry:save', activityId: 'a-interview', whoAccepted: '@admin', whoFrom: '@cadet', date: '2026-12-21', count: 2 }, adminCookie);
  assert.equal(e.status, 200);
  const r = await call('GET', '/api/ranks', null, adminCookie);
  assert.ok(r.json.me.totals.all >= 60);
  assert.ok(r.json.me.totals.interviews >= 60);
});

await test('календарь: события и ответ «Буду»', async () => {
  const list = await call('GET', '/api/events', null, cookie);
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.json.events));
  if (!adminCookie) return;
  const ev = await call('POST', '/api/events', { action: 'event:save', title: 'Тестовый сбор', type: 'сбор', startsAt: Date.now() + 86400000, durationMin: 30, limit: 0 }, adminCookie);
  assert.equal(ev.status, 200);
  const after = await call('GET', '/api/events', null, adminCookie);
  const created = after.json.events.find(x => x.title === 'Тестовый сбор');
  assert.ok(created, 'событие не найдено');
  const rsvp = await call('POST', '/api/events', { action: 'event:rsvp', id: created.id, value: 'going' }, cookie);
  assert.equal(rsvp.status, 200);
  const list2 = await call('GET', '/api/events', null, cookie);
  assert.equal(list2.json.events.find(x => x.id === created.id).my, 'going');
  await call('POST', '/api/events', { action: 'event:delete', id: created.id }, adminCookie);
});

await test('роли академистов 1/2 курса и доступ к экзаменам по ролям', async () => {
  if (!adminCookie) return;
  const c1n = 'ci1_' + Date.now();
  const c2n = 'ci2_' + Date.now();
  const r1 = await call('POST', '/api/auth', { action: 'register', login: c1n, staticId: '311-222', password: 'secret123', role: 'cadet1' });
  const r2 = await call('POST', '/api/auth', { action: 'register', login: c2n, staticId: '333-444', password: 'secret123', role: 'cadet2' });
  assert.equal(r1.json.member.role, 'cadet1');
  assert.equal(r2.json.member.role, 'cadet2');
  await call('POST', '/api/portal', { action: 'member:profile', characterName: 'Курс Первый', staticId: '311-222', avatarData: '' }, r1.cookie);
  await call('POST', '/api/portal', { action: 'member:profile', characterName: 'Курс Второй', staticId: '333-444', avatarData: '' }, r2.cookie);
  const ex = await call('POST', '/api/admin', { action: 'exam:save', title: 'Тест курса 1', description: 'x', questionCount: 5, passPercent: 80, attemptLimit: 2, retryDelayMin: 0, access: 'cadet1', published: true }, adminCookie);
  assert.equal(ex.status, 200);
  const list = await call('GET', '/api/exams-admin', null, adminCookie);
  const created = list.json.exams.find(e => e.spec.title === 'Тест курса 1');
  assert.ok(created, 'экзамен не создан');
  const qs = Array.from({ length: 10 }, (_, i) => ({ text: 'Вопрос ' + (i + 1), options: ['A', 'B', 'C'], answer: 0 }));
  await call('POST', '/api/admin', { action: 'exam:import', examId: created.spec.id, json: JSON.stringify(qs) }, adminCookie);
  const g1 = await call('GET', '/api/exams?id=' + created.spec.id, null, r1.cookie);
  assert.equal(g1.status, 200);
  assert.equal(g1.json.questions.length, 5, 'в билете должно быть 5 вопросов из 10');
  assert.equal(g1.json.minScore, 4, 'порог 80% от 5 = 4');
  const g2 = await call('GET', '/api/exams?id=' + created.spec.id, null, r2.cookie);
  assert.equal(g2.status, 403, 'второкурсник не должен видеть экзамен 1 курса');
  const p2 = await call('GET', '/api/portal', null, r2.cookie);
  assert.ok(!p2.json.content.some(c => c.id === created.spec.id), 'карточка экзамена не должна быть видна 2 курсу');
  const p1 = await call('GET', '/api/portal', null, r1.cookie);
  assert.ok(p1.json.content.some(c => c.id === created.spec.id), 'карточка экзамена должна быть видна 1 курсу');
  const rk = await call('GET', '/api/ranks', null, r2.cookie);
  assert.equal(rk.json.me.effectiveRank, 'Младший Сержант');
  assert.equal(rk.json.me.next.to, 'Сержант Полиции');
  await call('POST', '/api/admin', { action: 'exam:delete', id: created.spec.id }, adminCookie);
});

await test('карта: метки и настройки', async () => {
  const m = await call('GET', '/api/map');
  assert.equal(m.status, 200);
  assert.ok(m.json.points.length >= 5);
  if (!adminCookie) return;
  const save = await call('POST', '/api/map', { action: 'point:save', title: 'Тестовая точка', short: 'ТТ', x: 12, y: 34, color: 'green', kind: 'объект', description: 'тест' }, adminCookie);
  assert.equal(save.status, 200);
  const m2 = await call('GET', '/api/map');
  const p = m2.json.points.find(x => x.short === 'ТТ');
  assert.ok(p, 'метка не сохранена');
  await call('POST', '/api/map', { action: 'point:delete', id: p.id }, adminCookie);
});

await test('правила повышений редактируются через API', async () => {
  if (!adminCookie) return;
  const r = await call('GET', '/api/ranks', null, adminCookie);
  assert.ok(r.json.canEditRanks, 'админ должен иметь право редактировать правила');
  const ranks = JSON.parse(JSON.stringify(r.json.ranks));
  ranks.courses[0].requirements.push('Тестовое требование');
  const save = await call('POST', '/api/ranks', { action: 'ranks:save', ranks }, adminCookie);
  assert.equal(save.status, 200);
  const r2 = await call('GET', '/api/ranks', null, adminCookie);
  assert.ok(r2.json.ranks.courses[0].requirements.includes('Тестовое требование'));
  ranks.courses[0].requirements.pop();
  await call('POST', '/api/ranks', { action: 'ranks:save', ranks }, adminCookie);
});

await test('админ: массовое обновление и системные правки', async () => {
  if (!adminCookie) return;
  const list = await call('GET', '/api/portal', null, adminCookie);
  const target = (list.json.members || []).find(m => m.login && m.login.startsWith('ci'));
  if (!target) return;
  const b = await call('POST', '/api/portal', { action: 'member:bulk', ids: [target.id], department: 'Тест-отдел' }, adminCookie);
  assert.equal(b.status, 200);
  const sys = await call('POST', '/api/admin', { action: 'system:save', settings: { ...list.json.settings, footerNote: 'Тест футер' } }, adminCookie);
  assert.equal(sys.status, 200);
  const list2 = await call('GET', '/api/portal', null, adminCookie);
  assert.equal(list2.json.settings.footerNote, 'Тест футер');
  await call('POST', '/api/admin', { action: 'system:save', settings: { ...list.json.settings, footerNote: 'Учебный проект RMRP · 2026' } }, adminCookie);
});

await test('опросы: создание, голосование, результаты', async () => {
  if (!adminCookie) return;
  const pc = await call('POST', '/api/polls', { action: 'poll:save', title: 'Тестовый опрос', description: 'x', options: ['А', 'Б'], multi: false, audience: 'all', showResults: true }, adminCookie);
  assert.equal(pc.status, 200);
  const pid = pc.json.id;
  assert.ok(pid);
  const list = await call('GET', '/api/polls', null, cookie);
  assert.equal(list.status, 200);
  const poll = list.json.polls.find(p => p.id === pid);
  assert.ok(poll, 'опрос не найден');
  const v = await call('POST', '/api/polls', { action: 'poll:vote', id: pid, optionIds: [poll.options[0].id] }, cookie);
  assert.equal(v.status, 200);
  assert.equal(v.json.poll.totalVotes, 1);
  const det = await call('GET', '/api/polls?id=' + pid, null, adminCookie);
  assert.equal(det.json.poll.voters.length, 1);
  await call('POST', '/api/polls', { action: 'poll:delete', id: pid }, adminCookie);
});

await test('push: ключ VAPID и подписка', async () => {
  const g = await call('GET', '/api/push', null, cookie);
  assert.equal(g.status, 200);
  assert.ok(g.json.publicKey && g.json.publicKey.length > 40, 'нет публичного ключа VAPID');
  const sub = { endpoint: 'https://example.com/push/test-' + Date.now(), keys: { p256dh: 'BOr7b3m8c0d1e2f3g4h5i6j7k8l9m0n1o2p3q4r5s6t7u8v9w0x1y2z3a4b5c6d7e8f9g0h1i2j3k4l5m6n7o8p9q0r1s2t3u4v5w6x7y8z9a0b1c2d3e4f5g6h7i8j9k0l1m2n3o4p5q6r7s8t9u0v1w2x3y4z5', auth: 'AAAA' } };
  const r = await call('POST', '/api/push', { action: 'subscribe', subscription: sub }, cookie);
  assert.equal(r.status, 200);
  assert.ok(r.json.count >= 1);
  const u = await call('POST', '/api/push', { action: 'unsubscribe', endpoint: sub.endpoint }, cookie);
  assert.equal(u.status, 200);
});

await test('конструктор тестов: несколько ответов, картинка, тема, время на вопрос', async () => {
  if (!adminCookie) return;
  const ex = await call('POST', '/api/admin', { action: 'exam:save', title: 'Тест мульти', description: 'x', questionCount: 2, passPercent: 50, attemptLimit: 3, retryDelayMin: 0, questionTimeSec: 20, topics: ['Тема'], access: 'cadet', published: true }, adminCookie);
  assert.equal(ex.status, 200);
  const list = await call('GET', '/api/exams-admin', null, adminCookie);
  const created = list.json.exams.find(e => e.spec.title === 'Тест мульти');
  assert.ok(created);
  assert.equal(created.spec.questionTimeSec, 20);
  const q1 = await call('POST', '/api/admin', { action: 'exam:question:save', examId: created.spec.id, text: 'Мульти вопрос', options: ['да', 'нет', 'возможно'], answers: [0, 2], multi: true, image: '/x.png', topic: 'Тема' }, adminCookie);
  assert.equal(q1.status, 200);
  const q2 = await call('POST', '/api/admin', { action: 'exam:question:save', examId: created.spec.id, text: 'Обычный', options: ['да', 'нет'], answer: 1 }, adminCookie);
  assert.equal(q2.status, 200);
  const g = await call('GET', '/api/exams?id=' + created.spec.id, null, cookie);
  assert.equal(g.status, 200);
  assert.equal(g.json.questions.length, 2);
  assert.ok(g.json.questions.some(q => q.multi), 'должен быть вопрос с несколькими ответами');
  assert.equal(g.json.questionTimeSec, 20);
  const mq = g.json.questions.find(q => q.multi);
  const correct = [];
  mq.options.forEach((o, i) => { if (o === 'да' || o === 'возможно') correct.push(i); });
  const sq = g.json.questions.find(q => !q.multi);
  const answers = { [mq.id]: correct, [sq.id]: sq.options.indexOf('нет') };
  const sub = await call('POST', '/api/exams', { examId: created.spec.id, answers }, cookie);
  assert.equal(sub.status, 200);
  assert.equal(sub.json.score, 2);
  assert.equal(sub.json.passed, true);
  await call('POST', '/api/admin', { action: 'exam:delete', id: created.spec.id }, adminCookie);
});

console.log((process.exitCode ? '\nЕСТЬ ОШИБКИ' : '\nВсе проверки пройдены') + ` (${passed} шт.)`);
