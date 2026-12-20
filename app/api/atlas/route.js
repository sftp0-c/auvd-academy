import { NextResponse } from 'next/server';
import { getDb, saveDb, getGlossary } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { canSee } from '@/lib/access';
import {
  searchKb, findByClauseNumber, findChapterByNumber, listDocs, getDoc,
  getCategories, norm, tokenize, stem, findMentionedDoc,
} from '@/lib/kb';

const NO_INFO = 'В базе знаний академии нет точной информации по этому вопросу. Уточните у инструктора или на форуме.';

/* ---------- glossary search ---------- */

const GLOSS_STOP = new Set(['что', 'такое', 'значит', 'слово', 'чем', 'отличается', 'от', 'и', 'кто', 'такой', 'такая', 'такие', 'это', 'такое', 'что']);
const SUFFIX_RE = /(иями|ями|ами|ыми|ими|ого|его|ому|ему|ых|их|ой|ей|ов|ев|ам|ям|ах|ях|ом|ем|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|а|я|ы|и|о|е|у|ю|ь|й)$/;

function glossStem(w) {
  if (!w || w.length <= 4) return w;
  return w.replace(SUFFIX_RE, '') || w;
}

/** Significant words of a glossary entry's title, e.g. "Что такое тен-код?" -> ["тен","код"] */
function glossarySubjectWords(title) {
  const words = norm(title).split(' ').filter(w => w.length >= 2 && !GLOSS_STOP.has(w));
  const tokens = [];
  for (const w of words) {
    for (const part of w.split(/[-_/]/)) {
      if (part.length >= 2) tokens.push(glossStem(part));
    }
  }
  return tokens;
}

function searchGlossary(question) {
  const glossary = getGlossary();
  const qTokens = tokenize(question);
  if (!qTokens.length) return null;

  const direct = norm(question).match(/(?:что такое|что значит|что значит слово|кто такой|кто такая)\s+([a-zа-я0-9-]+)/);
  if (direct) {
    const word = direct[1];
    for (const item of glossary) {
      const subj = glossarySubjectWords(item.q);
      if (subj.length === 1 && subj[0] === glossStem(word)) return item;
      if (subj.join('-') === word) return item;
    }
  }

  // Need ALL subject words of the term to be present in the question (prevents "код" matching "тен-код")
  const qSet = new Set(qTokens);
  let best = null, bestScore = 0;
  for (const item of glossary) {
    const subj = glossarySubjectWords(item.q);
    if (!subj.length) continue;
    const matched = subj.filter(t => qSet.has(t)).length;
    if (matched < subj.length) continue;
    const bodySet = new Set(tokenize(item.a));
    let s = matched * 4;
    for (const t of qTokens) if (bodySet.has(t)) s += 1;
    if (s > bestScore) { bestScore = s; best = item; }
  }
  return bestScore >= 4 ? best : null;
}

/* ---------- answer building ---------- */

function fmtClause(hit) {
  const num = hit.clauseNumber ? `п. ${hit.clauseNumber}` : '';
  return `${num} ${hit.text}`.trim();
}

function buildClauseAnswer(query) {
  const found = findByClauseNumber(query);
  if (!found) return null;

  const numbered = found.hits.filter(h => h.clauseNumber);
  if (!numbered.length) return null;

  // Prefer the document the user named; otherwise if several docs have this number, list all
  const groups = new Map();
  for (const h of numbered) {
    if (!groups.has(h.slug)) groups.set(h.slug, h);
  }
  const picked = [...groups.values()];
  if (picked.length === 1) {
    const h = picked[0];
    return {
      answer: `${fmtClause(h)}`,
      sources: [{
        slug: h.slug, title: h.docTitle, short: h.docShort,
        chapter: h.chapterTitle, chapterNumber: h.chapterNumber,
        clause: h.clauseNumber, text: h.text, url: h.sourceUrl,
      }],
      kind: 'clause',
    };
  }

  const head = `Пункт ${found.number} встречается в нескольких документах:`;
  const lines = picked.map(h => `• ${h.docTitle} (глава ${h.chapterNumber} «${h.chapterTitle}»): ${fmtClause(h)}`);
  return {
    answer: head + '\n' + lines.join('\n'),
    sources: picked.map(h => ({
      slug: h.slug, title: h.docTitle, short: h.docShort,
      chapter: h.chapterTitle, chapterNumber: h.chapterNumber,
      clause: h.clauseNumber, text: h.text, url: h.sourceUrl,
    })),
    kind: 'clause',
  };
}

