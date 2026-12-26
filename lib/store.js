import fs from 'node:fs';
import { DATA_DIR, DB_PATH, SQLITE_PATH, dataFile } from './paths';
import { DEFAULT_RANKS } from './ranks';
import { ensureTicketFields } from './tickets';
import { GLOSSARY_EXTRA } from './glossaryExtra';
import { DEFAULT_MAP_POINTS, DEFAULT_MAP_IMAGE } from './mapPoints';
import crypto from 'node:crypto';

const SNAP = Symbol.for('auvd.db.snap');
const g = globalThis;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function uid() {
  return crypto.randomUUID();
}

export const DEFAULT_SETTINGS = {
  heroTitle: 'Твоя служба.\nТвоя подготовка.',
  heroNote: 'Единая академия: лекции, аттестации, заявки и учебные материалы для сотрудников МВД.',
  heroLabel: 'УЧЕБНЫЙ ПОРТАЛ ТАГАНСКОГО ОКРУГА',
  heroSerial: 'ЦАО / ТАГАНСКИЙ / 2026',
  brandTitle: 'Академия УВД',
  brandSub: 'ТАГАНСКИЙ ОКРУГ',
  atlasGreeting: 'Здравствуйте! Я Атлас — учебный помощник Академии УВД. Отвечаю по полным текстам правил проекта, внутреннему уставу УВД по ЦАО и базе законодательства RMRP.',
  footerNote: 'Учебный проект RMRP · 2026',
  courses: ['Вводный курс АУВД'],
  announcement: '',
  inviteCode: '',
  registerOpen: true,
  hideGradients: false,
  mapImage: DEFAULT_MAP_IMAGE,
  mapTitle: 'Карта Таганского округа',
  mapNote: 'Учебная карта-схема постов и объектов УВД. Нажмите на метку, чтобы посмотреть описание.',
  tourEnabled: true,
  offPeakNote: '',
  pushEnabled: true,
  vapidPublicKey: '',
  vapidPrivateKey: '',
  pollAudienceDefault: 'all',
  liveRefreshSec: 20,
};

export const DEFAULT_CRITERIA = [
  { id: 'c1', title: 'RP-термины', max: 5 },
  { id: 'c2', title: 'Законодательство', max: 5 },
  { id: 'c3', title: 'Служебные ситуации', max: 5 },
  { id: 'c4', title: 'Коммуникация', max: 5 },
  { id: 'c5', title: 'Дисциплина', max: 5 },
];

export const DEFAULT_PERMISSIONS = {
  instructor: ['news:edit', 'interviews:edit', 'reports:view', 'reports:create', 'applications:respond', 'results:add', 'content:edit'],
  leadership: ['news:edit', 'interviews:edit', 'reports:view', 'reports:create', 'reports:edit', 'applications:respond', 'results:add', 'content:edit', 'exams:edit', 'glossary:edit'],
  admin: ['*'],
};

function openSqlite() {
  if (g.__auvdSqlite && g.__auvdSqlitePath === SQLITE_PATH) return g.__auvdSqlite;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const sqliteMod = typeof process.getBuiltinModule === 'function'
    ? process.getBuiltinModule('node:sqlite')
    : null;
  if (!sqliteMod?.DatabaseSync) {
    throw new Error('node:sqlite DatabaseSync недоступен (требуется Node >= 22.5)');
  }
  const conn = new sqliteMod.DatabaseSync(SQLITE_PATH);
  conn.exec('PRAGMA journal_mode = WAL;');
  conn.exec('PRAGMA synchronous = NORMAL;');
  conn.exec('PRAGMA busy_timeout = 5000;');
  conn.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);');
  g.__auvdSqlite = conn;
  g.__auvdSqlitePath = SQLITE_PATH;
  return conn;
}

function writeAllToSqlite(conn, obj) {
  const now = Date.now();
  const upsert = conn.prepare('INSERT INTO kv(key, value, updated_at) VALUES(?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at');
  conn.exec('BEGIN IMMEDIATE');
  try {
    conn.exec('DELETE FROM kv');
    const snap = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      const raw = JSON.stringify(v);
      upsert.run(k, raw, now);
      snap[k] = raw;
    }
    conn.exec('COMMIT');
    return snap;
  } catch (e) {
    try { conn.exec('ROLLBACK'); } catch {}
    throw e;
  }
}

