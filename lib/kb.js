import fs from 'node:fs';
import { dataFile } from './paths';

let _kb = null;
let _kbKey = '';

export function getKb() {
  const kbPath = dataFile('knowledge.json');
  const stat = fs.statSync(kbPath);
  const key = kbPath + ':' + stat.mtimeMs;
  if (!_kb || key !== _kbKey) {
    _kb = JSON.parse(fs.readFileSync(kbPath, 'utf8'));
    _kbKey = key;
  }
  return _kb;
}

const STOP = new Set([
  'и', 'в', 'во', 'не', 'на', 'что', 'по', 'с', 'со', 'как', 'а', 'то', 'за', 'из', 'у', 'от', 'о',
  'об', 'же', 'ли', 'бы', 'для', 'до', 'при', 'или', 'это', 'этот', 'эта', 'эти', 'к', 'ко', 'над',
  'под', 'но', 'да', 'если', 'также', 'может', 'можно', 'должен', 'быть', 'есть', 'его', 'ее', 'их',
  'они', 'он', 'она', 'оно', 'мы', 'вы', 'я', 'ты', 'все', 'всей', 'всех', 'который', 'которая',
  'которые', 'которое', 'про', 'без', 'через', 'после', 'перед', 'между', 'только', 'уже', 'еще',
  'ещё', 'либо', 'ни', 'ну', 'вот', 'там', 'тут', 'где', 'когда', 'кого', 'чем', 'чего', 'кому',
  'кем', 'тому', 'том', 'тем', 'этом', 'этого', 'этим', 'свой', 'своя', 'свои', 'своих', 'свое',
  'своё', 'какой', 'какие', 'какая', 'какое', 'сколько', 'почему', 'зачем', 'такой', 'такая',
  'такие', 'такое', 'есть', 'нет', 'вас', 'вам', 'вами', 'них', 'ними', 'себя', 'собой', 'об',
  'вопрос', 'вопросы', 'вопросов', 'ответ', 'ответы', 'скажите', 'подскажите', 'нужно', 'надо',
  'был', 'была', 'были', 'быть', 'будет', 'будьте', 'этом', 'этому', 'этой', 'этих', 'этими',
  'данный', 'данная', 'данное', 'данные', 'обозначает', 'означает', 'значит', 'означают',
]);

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, ' ')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .trim();
}

export function stem(w) {
  if (!w || w.length <= 4) return w;
  return w.replace(/(иями|ями|ами|ыми|ими|ого|его|ому|ему|ых|их|ой|ей|ов|ев|ам|ям|ах|ях|ом|ем|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|а|я|ы|и|о|е|у|ю|ь|й)$/, '') || w;
}

export function tokenize(s) {
  return norm(s)
    .split(' ')
    .filter(w => w.length >= 2 && !STOP.has(w))
    .map(stem);
}

const DOC_ALIASES = {
  'pravila-proekta': ['правила проекта', 'пп', 'общие правила'],
  poip: ['поип', 'ограблений и поставок', 'поставки', 'ограбление поставок'],
  pvzk: ['пвзк', 'взк', 'война за краз', 'войны за краз', 'краз'],
  pn: ['пн', 'налеты', 'налёт', 'налёты'],
  pNioft: ['пниофт', 'тюрьма', 'тюрьмы', 'фт', 'федеральная тюрьма'],
  pks: ['пкс', 'криминальные события', 'криминальных событий'],
  ppi: ['ппи', 'похищения', 'похищение'],
  ps: ['пс', 'семьи', 'семей'],
  psoyuz: ['псоюз', 'союзы', 'союзов'],
  pm: ['пм', 'мероприятия', 'мероприятий'],
  poi: ['пои', 'ограбления игроков', 'ограблений игроков'],
  pol: ['пол', 'лидеры', 'лидеров'],
  poa: ['поа', 'администраторы', 'администраторов'],
  ppch: ['ппч', 'проверки на читы', 'читы'],
  ppaiv: ['ппаив', 'выборы', 'выборов', 'предвыборной'],
  pmb: ['пмб', 'маркетплейс', 'blueberries', 'блюберриз'],
  ustav: ['устав', 'внутренний устав', 'устав увд', 'устав цао', 'таганский устав'],
  'uvd-info': ['информация об организации', 'увд', 'организация'],
  blacklist: ['чёрный список', 'черный список', 'чс', 'черный список структуры'],
  complaint: ['жалоба', 'жалобы', 'жалоба на сотрудника'],
  kanceljariya: ['канцелярия'],
};

