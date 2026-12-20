import fs from 'node:fs';
import crypto from 'node:crypto';
import { DATA_DIR, DB_PATH, dataFile } from './paths';
import { DEFAULT_RANKS } from './ranks';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function uid() {
  return crypto.randomUUID();
}

/* ---------- defaults for new sections ---------- */

export const DEFAULT_SETTINGS = {
  heroTitle: 'Твоя служба.\nТвоя подготовка.',
  heroNote: 'Единая академия: лекции, аттестации, заявки и учебные материалы для сотрудников МВД.',
  heroLabel: 'УЧЕБНЫЙ ПОРТАЛ ТАГАНСКОГО ОКРУГА',
  heroSerial: 'ЦАО / ТАГАНСКИЙ / 2026',
  brandTitle: 'Академия УВД',
  brandSub: 'ТАГАНСКИЙ ОКРУГ',
  atlasGreeting: 'Здравствуйте! Я Атлас — учебный помощник Академии УВД. Отвечаю по полным текстам правил проекта и внутреннему уставу УВД по ЦАО.',
  footerNote: 'Учебный проект RMRP · 2026',
  courses: ['Вводный курс АУВД'],
  announcement: '',
};

export const DEFAULT_CRITERIA = [
  { id: 'c1', title: 'RP-термины', max: 5 },
  { id: 'c2', title: 'Законодательство', max: 5 },
  { id: 'c3', title: 'Служебные ситуации', max: 5 },
  { id: 'c4', title: 'Коммуникация', max: 5 },
  { id: 'c5', title: 'Дисциплина', max: 5 },
];

export const DEFAULT_PERMISSIONS = {
  // role -> list of actions
  instructor: ['news:edit', 'interviews:edit', 'reports:view', 'reports:create', 'applications:respond', 'results:add', 'content:edit'],
  leadership: ['news:edit', 'interviews:edit', 'reports:view', 'reports:create', 'reports:edit', 'applications:respond', 'results:add', 'content:edit', 'exams:edit', 'glossary:edit'],
  admin: ['*'],
};

/* ---------- migration ---------- */

function migrate(db) {
  let changed = false;

  db.settings = { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
  if (!Array.isArray(db.settings.courses) || !db.settings.courses.length) db.settings.courses = DEFAULT_SETTINGS.courses;

  if (!Array.isArray(db.criteria) || !db.criteria.length) {
    db.criteria = DEFAULT_CRITERIA;
    changed = true;
  }

  if (!db.permissions) {
    db.permissions = DEFAULT_PERMISSIONS;
    changed = true;
  }

  if (!Array.isArray(db.audit)) { db.audit = []; changed = true; }
  if (!Array.isArray(db.reports)) { db.reports = []; changed = true; }
  if (!Array.isArray(db.notifications)) db.notifications = [];
  if (!Array.isArray(db.bookmarks)) db.bookmarks = [];
  if (!Array.isArray(db.views)) db.views = [];
  if (!Array.isArray(db.reminders)) db.reminders = [];

  // Повышения: звания, требования, журнал баллов, календарь событий
  if (!db.ranks || typeof db.ranks !== 'object') { db.ranks = DEFAULT_RANKS; changed = true; }
  if (!Array.isArray(db.rankEntries)) { db.rankEntries = []; changed = true; }
  if (!Array.isArray(db.events)) { db.events = []; changed = true; }
  if (!db.eventRsvps || typeof db.eventRsvps !== 'object') { db.eventRsvps = {}; changed = true; }
  if (!Array.isArray(db.promotions)) { db.promotions = []; changed = true; }
  // личные пометки к требованиям повышения: { userId: { rankId: { reqKey: bool } } }
  if (!db.rankChecks || typeof db.rankChecks !== 'object') { db.rankChecks = {}; changed = true; }

  // interviewQuestions: maybe strings -> objects
  if (Array.isArray(db.interviewQuestions)) {
    const needs = db.interviewQuestions.some(q => typeof q === 'string');
    if (needs) {
      db.interviewQuestions = db.interviewQuestions.map(q => (
        typeof q === 'string' ? { id: uid(), text: q, category: '' } : q
      ));
      changed = true;
    }
  } else {
    db.interviewQuestions = [];
    changed = true;
  }

  // applications: add fields for schedule/answer
  if (Array.isArray(db.applications)) {
    for (const a of db.applications) {
      if (!('medium' in a)) { a.medium = ''; changed = true; }
      if (!('answer' in a)) { a.answer = ''; changed = true; }
      if (!('scheduledAt' in a)) { a.scheduledAt = 0; changed = true; }
      if (!('answeredBy' in a)) { a.answeredBy = ''; changed = true; }
      if (!('answeredAt' in a)) { a.answeredAt = 0; changed = true; }
    }
  } else { db.applications = []; changed = true; }

  // glossary: migrate into db
  if (!Array.isArray(db.glossary)) {
    db.glossary = [];
    const glossaryPath = dataFile('glossary.json');
    if (fs.existsSync(glossaryPath)) {
      try { db.glossary = readJson(glossaryPath); } catch {}
    }
    changed = true;
  }

  // content: attachments + order + draft
  if (Array.isArray(db.content)) {
    for (const c of db.content) {
      if (!Array.isArray(c.attachments)) { c.attachments = []; changed = true; }
      if (!('published' in c)) { c.published = true; changed = true; }
      if (!('order' in c)) { c.order = 0; changed = true; }
      if (!('cover' in c)) { c.cover = ''; changed = true; }
    }
  }

  // exams: ensure arrays
  if (Array.isArray(db.exams)) {
    for (const e of db.exams) {
      if (!Array.isArray(e.questions)) e.questions = [];
      if (!('spec' in e)) e.spec = { id: uid(), title: 'Экзамен', minScore: 0 };
      if (!('startedByLesson' in e)) e.startedByLesson = '';
    }
  }

  // users: add login for email-based accounts (не теряем старых пользователей)
  if (Array.isArray(db.users)) {
    for (const u of db.users) {
      if (!('login' in u)) {
        u.login = String(u.email || u.name || '').trim().toLowerCase();
        changed = true;
      }
      if (!('staticId' in u)) { u.staticId = ''; changed = true; }
    }
  }

  // reports: add request flag + lecture requests
  if (Array.isArray(db.lectureRequests)) {
    // ok
  } else { db.lectureRequests = []; changed = true; }
  if (Array.isArray(db.reports)) {
    for (const r of db.reports) {
      if (!('status' in r)) { r.status = 'done'; changed = true; }
    }
  }

  if (changed) saveDb(db);
  return db;
}

function init() {
  const seed = readJson(dataFile('seed.json'));
  const db = {
    meta: seed.meta,
    content: seed.content,
    exams: seed.exams,
    interviewQuestions: seed.interviewQuestions,
    users: [],
    sessions: [],
    applications: [],
    results: [],
    interviews: [],
    examState: {},
    settings: { ...DEFAULT_SETTINGS },
    criteria: DEFAULT_CRITERIA,
    permissions: DEFAULT_PERMISSIONS,
    audit: [],
    reports: [],
    notifications: [],
    bookmarks: [],
    views: [],
    glossary: [],
    ranks: DEFAULT_RANKS,
    rankEntries: [],
    events: [],
    eventRsvps: {},
    promotions: [],
    rankChecks: {},
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 1), 'utf8');
  return migrate(db);
}

export function getDb() {
  if (!fs.existsSync(DB_PATH)) return init();
  return migrate(readJson(DB_PATH));
}

export function saveDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 1), 'utf8');
}

export function getGlossary() {
  const db = getDb();
  return Array.isArray(db.glossary) ? db.glossary : [];
}
