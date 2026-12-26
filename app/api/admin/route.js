import { NextResponse } from 'next/server';
import { getDb, saveDb, DEFAULT_SETTINGS, DEFAULT_CRITERIA } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';
import { ACCESS_VALUES, USER_ROLE_VALUES } from '@/lib/roles';

const ok = (message = 'Сохранено') => NextResponse.json({ ok: true, message });
const err = (error, status = 400) => NextResponse.json({ error }, { status });

function str(v, max = 20000) {
  return String(v ?? '').slice(0, max);
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const role = user.role;

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

  /* ================= NEWS ================= */
  if (action === 'news:save') {
    if (!can(role, 'news:edit', db) && !can(role, 'content:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const title = str(body.title, 200).trim();
    if (!title) return err('Укажите заголовок новости');
    const data = {
      type: 'news',
      title,
      description: str(body.description, 500).trim(),
      body: str(body.body, 20000),
      url: str(body.url, 500).trim(),
      access: ['public', 'cadet', 'cadet1', 'cadet2', 'instructor', 'leadership', 'admin'].includes(body.access) ? body.access : 'public',
      pinned: !!body.pinned,
      published: body.published !== false,
      cover: str(body.cover, 500),
    };
    if (body.id) {
      const item = db.content.find(c => c.id === body.id);
      if (!item) return err('Новость не найдена', 404);
      Object.assign(item, data, { updatedAt: Date.now() });
      audit(db, user, 'news:edit', title, `id ${item.id}`);
    } else {
      db.content.push({ id: uid(), ...data, createdBy: user.id, createdAt: Date.now(), updatedAt: Date.now() });
      audit(db, user, 'news:create', title);
    }
    saveDb(db);
    return ok(body.id ? 'Новость обновлена' : 'Новость опубликована');
  }

  if (action === 'news:delete') {
    if (!can(role, 'news:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const item = db.content.find(c => c.id === body.id);
    if (!item) return err('Новость не найдена', 404);
    const idx = db.content.indexOf(item);
    db.content.splice(idx, 1);
    db.trash = db.trash || [];
    db.trash.push({ item, deletedAt: Date.now(), deletedBy: user.name });
    audit(db, user, 'news:delete', item.title);
    saveDb(db);
    return ok('Новость удалена (можно восстановить)');
  }

  if (action === 'news:pin') {
    if (!can(role, 'news:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const item = db.content.find(c => c.id === body.id);
    if (!item) return err('Новость не найдена', 404);
    item.pinned = !!body.pinned;
    item.updatedAt = Date.now();
    saveDb(db);
    return ok(item.pinned ? 'Новость закреплена' : 'Новость откреплена');
  }

  if (action === 'trash:restore') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    const idx = (db.trash || []).findIndex(t => t.item?.id === body.id);
    if (idx < 0) return err('Запись не найдена', 404);
    const { item } = db.trash[idx];
    db.trash.splice(idx, 1);
    db.content.push(item);
    audit(db, user, 'trash:restore', item.title);
    saveDb(db);
    return ok('Восстановлено');
  }

  /* ================= CONTENT (lectures/materials) ================= */
  if (action === 'content:save') {
    if (!can(role, 'content:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const title = str(body.title, 200).trim();
    if (!title) return err('Укажите название');
    const types = ['lecture', 'exam', 'news', 'guide', 'junior'];
    const data = {
      type: types.includes(body.type) ? body.type : 'lecture',
      title,
      description: str(body.description, 500).trim(),
      body: str(body.body, 100000),
      url: str(body.url, 500).trim(),
      access: ['public', 'cadet', 'cadet1', 'cadet2', 'instructor', 'leadership', 'admin'].includes(body.access) ? body.access : 'cadet',
      cover: str(body.cover, 500),
      published: body.published !== false,
      attachments: Array.isArray(body.attachments) ? body.attachments.slice(0, 20) : [],
    };
    if (body.id) {
      const item = db.content.find(c => c.id === body.id);
      if (!item) return err('Материал не найден', 404);
      Object.assign(item, data, { updatedAt: Date.now() });
      audit(db, user, 'content:edit', title);
    } else {
      db.content.push({ id: uid(), ...data, order: db.content.length, createdBy: user.id, createdAt: Date.now(), updatedAt: Date.now() });
      audit(db, user, 'content:create', title);
    }
    saveDb(db);
    return ok('Материал сохранён');
  }

  if (action === 'content:delete') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    const idx = db.content.findIndex(c => c.id === body.id);
    if (idx < 0) return err('Материал не найден', 404);
    const [item] = db.content.splice(idx, 1);
    db.trash = db.trash || [];
    db.trash.push({ item, deletedAt: Date.now(), deletedBy: user.name });
    audit(db, user, 'content:delete', item.title);
    saveDb(db);
    return ok('Материал удалён (в корзине)');
  }

  if (action === 'content:restore') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    const item = db.content.find(c => c.id === body.id);
    if (!item) return err('Материал не найден', 404);
    item.type = item._hiddenType || 'lecture';
    delete item._hiddenType;
    item.updatedAt = Date.now();
    audit(db, user, 'content:restore', item.title);
    saveDb(db);
    return ok('Материал восстановлен');
  }

  if (action === 'content:reorder') {
    if (!can(role, 'content:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const ids = Array.isArray(body.ids) ? body.ids : [];
    ids.forEach((id, i) => {
      const item = db.content.find(c => c.id === id);
      if (item) item.order = i;
    });
    saveDb(db);
    return ok('Порядок сохранён');
  }

  /* ================= INTERVIEW QUESTIONS & CRITERIA ================= */
  if (action === 'question:save') {
    if (!can(role, 'interviews:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const text = str(body.text, 1000).trim();
    if (!text) return err('Введите текст вопроса');
    const category = str(body.category, 80).trim();
    if (body.id) {
      const q = db.interviewQuestions.find(x => x.id === body.id);
      if (!q) return err('Вопрос не найден', 404);
      q.text = text; q.category = category;
      audit(db, user, 'question:edit', text.slice(0, 60));
    } else {
      db.interviewQuestions.push({ id: uid(), text, category });
      audit(db, user, 'question:create', text.slice(0, 60));
    }
    ex.spec.maxScore = ex.questions.length;
    if (!(Number(ex.spec.questionCount) > 0)) ex.spec.questionCount = ex.questions.length;
    saveDb(db);
    return ok('Вопрос сохранён');
  }

  if (action === 'question:delete') {
    if (!can(role, 'interviews:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const idx = db.interviewQuestions.findIndex(x => x.id === body.id);
    if (idx < 0) return err('Вопрос не найден', 404);
    const [q] = db.interviewQuestions.splice(idx, 1);
    audit(db, user, 'question:delete', q.text.slice(0, 60));
    saveDb(db);
    return ok('Вопрос удалён');
  }

  if (action === 'question:reorder') {
    if (!can(role, 'interviews:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const ids = Array.isArray(body.ids) ? body.ids : [];
    const map = new Map(db.interviewQuestions.map(q => [q.id, q]));
    db.interviewQuestions = ids.map(id => map.get(id)).filter(Boolean);
    saveDb(db);
    return ok('Порядок сохранён');
  }

  if (action === 'criteria:save') {
    if (!can(role, 'interviews:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const list = Array.isArray(body.criteria) ? body.criteria : [];
    const next = list.map((c, i) => ({
      id: c.id || 'c' + (i + 1),
      title: str(c.title, 80).trim() || `Критерий ${i + 1}`,
      max: Math.max(1, Math.min(10, Number(c.max) || 5)),
    }));
    if (!next.length) return err('Нужен хотя бы один критерий');
    db.criteria = next;
    audit(db, user, 'criteria:save', `${next.length} критериев`);
    saveDb(db);
    return ok('Критерии сохранены');
  }

  /* ================= EXAMS ================= */
  if (action === 'exam:save') {
    if (!can(role, 'exams:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const title = str(body.title, 200).trim();
    if (!title) return err('Укажите название экзамена');
    const minScore = Math.max(0, Number(body.minScore) || 0);
    const timeLimitMin = Math.max(0, Math.min(240, Math.round(Number(body.timeLimitMin) || 0)));
    const questionCount = Math.max(0, Math.min(500, Math.round(Number(body.questionCount) || 0)));
    const attemptLimit = Math.max(1, Math.min(20, Math.round(Number(body.attemptLimit) || 3)));
    const retryRaw = body.retryDelayMin;
    const retryDelayMin = Number.isFinite(Number(retryRaw)) ? Math.max(0, Math.min(1440, Math.round(Number(retryRaw)))) : 60;
    const passPercent = Math.max(0, Math.min(100, Math.round(Number(body.passPercent) || 0)));
    const questionTimeSec = Math.max(0, Math.min(600, Math.round(Number(body.questionTimeSec) || 0)));
    const topics = Array.isArray(body.topics) ? body.topics.map(t => str(t, 80).trim()).filter(Boolean).slice(0, 40) : undefined;
    if (body.id) {
      const ex = db.exams.find(e => e.spec.id === body.id);
      if (!ex) return err('Экзамен не найден', 404);
      ex.spec.title = title;
      ex.spec.minScore = minScore;
      ex.spec.timeLimitMin = timeLimitMin;
      ex.spec.questionCount = questionCount;
      ex.spec.attemptLimit = attemptLimit;
      ex.spec.retryDelayMin = retryDelayMin;
      ex.spec.passPercent = passPercent;
      ex.spec.questionTimeSec = questionTimeSec;
      if (topics) ex.spec.topics = topics;
      ex.spec.maxScore = ex.questions.length;
      // синхронизируем карточку экзамена в материалах (название / доступ / публикация)
      const card = db.content.find(c => c.id === ex.spec.id || (c.type === 'exam' && c.url === ex.spec.id));
      if (card) {
        card.title = title;
        if (ACCESS_VALUES.includes(body.access)) card.access = body.access;
        if ('published' in body) card.published = body.published !== false;
        if ('description' in body) card.description = str(body.description, 500).trim();
        card.updatedAt = Date.now();
      }
      audit(db, user, 'exam:edit', title);
    } else {
      const id = 'exam-' + uid().slice(0, 8);
      db.exams.push({ spec: { id, title, maxScore: 0, minScore, timeLimitMin, questionCount, attemptLimit, retryDelayMin, passPercent, questionTimeSec, topics: topics || [] }, questions: [] });
      // создаём карточку в материалах, чтобы экзамен появился в разделе «Экзамены»
      const access = ACCESS_VALUES.includes(body.access) ? body.access : 'cadet';
      db.content.push({
        id,
        type: 'exam',
        title,
        description: str(body.description, 500).trim() || 'Проверка знаний по курсу',
        body: '',
        url: id,
        access,
        cover: '',
        published: body.published !== false,
        attachments: [],
        order: db.content.length,
        createdBy: user.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      audit(db, user, 'exam:create', title);
    }
    saveDb(db);
    return ok('Экзамен сохранён');
  }

  if (action === 'exam:delete') {
    if (!can(role, 'exams:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const idx = db.exams.findIndex(e => e.spec.id === body.id);
    if (idx < 0) return err('Экзамен не найден', 404);
    const [ex] = db.exams.splice(idx, 1);
    db.content = (db.content || []).filter(c => !(c.id === ex.spec.id || (c.type === 'exam' && c.url === ex.spec.id)));
    audit(db, user, 'exam:delete', ex.spec.title);
    saveDb(db);
    return ok('Экзамен удалён');
  }

  if (action === 'exam:question:save') {
    if (!can(role, 'exams:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const ex = db.exams.find(e => e.spec.id === body.examId);
    if (!ex) return err('Экзамен не найден', 404);
    const text = str(body.text, 2000).trim();
    const options = Array.isArray(body.options) ? body.options.map(o => str(o, 500).trim()).filter(Boolean) : [];
    const multi = Boolean(body.multi);
    let answers = Array.isArray(body.answers) ? body.answers.map(Number).filter(n => Number.isInteger(n)) : [];
    let answer = Number(body.answer);
    if (!multi && Number.isInteger(answer) && !answers.length) answers = [answer];
    answers = [...new Set(answers)].filter(n => n >= 0 && n < options.length).sort((a, b) => a - b);
    if (!text) return err('Введите вопрос');
    if (options.length < 2) return err('Нужно минимум 2 варианта ответа');
    if (!answers.length) return err('Укажите хотя бы один правильный вариант');
    if (!multi && answers.length !== 1) return err('Для обычного вопроса выберите ровно один правильный вариант');
    if (multi && answers.length < 1) return err('Выберите правильные варианты');
    answer = answers[0];
    const explanation = str(body.explanation, 2000).trim();
    const image = str(body.image, 500).trim();
    const topic = str(body.topic, 80).trim();
    if (body.id) {
      const q = ex.questions.find(x => x.id === body.id);
      if (!q) return err('Вопрос не найден', 404);
      Object.assign(q, { text, options, answer, answers, multi, explanation, image, topic });
      audit(db, user, 'exam:question:edit', `${ex.spec.title}: ${text.slice(0, 40)}`);
    } else {
      const qid = 'q' + uid().slice(0, 8);
      ex.questions.push({ id: qid, text, options, answer, answers, multi, explanation, image, topic });
      audit(db, user, 'exam:question:create', `${ex.spec.title}: ${text.slice(0, 40)}`);
    }
    saveDb(db);
    return ok('Вопрос сохранён');
  }

  if (action === 'exam:question:delete') {
    if (!can(role, 'exams:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const ex = db.exams.find(e => e.spec.id === body.examId);
    if (!ex) return err('Экзамен не найден', 404);
    const idx = ex.questions.findIndex(q => q.id === body.id);
    if (idx < 0) return err('Вопрос не найден', 404);
    ex.questions.splice(idx, 1);
    ex.spec.maxScore = ex.questions.length;
    audit(db, user, 'exam:question:delete', ex.spec.title);
    saveDb(db);
    return ok('Вопрос удалён');
  }

  if (action === 'exam:import') {
    if (!can(role, 'exams:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const ex = db.exams.find(e => e.spec.id === body.examId);
    if (!ex) return err('Экзамен не найден', 404);
    let parsed;
    try { parsed = JSON.parse(str(body.json, 500000)); } catch { return err('Некорректный JSON'); }
    const questions = Array.isArray(parsed) ? parsed : parsed.questions;
    if (!Array.isArray(questions)) return err('Ожидается массив вопросов');
    const clean = [];
    for (const q of questions) {
      const text = str(q.text, 2000).trim();
      const options = Array.isArray(q.options) ? q.options.map(o => str(o, 500).trim()).filter(Boolean) : [];
      const rawAnswers = Array.isArray(q.answers) && q.answers.length ? q.answers : [Number(q.answer)];
      const answers = [...new Set(rawAnswers.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < options.length))].sort((a, b) => a - b);
      if (!text || options.length < 2 || !answers.length) continue;
      const multi = Boolean(q.multi) || answers.length > 1;
      clean.push({
        id: q.id || 'q' + uid().slice(0, 8), text, options, answer: answers[0], answers, multi,
        explanation: str(q.explanation, 2000), image: str(q.image, 500).trim(), topic: str(q.topic, 80).trim(),
      });
    }
    if (!clean.length) return err('В файле нет корректных вопросов');
    ex.questions = clean;
    ex.spec.maxScore = clean.length;
    if (!(Number(ex.spec.questionCount) > 0)) ex.spec.questionCount = clean.length;
    audit(db, user, 'exam:import', `${ex.spec.title}: ${clean.length} вопросов`);
    saveDb(db);
    return ok(`Импортировано вопросов: ${clean.length}`);
  }

  /* ================= GLOSSARY ================= */
  if (action === 'glossary:save') {
    if (!can(role, 'glossary:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const q = str(body.q, 300).trim();
    const a = str(body.a, 4000).trim();
    if (!q || !a) return err('Заполните вопрос и ответ');
    if (body.id) {
      const item = db.glossary.find(g => g.id === body.id);
      if (!item) return err('Термин не найден', 404);
      item.q = q; item.a = a;
      audit(db, user, 'glossary:edit', q);
    } else {
      db.glossary.push({ id: uid(), q, a });
      audit(db, user, 'glossary:create', q);
    }
    if (body.fromUnansweredId && Array.isArray(db.atlasLog)) {
      const target = db.atlasLog.find(x => x.id === body.fromUnansweredId);
      if (target) { target.resolved = true; target.unanswered = false; }
    }
    saveDb(db);
    return ok('Термин сохранён');
  }

  if (action === 'glossary:delete') {
    if (!can(role, 'glossary:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const idx = db.glossary.findIndex(g => g.id === body.id);
    if (idx < 0) return err('Термин не найден', 404);
    const [g] = db.glossary.splice(idx, 1);
    audit(db, user, 'glossary:delete', g.q);
    saveDb(db);
    return ok('Термин удалён');
  }

  if (action === 'atlas:dismiss') {
    if (!can(role, 'glossary:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const target = (db.atlasLog || []).find(x => x.id === body.id);
    if (!target) return err('Запись не найдена', 404);
    target.resolved = true;
    target.unanswered = false;
    saveDb(db);
    return ok('Вопрос скрыт');
  }

  /* ================= BROADCAST ================= */
  if (action === 'broadcast') {
    if (!can(role, 'settings:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const title = str(body.title, 120).trim();
    const text = str(body.text, 1000).trim();
    if (!title || !text) return err('Укажите заголовок и текст уведомления');
    const scope = ['all', 'cadet', 'cadet1', 'cadet2', 'instructor', 'leadership'].includes(body.scope) ? body.scope : 'all';
    const targets = (db.users || []).filter(u => !u.archived && (
      scope === 'all' ||
      (scope === 'cadet' ? ['cadet', 'cadet1', 'cadet2'].includes(u.role) : u.role === scope)
    ));
    if (!targets.length) return err('Нет пользователей для рассылки');
    for (const u of targets) notify(db, u.id, title, text);
    audit(db, user, 'broadcast', `${title} → ${targets.length} получателей`);
    saveDb(db);
    return ok(`Уведомление отправлено: ${targets.length} получателей`);
  }

  /* ================= SETTINGS ================= */
  if (action === 'settings:save') {
    if (!can(role, 'settings:edit', db) && role !== 'admin') return err('Недостаточно прав', 403);
    const s = db.settings || { ...DEFAULT_SETTINGS };
    const keys = ['heroTitle', 'heroNote', 'heroLabel', 'heroSerial', 'brandTitle', 'brandSub', 'atlasGreeting', 'footerNote', 'announcement', 'mapImage', 'mapTitle', 'mapNote', 'offPeakNote'];
    for (const k of keys) if (k in body) s[k] = str(body[k], 2000);
    for (const k of ['registerOpen', 'hideGradients', 'tourEnabled']) if (k in body) s[k] = body[k] !== false;
    if (!String(s.mapImage || '').trim()) s.mapImage = '/maps/tagansky-law-map.png';
    if (Array.isArray(body.courses)) {
      s.courses = body.courses.map(c => str(c, 200).trim()).filter(Boolean).slice(0, 30);
      if (!s.courses.length) s.courses = DEFAULT_SETTINGS.courses;
    }
    if ('inviteCode' in body && role === 'admin') {
      s.inviteCode = str(body.inviteCode, 64).trim();
    }
    db.settings = s;
    audit(db, user, 'settings:save', 'Настройки сайта');
    saveDb(db);
    return ok('Настройки сохранены');
  }

  /* ================= SYSTEM / DEV JSON (расширенные правки) ================= */
  if (action === 'system:save') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    const allowed = ['settings', 'ranks', 'mapPoints', 'permissions', 'criteria', 'interviewQuestions', 'exams', 'content'];
    const merged = [];
    for (const key of allowed) {
      if (!(key in body) || body[key] === undefined) continue;
      db[key] = body[key];
      merged.push(key);
    }
    if (!merged.length) return err('Нет данных для сохранения');
    audit(db, user, 'system:save', merged.join(', '));
    saveDb(db);
    return ok('Сохранено: ' + merged.join(', '));
  }

  if (action === 'cache:reset') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    // сброс зависших экзаменационных сессий и «застрявших» кулдаунов
    db.attemptSessions = {};
    db.trainSessions = {};
    for (const k of Object.keys(db.examState || {})) {
      db.examState[k].nextAt = 0;
    }
    audit(db, user, 'cache:reset', 'Сброс активных сессий и кулдаунов');
    saveDb(db);
    return ok('Активные попытки и кулдауны сброшены');
  }

  /* ================= PERMISSIONS ================= */
  if (action === 'permissions:save') {
    if (role !== 'admin') return err('Недостаточно прав', 403);
    const next = body.permissions || {};
    db.permissions = { ...(db.permissions || {}) };
    for (const r of ['instructor', 'leadership']) {
      if (Array.isArray(next[r])) db.permissions[r] = next[r].map(String).slice(0, 50);
    }
    audit(db, user, 'permissions:save', 'Права доступа');
    saveDb(db);
    return ok('Права сохранены');
  }

  /* ================= BACKUP ================= */
  if (action === 'backup:import') {
    if (!can(role, 'backup:manage', db) && role !== 'admin') return err('Недостаточно прав', 403);
    let parsed;
    try { parsed = JSON.parse(str(body.json, 5000000)); } catch { return err('Некорректный JSON'); }
    if (!parsed || !Array.isArray(parsed.content) || !Array.isArray(parsed.users)) return err('Неверный формат резервной копии');
    const keepSessions = db.sessions;
    const merged = { ...db, ...parsed, sessions: keepSessions };
    saveDb(merged);
    audit(merged, user, 'backup:import', `Загружена копия от ${new Date().toLocaleString('ru-RU')}`);
    saveDb(merged);
    return ok('Резервная копия восстановлена');
  }

  return err('Неизвестное действие');
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);

  const url = new URL(request.url);
  const what = url.searchParams.get('what');

  if (what === 'audit') {
    if (!can(user.role, 'audit:view', db) && user.role !== 'admin') return err('Недостаточно прав', 403);
    return NextResponse.json({ audit: (db.audit || []).slice(-200).reverse() });
  }

  if (what === 'backup') {
    if (!can(user.role, 'backup:manage', db) && user.role !== 'admin') return err('Недостаточно прав', 403);
    const clean = { ...db };
    delete clean.sessions;
    delete clean.attemptSessions;
    delete clean.trainSessions;
    return NextResponse.json({ backup: clean });
  }

  if (what === 'analytics') {
    if (user.role !== 'admin' && user.role !== 'leadership') return err('Недостаточно прав', 403);
    const days = Math.max(0, Math.min(3650, Number(url.searchParams.get('days')) || 0));
    const since = days > 0 ? Date.now() - days * 86400000 : 0;
    const inRange = ts => !since || (Number(ts) || 0) >= since;
    const users = (db.users || []).filter(u => inRange(u.createdAt || u.lastActiveAt || 0) || !since);
    const results = (db.results || []).filter(r => inRange(r.createdAt));
    const allUsers = db.users || [];
    const allResults = db.results || [];
    const content = db.content || [];
    const byExam = {};
    for (const r of results) {
      if (!byExam[r.examTitle]) byExam[r.examTitle] = { attempts: 0, passed: 0, best: 0, scores: [] };
      byExam[r.examTitle].attempts++;
      if (r.status === 'passed') byExam[r.examTitle].passed++;
      const pct = Math.round((r.score / Math.max(1, r.maxScore)) * 100);
      byExam[r.examTitle].best = Math.max(byExam[r.examTitle].best, pct);
      byExam[r.examTitle].scores.push(pct);
    }
    const atlasUnanswered = (db.atlasLog || []).filter(a => a.unanswered && !a.resolved).slice(-30).reverse();
    const qStats = db.questionStats || {};
    const hardQuestions = [];
    for (const ex of db.exams || []) {
      for (const q of ex.questions || []) {
        const st = qStats[q.id];
        if (!st || !st.asked) continue;
        hardQuestions.push({
          examId: ex.spec.id,
          examTitle: ex.spec.title,
          questionId: q.id,
          text: q.text,
          asked: st.asked,
          wrong: st.wrong || 0,
          wrongPct: Math.round(((st.wrong || 0) / st.asked) * 100),
        });
      }
    }
    hardQuestions.sort((a, b) => b.wrongPct - a.wrongPct || b.wrong - a.wrong);
    return NextResponse.json({
      counts: {
        users: allUsers.length,
        cadets: allUsers.filter(u => ['cadet', 'cadet1', 'cadet2'].includes(u.role)).length,
        cadets1: allUsers.filter(u => u.role === 'cadet1').length,
        cadets2: allUsers.filter(u => u.role === 'cadet2').length,
        staff: allUsers.filter(u => ['instructor', 'leadership', 'admin'].includes(u.role)).length,
        archived: allUsers.filter(u => u.archived).length,
        content: content.length,
        exams: (db.exams || []).length,
        applications: (db.applications || []).length,
        reports: (db.reports || []).length,
        results: allResults.length,
        resultsRange: results.length,
      },
      days,
      byExam,
      recentResults: results.slice(-20).reverse(),
      atlasUnanswered,
      hardQuestions: hardQuestions.slice(0, 15),
    });
  }

  return err('Неизвестный запрос');
}
