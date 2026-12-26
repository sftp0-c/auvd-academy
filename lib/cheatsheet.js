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
    title: e.title, penalty: e.penalty, quick: e.quick, url: e.url || null,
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
  const tokens = (query.match(/[\p{L}\p{N}.:-]+/gu) || []).filter(t => /[\p{L}\p{N}]/u.test(t) && !QUERY_STOP.has(t));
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

export const CHEAT_DOC_ALIASES = {
  'ук': 'УК', 'укрф': 'УК', 'уголовный': 'УК', 'уголовный кодекс': 'УК',
  'коап': 'КоАП', 'административный': 'КоАП', 'административный кодекс': 'КоАП',
  'пк': 'ПК', 'процессуальный': 'ПК', 'процессуальный кодекс': 'ПК', 'процессуалка': 'ПК',
  'упк': 'УПК', 'уголовно процессуальный': 'УПК',
  'тк': 'ТК', 'трудовой': 'ТК', 'трудовой кодекс': 'ТК',
  'бк': 'БК', 'бюджетный': 'БК',
  'ик': 'ИК', 'избирательный': 'ИК',
  'пдд': 'ПДД', '90-фз': 'ПДД',
  'зоп': 'ФЗ Полиция', 'полиция': 'ФЗ Полиция', 'закон о полиции': 'ФЗ Полиция', 'фз о полиции': 'ФЗ Полиция', '74-фз': 'ФЗ Полиция',
  'фзо': 'ФЗ Оружие', 'закон об оружии': 'ФЗ Оружие', 'фз об оружии': 'ФЗ Оружие', '34-фз': 'ФЗ Оружие',
  'адвокатура': 'ФЗ Адвокатура', '50-фз': 'ФЗ Адвокатура',
  'зот': 'ФЗ Территории', 'закрытые территории': 'ФЗ Территории', '86-фз': 'ФЗ Территории',
  'госслужба': 'ФЗ Госслужба', '54-фз': 'ФЗ Госслужба',
  'прокуратура': 'ФЗ Прокуратура', '14-фз': 'ФЗ Прокуратура',
  'ск': 'ФЗ СК', 'следственный комитет': 'ФЗ СК', '88-фз': 'ФЗ СК',
  'фсб': 'ФЗ ФСБ', '78-фз': 'ФЗ ФСБ',
  'росгвардия': 'ФЗ Росгвардия', '18-фз': 'ФЗ Росгвардия',
  'фсо': 'ФЗ ФСО', '22-фз': 'ФЗ ФСО',
  'уис': 'ФЗ Исполнение наказаний', 'фсин': 'ФЗ Исполнение наказаний', '66-фз': 'ФЗ Исполнение наказаний',
  'гостайна': 'ФЗ Гостайна', '10-фз': 'ФЗ Гостайна',
  'сми': 'ФЗ СМИ',
  'правительство': 'ФКЗ Правительство', '2-фкз': 'ФКЗ Правительство',
  'судебная система': 'ФКЗ Судебная система', '64-фкз': 'ФКЗ Судебная система',
  'особые режимы': 'ФКЗ Особые режимы', 'чп': 'ФКЗ Особые режимы', 'вп': 'ФКЗ Особые режимы', '28-фкз': 'ФКЗ Особые режимы',
};

export function resolveCheatDoc(text) {
  const qn = ' ' + normText(text).replace(/[«»"'`?!.,;:()]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const keys = Object.keys(CHEAT_DOC_ALIASES).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (qn.includes(' ' + k + ' ')) return CHEAT_DOC_ALIASES[k];
  }
  return null;
}

export function findCheatArticle(docKey, number) {
  const db = getCheatDb();
  const num = String(number || '').trim().toLowerCase();
  if (!num) return null;
  const dk = docKey ? String(docKey).toLowerCase() : null;
  let exact = null;
  const candidates = [];
  for (const e of db.entries) {
    if (e.kind === 'document') continue;
    if (dk && String(e.doc || '').toLowerCase() !== dk) continue;
    const en = String(e.number || '').toLowerCase();
    if (en === num) { exact = e; break; }
    if (en.startsWith(num + '.')) candidates.push(e);
  }
  if (exact) return exact;
  if (candidates.length === 1) return candidates[0];
  return null;
}