function buildChapterAnswer(query) {
  const found = findChapterByNumber(query);
  if (!found) return null;
  const [first] = found.hits;
  const ch = first.chapter;
  const lines = ch.clauses.map(c => `${c.number ? c.number + '. ' : ''}${c.text}`);
  const body = lines.join('\n');
  if (body.length > 4000) {
    const shown = lines.slice(0, 12).join('\n');
    return {
      answer: `Глава ${ch.number} «${ch.title}» (${first.docTitle}) — ${ch.clauses.length} пунктов:\n\n${shown}\n\n…и ещё ${ch.clauses.length - 12} пунктов. Откройте документ целиком или спросите конкретный пункт.`,
      sources: [{ slug: first.slug, title: first.docTitle, short: first.docShort, chapter: ch.title, chapterNumber: ch.number, url: first.chapterUrl || null }],
      kind: 'chapter',
    };
  }
  return {
    answer: `Глава ${ch.number} «${ch.title}» (${first.docTitle}):\n\n${body}`,
    sources: [{ slug: first.slug, title: first.docTitle, short: first.docShort, chapter: ch.title, chapterNumber: ch.number }],
    kind: 'chapter',
  };
}

function buildKbAnswer(query) {
  const hits = searchKb(query, 4);
  if (!hits.length) return null;
  const top = hits[0];
  // порог релевантности: отсекаем случайные совпадения на «мусорные» запросы
  if (top.score < 5.5) return null;
  const related = hits.slice(1).filter(h => h.score >= top.score * 0.55);

  const lines = [];
  for (const h of hits.slice(0, 3)) {
    const label = `${h.docTitle}${h.chapterTitle ? ` · ${h.chapterTitle}` : ''}${h.clauseNumber ? ` · п. ${h.clauseNumber}` : ''}`;
    lines.push(`— ${label}:\n${h.text}`);
  }
  return {
    answer: lines.join('\n\n'),
    sources: hits.slice(0, 3).map(h => ({
      slug: h.slug, title: h.docTitle, short: h.short || h.docTitle,
      chapter: h.chapterTitle, chapterNumber: h.chapterNumber,
      clause: h.clauseNumber, text: h.text, url: h.sourceUrl,
    })),
    kind: 'search',
    relatedCount: related.length,
  };
}

function buildContentAnswer(query, db, role) {
  const qTokens = new Set(tokenize(query));
  let best = null, bestScore = 0;
  for (const c of (db.content || [])) {
    if (c.type === 'hidden' || !canSee(role, c.access)) continue;
    const hay = new Set(tokenize(`${c.title} ${c.description}`));
    let s = 0;
    for (const t of qTokens) if (hay.has(t)) s += 3;
    if (s > bestScore) { bestScore = s; best = c; }
  }
  if (best && bestScore >= 3) {
    const text = String(best.body || '').trim();
    return {
      answer: `Материал академии «${best.title}»:\n\n${text}`,
      sources: [{ slug: null, title: best.title, url: best.url || null, kind: 'content' }],
      kind: 'content',
    };
  }
  return null;
}

function buildDocOverview(query) {
  const qn = norm(query);
  const doc = findMentionedDoc(query);
  if (!doc) return null;
  const qTokens = tokenize(query);
  if (qTokens.length > 5) return null;
  // Only treat as "document overview" when the query clearly names a document:
  // starts with a document word, or matches a multi-word alias phrase.
  const startsWithDocWord = /^(правила|правил|устав|документ|регламент|закон|кодекс)\b/.test(qn);
  const aliases = DOC_ALIASES_FOR_OVERVIEW[doc.slug] || [];
  const phraseMatch = aliases.some(a => a.includes(' ') && qn.includes(norm(a)));
  if (!startsWithDocWord && !phraseMatch) return null;

  const chapters = doc.chapters.map(ch => `Глава ${ch.number || ''} ${ch.title} (${ch.clauses.length} п.)`.replace(/\s+/g, ' ').trim());
  return {
    answer: `${doc.title} — ${doc.chapters.length} глав, ${doc.clauses} пунктов.\n\n${chapters.join('\n')}\n\nСпросите конкретный пункт, например «п. 1.1 ${doc.short}» или «глава 1 ${doc.short}».`,
    sources: [{ slug: doc.slug, title: doc.title, short: doc.short, url: doc.sourceUrl }],
    kind: 'doc',
  };
}