function attachSnap(db, snap) {
  Object.defineProperty(db, SNAP, {
    value: snap,
    writable: true,
    enumerable: false,
    configurable: true,
  });
  return db;
}

function buildSeedDb() {
  const seed = readJson(dataFile('seed.json'));
  return {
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
    attemptSessions: {},
    trainSessions: {},
    questionStats: {},
    settings: { ...DEFAULT_SETTINGS },
    criteria: DEFAULT_CRITERIA,
    permissions: DEFAULT_PERMISSIONS,
    audit: [],
    reports: [],
    notifications: [],
    bookmarks: [],
    views: [],
    reminders: [],
    glossary: [],
    ranks: DEFAULT_RANKS,
    rankEntries: [],
    events: [],
    eventRsvps: {},
    promotions: [],
    rankChecks: {},
    lectureRequests: [],
    mapPoints: DEFAULT_MAP_POINTS,
    pushSubs: [],
    pushQueue: [],
    polls: [],
    pollVotes: [],
  };
}

function migrate(db) {
  let changed = false;

  const prevSettings = db.settings || {};
  db.settings = { ...DEFAULT_SETTINGS, ...prevSettings };
  for (const k of ['registerOpen', 'hideGradients', 'mapImage', 'mapTitle', 'mapNote', 'tourEnabled', 'offPeakNote', 'pushEnabled', 'vapidPublicKey', 'vapidPrivateKey', 'liveRefreshSec']) {
    if (!(k in prevSettings)) changed = true;
  }
  if (!('inviteCode' in prevSettings)) changed = true;
  if (!Array.isArray(db.settings.courses) || !db.settings.courses.length) {
    db.settings.courses = DEFAULT_SETTINGS.courses;
    changed = true;
  }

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
  if (!Array.isArray(db.notifications)) { db.notifications = []; changed = true; }
  if (!Array.isArray(db.bookmarks)) { db.bookmarks = []; changed = true; }
  if (!Array.isArray(db.views)) { db.views = []; changed = true; }
  if (!Array.isArray(db.reminders)) { db.reminders = []; changed = true; }
  if (!Array.isArray(db.users)) { db.users = []; changed = true; }
  if (!Array.isArray(db.sessions)) { db.sessions = []; changed = true; }
  if (!Array.isArray(db.results)) { db.results = []; changed = true; }
  if (!Array.isArray(db.interviews)) { db.interviews = []; changed = true; }

  if (!db.examState || typeof db.examState !== 'object') { db.examState = {}; changed = true; }
  if (!db.attemptSessions || typeof db.attemptSessions !== 'object') { db.attemptSessions = {}; changed = true; }
  if (!db.trainSessions || typeof db.trainSessions !== 'object') { db.trainSessions = {}; changed = true; }
  if (!db.questionStats || typeof db.questionStats !== 'object') { db.questionStats = {}; changed = true; }
  if (!db.memberNotes || typeof db.memberNotes !== 'object') { db.memberNotes = {}; changed = true; }

  if (!db.ranks || typeof db.ranks !== 'object') { db.ranks = DEFAULT_RANKS; changed = true; }
  if (!Array.isArray(db.rankEntries)) { db.rankEntries = []; changed = true; }
  if (!Array.isArray(db.events)) { db.events = []; changed = true; }
  if (!db.eventRsvps || typeof db.eventRsvps !== 'object') { db.eventRsvps = {}; changed = true; }
  if (!Array.isArray(db.promotions)) { db.promotions = []; changed = true; }
  if (!db.rankChecks || typeof db.rankChecks !== 'object') { db.rankChecks = {}; changed = true; }
  if (!Array.isArray(db.mapPoints)) { db.mapPoints = DEFAULT_MAP_POINTS; changed = true; }
  if (!Array.isArray(db.pushSubs)) { db.pushSubs = []; changed = true; }
  if (!Array.isArray(db.pushQueue)) { db.pushQueue = []; changed = true; }
  if (!Array.isArray(db.polls)) { db.polls = []; changed = true; }
  if (!Array.isArray(db.pollVotes)) { db.pollVotes = []; changed = true; }
  // миграция вопросов: multi/answers/image/topic
  if (Array.isArray(db.exams)) {
    for (const e of db.exams) {
      if (!Array.isArray(e.questions)) continue;
      for (const q of e.questions) {
        if (!('multi' in q)) { q.multi = false; changed = true; }
        if (!Array.isArray(q.answers)) { q.answers = [Number(q.answer) || 0]; changed = true; }
        if (!('image' in q)) { q.image = ''; changed = true; }
        if (!('topic' in q)) { q.topic = ''; changed = true; }
      }
      if (!('questionTimeSec' in (e.spec || {}))) { e.spec.questionTimeSec = 0; changed = true; }
      if (!Array.isArray(e.spec.topics)) { e.spec.topics = []; changed = true; }
    }
  }
  if (!db.questionsPool || typeof db.questionsPool !== 'object') { db.questionsPool = { exam: {}, train: {} }; changed = true; }
  if (!db.meta || typeof db.meta !== 'object') { db.meta = {}; changed = true; }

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

  if (Array.isArray(db.applications)) {
    const ordered = [...db.applications].sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
    let maxNum = ordered.reduce((m, a) => Math.max(m, Number(a?.ticketNumber) || 0), 0);
    for (const a of ordered) {
      const nextNum = (Number.isInteger(a.ticketNumber) && a.ticketNumber > 0) ? a.ticketNumber : ++maxNum;
      if (ensureTicketFields(a, nextNum)) changed = true;
    }
  } else { db.applications = []; changed = true; }

  if (!Array.isArray(db.glossary) || (db.glossary.length === 0 && !db.meta?.glossarySeeded)) {
    db.glossary = [];
    const glossaryPath = dataFile('glossary.json');
    if (fs.existsSync(glossaryPath)) {
      try {
        const raw = readJson(glossaryPath);
        if (Array.isArray(raw)) {
          db.glossary = raw.map((g, i) => ({
            id: g.id || `g-${i + 1}`,
            q: g.q || '',
            a: String(g.a || '').replace(
              /\n\n⚠️ Важное примечание: загруженный документ устава относится к \*\*Кутузовскому округу\*\*[\s\S]*$/,
              '\n\nДействующий текст «Внутреннего устава УВД по ЦАО» (Таганский ФО, ул. Малая Ордынка, лит. «а») загружен в Базу знаний академии.'
            ),
          }));
        }
      } catch {}
    }
    db.meta = { ...(db.meta || {}), glossarySeeded: true };
    changed = true;
  } else if (db.glossary.some(g => !g.id)) {
    db.glossary = db.glossary.map((g, i) => (g.id ? g : { ...g, id: `g-${i + 1}` }));
    changed = true;
  }

  if ((db.meta?.glossaryVersion || 0) < 2) {
    const existingQ = new Set(db.glossary.map(g => String(g.q || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim()));
    let added = 0;
    for (let i = 0; i < GLOSSARY_EXTRA.length; i++) {
      const item = GLOSSARY_EXTRA[i];
      const key = String(item.q || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
      if (!existingQ.has(key)) {
        db.glossary.push({ id: `gx-${i + 1}`, q: item.q, a: item.a });
        existingQ.add(key);
        added++;
      }
    }
    db.meta = { ...(db.meta || {}), glossaryVersion: 2 };
    changed = true;
  }

  if (Array.isArray(db.content)) {
    for (const c of db.content) {
      if (!Array.isArray(c.attachments)) { c.attachments = []; changed = true; }
      if (!('published' in c)) { c.published = true; changed = true; }
      if (!('order' in c)) { c.order = 0; changed = true; }
      if (!('cover' in c)) { c.cover = ''; changed = true; }
    }
  } else { db.content = []; changed = true; }

  if (Array.isArray(db.exams)) {
    for (const e of db.exams) {
      if (!Array.isArray(e.questions)) { e.questions = []; changed = true; }
      if (!('spec' in e)) { e.spec = { id: uid(), title: 'Экзамен', minScore: 0, timeLimitMin: 0 }; changed = true; }
      if (!('timeLimitMin' in e.spec)) { e.spec.timeLimitMin = 0; changed = true; }
      if (!('startedByLesson' in e)) { e.startedByLesson = ''; changed = true; }
    }
  } else { db.exams = []; changed = true; }

  if (Array.isArray(db.users)) {
    for (const u of db.users) {
      if (!('login' in u)) {
        u.login = String(u.email || u.name || '').trim().toLowerCase();
        changed = true;
      }
      if (!('staticId' in u)) { u.staticId = ''; changed = true; }
      if (!('lastActiveAt' in u)) { u.lastActiveAt = u.createdAt || 0; changed = true; }
    }
  }

  if (!Array.isArray(db.lectureRequests)) { db.lectureRequests = []; changed = true; }
  if (Array.isArray(db.reports)) {
    for (const r of db.reports) {
      if (!('status' in r)) { r.status = 'done'; changed = true; }
    }
  }

  if (changed) saveDb(db);
  return db;
}

export function getDb() {
  const conn = openSqlite();
  const rows = conn.prepare('SELECT key, value FROM kv').all();
  if (rows.length === 0) {
    let initial;
    if (fs.existsSync(DB_PATH)) {
      initial = readJson(DB_PATH);
      const snap = writeAllToSqlite(conn, initial);
      try {
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        fs.renameSync(DB_PATH, `${DB_PATH}.migrated.${ts}`);
      } catch {}
      return migrate(attachSnap(initial, snap));
    }
    initial = buildSeedDb();
    const snap = writeAllToSqlite(conn, initial);
    return migrate(attachSnap(initial, snap));
  }
  const db = {};
  const snap = {};
  for (const row of rows) {
    try {
      db[row.key] = JSON.parse(row.value);
      snap[row.key] = row.value;
    } catch {
      db[row.key] = null;
      snap[row.key] = 'null';
    }
  }
  return migrate(attachSnap(db, snap));
}

export function saveDb(db) {
  const conn = openSqlite();
  const prevSnap = db[SNAP];
  if (!prevSnap) {
    const snap = writeAllToSqlite(conn, db);
    attachSnap(db, snap);
    return;
  }

  const now = Date.now();
  const upsert = conn.prepare('INSERT INTO kv(key, value, updated_at) VALUES(?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at');
  const del = conn.prepare('DELETE FROM kv WHERE key = ?');
  const nextSnap = { ...prevSnap };
  const keys = Object.keys(db);
  const keySet = new Set(keys);

  const toWrite = [];
  for (const k of keys) {
    const v = db[k];
    if (v === undefined) continue;
    const raw = JSON.stringify(v);
    if (raw !== prevSnap[k]) {
      toWrite.push([k, raw]);
    }
  }
  const toDelete = [];
  for (const k of Object.keys(prevSnap)) {
    if (!keySet.has(k) || db[k] === undefined) {
      toDelete.push(k);
    }
  }

  if (!toWrite.length && !toDelete.length) return;

  conn.exec('BEGIN IMMEDIATE');
  try {
    for (const [k, raw] of toWrite) {
      upsert.run(k, raw, now);
      nextSnap[k] = raw;
    }
    for (const k of toDelete) {
      del.run(k);
      delete nextSnap[k];
    }
    conn.exec('COMMIT');
    db[SNAP] = nextSnap;
  } catch (e) {
    try { conn.exec('ROLLBACK'); } catch {}
    throw e;
  }
}

export function publicSettings(db) {
  const s = { ...DEFAULT_SETTINGS, ...(db?.settings || {}) };
  const inviteRequired = Boolean(String(s.inviteCode || '').trim());
  delete s.inviteCode;
  delete s.vapidPrivateKey;
  delete s.vapidPublicKey;
  return { ...s, inviteRequired };
}

// Быстрая метка изменения базы для живого автообновления (SSE).
export function getDbStamp() {
  try {
    const conn = openSqlite();
    const row = conn.prepare('SELECT MAX(updated_at) AS m, COUNT(*) AS c FROM kv').get();
    return `${row?.m || 0}:${row?.c || 0}`;
  } catch {
    return '';
  }
}

export function getGlossary() {
  const db = getDb();
  return Array.isArray(db.glossary) ? db.glossary : [];
}
