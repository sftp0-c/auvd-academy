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

await test('вопросы экзамена перемешиваются', async () => {
  const a = await call('GET', '/api/exams?id=exam-start', null, cookie);
  const b = await call('GET', '/api/exams?id=exam-start', null, cookie);
  assert.equal(a.status, 200);
  assert.equal(a.json.questions.length, 30);
  const orderA = a.json.questions.map(q => q.id).join(',');
  const orderB = b.json.questions.map(q => q.id).join(',');
  assert.notEqual(orderA, orderB, 'порядок вопросов должен отличаться');
});

await test('запрос лекции создаётся курсантом', async () => {
  const r = await call('POST', '/api/reports', { action: 'request:create', nick, topic: 'Начало службы', when: '19:00' }, cookie);
  assert.equal(r.status, 200);
  const list = await call('GET', '/api/reports', null, cookie);
  assert.equal(list.json.staff, false);
  assert.ok(list.json.requests.length >= 1);
});

await test('админ видит запрос и может сменить статус', async () => {
  const login = await call('POST', '/api/auth', { action: 'login', login: 'admin@auvd.local', password: 'AUVD-admin-2026' });
  if (login.status !== 200) { console.log('    (пропуск: админ не настроен)'); return; }
  adminCookie = login.cookie;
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

console.log((process.exitCode ? '\nЕСТЬ ОШИБКИ' : '\nВсе проверки пройдены') + ` (${passed} шт.)`);