const DOC_ALIASES_FOR_OVERVIEW = {
  rules: ['правила проекта', 'общие правила'],
  poip: ['правила ограблений и поставок', 'ограблений и поставок'],
  pvzk: ['война за краз', 'войны за краз', 'правила войны за краз'],
  pn: ['правила налетов', 'правила налётов', 'налеты', 'налёты'],
  pNioft: ['правила нападения и обороны федеральной тюрьмы', 'федеральная тюрьма'],
  pks: ['правила криминальных событий', 'криминальные события'],
  ppi: ['правила похищений', 'похищения игроков'],
  ps: ['правила семей', 'правила семьи'],
  psoyuz: ['правила союзов', 'союзы'],
  pm: ['правила мероприятий', 'мероприятия'],
  poi: ['правила ограблений игроков', 'ограбления игроков'],
  pol: ['правила и обязанности лидеров', 'обязанности лидеров'],
  poa: ['правила и обязанности администраторов', 'обязанности администраторов'],
  ppch: ['правила проверок на читы', 'проверки на читы'],
  ppaiv: ['правила предвыборной агитации', 'правила выборов', 'выборы'],
  pmb: ['правила маркетплейса', 'маркетплейс', 'blueberries'],
  ustav: ['внутренний устав', 'устав увд', 'устав'],
  'uvd-info': ['информация об организации'],
  blacklist: ['чёрный список', 'черный список', 'чёрный список структуры'],
  complaint: ['жалоба на сотрудника', 'образец жалобы'],
  kanceljariya: ['канцелярия'],
};

function answer(question, db, role) {
  // 1. exact clause reference ("статья 1.3", "п. 4.10", "1.3")
  const clause = buildClauseAnswer(question);
  if (clause && clause.answer.length > 12) return clause;

  // 2. document overview ("правила войны за краз", "устав увд")
  const docOverview = buildDocOverview(question);
  if (docOverview) return docOverview;

  // 3. glossary term
  const g = searchGlossary(question);
  if (g) return { answer: g.a, sources: [], kind: 'glossary' };

  // 4. chapter reference
  const chapter = buildChapterAnswer(question);
  if (chapter) return chapter;

  // 5. full-text search over knowledge base
  const kb = buildKbAnswer(question);
  if (kb) return kb;

  // 6. academy content
  const content = buildContentAnswer(question, db, role);
  if (content) return content;

  return { answer: NO_INFO, sources: [], kind: 'none' };
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в аккаунт' }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }
  const question = String(body.question || '').trim().slice(0, 1000);
  if (question.length < 2) {
    return NextResponse.json({ error: 'Задайте вопрос' }, { status: 400 });
  }

  const res = answer(question, db, user.role);
  db.atlasLog = db.atlasLog || [];
  db.atlasLog.push({
    id: uid(), memberId: user.id, question, createdAt: Date.now(),
    kind: res.kind, unanswered: res.kind === 'none',
  });
  if (db.atlasLog.length > 500) db.atlasLog = db.atlasLog.slice(-500);
  saveDb(db);

  return NextResponse.json({
    answer: res.answer,
    sources: res.sources || [],
    kind: res.kind,
    provider: 'academy-kb',
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  const url = new URL(request.url);
  const docs = url.searchParams.get('docs');
  if (docs === '1') return NextResponse.json({ categories: getCategories(), documents: listDocs() });
  const slug = url.searchParams.get('doc');
  if (slug) {
    const doc = getDoc(slug);
    if (!doc) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 });
    return NextResponse.json({ document: doc });
  }
  return NextResponse.json({ error: 'Используйте POST' }, { status: 405 });
}
