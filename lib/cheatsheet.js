import fs from 'node:fs';
import { dataFile } from './paths';

let _db = null;
let _key = '';

export function getCheatDb() {
  const p = dataFile('cheatsheet.json');
  const stat = fs.statSync(p);
  const key = p + ':' + stat.mtimeMs;
  if (!_db || key !== _key) {
    _db = JSON.parse(fs.readFileSync(p, 'utf8'));
    _key = key;
  }
  return _db;
}

const SERVICE_PENALTIES = new Set([
  '', 'См. полный текст', 'Полный документ', 'См. части статьи', 'Расхождение источников',
]);

export function hasPenalty(penalty) {
  return Boolean(penalty) && !SERVICE_PENALTIES.has(penalty);
}

export function summary(e) {
  return {
    id: e.id, kind: e.kind, doc: e.doc, number: e.number,
    title: e.title, penalty: e.penalty, quick: e.quick,
  };
}

export function entryOrder(e) {
  const idx = Number(String(e.id).split(':')[0]) || 0;
  const num = String(e.number || '');
  return [idx, num.length, num];
}

function compareEntries(a, b) {
  // document -> *, then numeric order: 1, 2, ..., 10, 10-1, 10-1.1
  if (a.kind === 'document') return -1;
  if (b.kind === 'document') return 1;
  const parse = s => String(s).split(/[.\-]/).map(x => {
    const n = parseInt(x, 10);
    return Number.isNaN(n) ? x : n;
  });
  const pa = parse(a.number), pb = parse(b.number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i], y = pb[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (typeof x === 'number' && typeof y === 'number') {
      if (x !== y) return x - y;
    } else {
      const sx = String(x), sy = String(y);
      if (sx !== sy) return sx.localeCompare(sy, 'ru');
    }
  }
  return String(a.id).localeCompare(String(b.id));
}

const normText = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

const QUERY_STOP = new Set(['статья', 'статьи', 'статье', 'статью', 'статей', 'ст', 'ст.', 'кодекс', 'кодекса', 'рф', 'республики', 'федерации']);

export function searchCheat(q, limit = 120) {
  const db = getCheatDb();
  const query = normText(q);
  if (query.length < 2) return [];
  const tokens = (query.match(/[\p{L}\p{N}.:-]+/gu) || []).filter(t => !QUERY_STOP.has(t));
  if (!tokens.length) return [];

  const hits = [];
  for (const e of db.entries) {
    if (e.kind === 'document') continue;
    const num = String(e.number || '').toLowerCase();
    const docKey = String(e.doc || '').toLowerCase();
    const title = normText(e.title);
    const body = normText(e.body);
    const penalty = normText(e.penalty);
    const hay = `${docKey} ${num} ${title} ${body} ${penalty}`;

    let score = 0;
    let ok = true;
    for (const t of tokens) {
      if (num === t || e.id.toLowerCase() === t) { score += 120; continue; }
      if (num.startsWith(t) || (num.includes(t) && /^[\d.\-]+$/.test(t))) { score += 50; continue; }
      if (title.includes(t)) { score += 35; continue; }
      if (docKey === t || docKey.startsWith(t)) { score += 25; continue; }
      if (body.includes(t) || penalty.includes(t)) { score += 8; continue; }
      ok = false;
      break;
    }
    if (!ok) continue;

    // сниппет из текста вокруг первого вхождения
    let snippet = '';
    const bodyRaw = String(e.body || '').replace(/\s+/g, ' ').trim();
    const bodyNorm = normText(bodyRaw);
    const lowerRaw = bodyRaw.toLowerCase().replace(/ё/g, 'е');
    let pos = -1;
    for (const t of tokens) {
      const p = bodyNorm.indexOf(t);
      if (p >= 0 && (pos < 0 || p < pos)) pos = p;
    }
    if (pos >= 0) {
      const from = Math.max(0, pos - 60);
      snippet = (from > 0 ? '…' : '') + bodyRaw.slice(from, from + 200) + (pos + 200 < bodyRaw.length ? '…' : '');
    }
    hits.push({ ...summary(e), snippet, score });
  }
  hits.sort((a, b) => b.score - a.score || compareEntries(a, b));
  return hits.slice(0, limit);
}

export function cheatDocs() {
  return getCheatDb().docs;
}

export function cheatMeta() {
  const db = getCheatDb();
  return db.meta;
}

export function cheatQuick() {
  const db = getCheatDb();
  const groups = {};
  for (const e of db.entries) {
    if (!e.quick) continue;
    (groups[e.quick] ||= []).push(e);
  }
  for (const k of Object.keys(groups)) groups[k].sort(compareEntries);
  return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map(summary)]));
}

export function cheatDocEntries(docKey) {
  const db = getCheatDb();
  const entries = db.entries.filter(e => e.doc === docKey).sort(compareEntries);
  return entries.map(summary);
}

export function cheatEntry(id) {
  const db = getCheatDb();
  return db.entries.find(e => e.id === id) || null;
}