function docHaystack(doc) {
  const aliases = DOC_ALIASES[doc.slug] || [];
  return tokenize([doc.title, doc.short, doc.slug, ...aliases].join(' '));
}

let _index = null;

function buildIndex() {
  const kb = getKb();
  const entries = [];
  for (const doc of kb.documents) {
    for (const chapter of doc.chapters) {
      for (const clause of chapter.clauses) {
        const textTokens = tokenize(clause.text);
        const ctxTokens = tokenize(`${doc.title} ${doc.short} ${chapter.title}`);
        entries.push({
          doc, chapter, clause,
          tf: countMap(textTokens.concat(ctxTokens, ctxTokens)),
          len: textTokens.length + ctxTokens.length,
        });
      }
    }
  }
  const df = new Map();
  let totalLen = 0;
  for (const e of entries) {
    totalLen += e.len;
    for (const t of e.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  _index = { entries, df, avgdl: totalLen / Math.max(1, entries.length), N: entries.length };
  return _index;
}

function countMap(tokens) {
  const m = new Map();
  for (const t of tokens) m.set(t, (m.get(t) || 0) + 1);
  return m;
}

function getIndex() {
  if (!_index) buildIndex();
  return _index;
}

export function invalidateIndex() {
  _index = null;
}

export function searchKb(query, limit = 8) {
  const qTokens = tokenize(query);
  if (!qTokens.length) return [];
  const { entries, df, avgdl, N } = getIndex();
  const k1 = 1.2, b = 0.75;
  const scored = [];
  const qNorm = norm(query);

  for (const e of entries) {
    let score = 0;
    for (const t of qTokens) {
      const f = e.tf.get(t) || 0;
      if (!f) continue;
      const d = df.get(t) || 0;
      const idf = Math.log(1 + (N - d + 0.5) / (d + 0.5));
      score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * e.len / avgdl));
    }
    if (score <= 0) continue;
    // phrase bonus
    if (qNorm.length >= 5 && norm(e.clause.text + ' ' + e.doc.title).includes(qNorm)) score *= 1.6;
    scored.push({ ...e, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(e => ({
    docId: e.doc.id, slug: e.doc.slug, docTitle: e.doc.title, category: e.doc.category,
    chapterNumber: e.chapter.number, chapterTitle: e.chapter.title,
    clauseNumber: e.clause.number, text: e.clause.text,
    sourceUrl: e.doc.sourceUrl, score: e.score,
  }));
}

export function matchesDocMention(doc, tokensSet) {
  const hay = new Set(docHaystack(doc));
  for (const t of tokensSet) {
    const st = stem(t);
    if (hay.has(st) || hay.has(t)) return true;
  }
  return false;
}

/** Which document does the query name? Returns the best match or null. */
export function findMentionedDoc(query) {
  const tokens = tokenize(query);
  if (!tokens.length) return null;
  const kb = getKb();
  let best = null, bestScore = 0;
  for (const doc of kb.documents) {
    const aliases = DOC_ALIASES[doc.slug] || [];
    const phrases = aliases.filter(a => a.includes(' '));
    let score = 0;
    const qn = ' ' + norm(query) + ' ';
    for (const ph of phrases) {
      if (qn.includes(' ' + norm(ph) + ' ')) score += 6;
    }
    const hay = new Set(docHaystack(doc));
    for (const t of tokens) {
      const st = stem(t);
      if (hay.has(st) || hay.has(t)) score += 1;
    }
    // title word match is stronger than alias word match
    const titleTokens = new Set(tokenize(doc.title + ' ' + doc.short));
    for (const t of tokens) {
      if (titleTokens.has(stem(t)) || titleTokens.has(t)) score += 1;
    }
    if (score > bestScore) { bestScore = score; best = doc; }
  }
  return bestScore >= 2 ? best : null;
}

const CLAUSE_MARKER_RE = /(?:^|\s)(?:ст\.?\s*|статья\s+|статьи\s+|п\.?\s*|пункт\s+|пункта\s+|пп\.?\s*)(\d{1,2}(?:\.\d{1,2}){1,2})(?![\d.])/i;
const CLAUSE_BARE_RE = /^\s*(\d{1,2}(?:\.\d{1,2}){1,2})\s*$/;

export function findByClauseNumber(query) {
  const q = String(query || '').trim();
  let number = null;
  const marker = q.match(CLAUSE_MARKER_RE);
  if (marker) number = marker[1];
  else {
    const bare = q.match(CLAUSE_BARE_RE);
    if (bare) number = bare[1];
  }
  if (!number) {
    // short query like "1.3 правила проекта" — number at start
    const m = q.match(/^\s*(\d{1,2}(?:\.\d{1,2}){1,2})\s+(.+)$/);
    if (m && m[2].split(/\s+/).length <= 4) number = m[1];
  }
  if (!number) return null;

  const kb = getKb();
  const mentionedDoc = findMentionedDoc(q);
  const docs = mentionedDoc ? [mentionedDoc] : kb.documents;

  const hits = [];
  for (const doc of docs) {
    for (const chapter of doc.chapters) {
      for (const clause of chapter.clauses) {
        if (clause.number === number) {
          hits.push({
            slug: doc.slug, docTitle: doc.title, docShort: doc.short, category: doc.category,
            chapterNumber: chapter.number, chapterTitle: chapter.title,
            clauseNumber: clause.number, text: clause.text, sourceUrl: doc.sourceUrl,
          });
        }
      }
    }
  }
  if (!hits.length) return null;
  return { number, hits, docMatched: !!mentionedDoc };
}

export function findChapterByNumber(query) {
  const m = String(query || '').match(/(?:глава|гл\.?)\s*(\d{1,2})/i);
  if (!m) return null;
  const kb = getKb();
  const mentionedDoc = findMentionedDoc(query);
  const docs = mentionedDoc ? [mentionedDoc] : kb.documents;
  const hits = [];
  for (const doc of docs) {
    for (const ch of doc.chapters) {
      if (String(ch.number) === m[1]) hits.push({ slug: doc.slug, docTitle: doc.title, chapter: ch });
    }
  }
  return hits.length ? { number: m[1], hits } : null;
}

export function listDocs() {
  const kb = getKb();
  return kb.documents.map(d => ({
    id: d.id, slug: d.slug, category: d.category, title: d.title, short: d.short,
    sourceUrl: d.sourceUrl, clauses: d.clauses, chapters: d.chapters.length,
  }));
}

export function getDoc(slug) {
  const kb = getKb();
  return kb.documents.find(d => d.slug === slug) || null;
}

export function getCategories() {
  return getKb().categories || [];
}

export function getClauseRef(slug, clauseNumber) {
  const doc = getDoc(slug);
  if (!doc) return null;
  if (!clauseNumber) {
    return {
      slug: doc.slug, title: doc.title, short: doc.short,
      chapter: '', chapterNumber: '', clause: '', text: '', url: doc.sourceUrl || null,
    };
  }
  for (const ch of doc.chapters || []) {
    for (const cl of ch.clauses || []) {
      if (String(cl.number || '') === String(clauseNumber)) {
        return {
          slug: doc.slug, title: doc.title, short: doc.short,
          chapter: ch.title || '', chapterNumber: ch.number || '',
          clause: cl.number, text: (cl.text || '').slice(0, 320),
          url: doc.sourceUrl || null,
        };
      }
    }
  }
  return {
    slug: doc.slug, title: doc.title, short: doc.short,
    chapter: '', chapterNumber: '', clause: '', text: '', url: doc.sourceUrl || null,
  };
}
