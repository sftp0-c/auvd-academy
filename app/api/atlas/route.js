import { NextResponse } from 'next/server';
import { getDb, saveDb, getGlossary } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { canSee } from '@/lib/access';
import {
  searchKb, findByClauseNumber, findChapterByNumber, listDocs, getDoc,
  getCategories, norm, tokenize, findMentionedDoc,
} from '@/lib/kb';
import { searchCheat, hasPenalty, cheatDocs } from '@/lib/cheatsheet';
import { expandSlangQuery } from '@/lib/slang';

const NO_INFO = 'В базе знаний академии нет точной информации по этому вопросу. Уточните у инструктора или на форуме.';

const GLOSS_STOP = new Set(['что', 'такое', 'значит', 'слово', 'чем', 'отличается', 'от', 'и', 'кто', 'такой', 'такая', 'такие', 'это']);
const SUFFIX_RE = /(иями|ями|ами|ыми|ими|ого|его|ому|ему|ых|их|ой|ей|ов|ев|ам|ям|ах|ях|ом|ем|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|а|я|ы|и|о|е|у|ю|ь|й)$/;

const LAW_HINT_RE = /\b(ук|коап|пк|гк|тк|фз|зоп|пдд|конституц\w*|уголовн\w*|административн\w*|процессуальн\w*|штраф\w*|срок\w*|лишени\w*|арест\w*|розыск\w*|звезд\w*|наказан\w*|санкц\w*)\b/i;

function glossStem(w) {
  if (!w || w.length <= 4) return w;
  return w.replace(SUFFIX_RE, '') || w;
}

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

function fmtClause(hit) {
  const num = hit.clauseNumber ? `п. ${hit.clauseNumber}` : '';
  return `${num} ${hit.text}`.trim();
}

function buildClauseAnswer(query) {
  const found = findByClauseNumber(query);
  if (!found) return null;
  const numbered = found.hits.filter(h => h.clauseNumber);
  if (!numbered.length) return null;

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

function buildCheatAnswer(rawQuery, expandedQuery, minScore = 25) {
  let docTitles;
  try {
    docTitles = new Map(cheatDocs().map(d => [d.key, d.title]));
  } catch {
    return null;
  }

  const clean = String(rawQuery || '').replace(/^(?:что такое|что значит|какая|какое|какой|расскажи про|покажи|найди|наказание за|штраф за|срок за|статья за|сколько дают за)\s+/i, '').trim();
  let hits = searchCheat(clean, 5);
  if (!hits.length && expandedQuery !== rawQuery) {
    const parts = expandedQuery.split(/\s+/).filter(w => w.length >= 2);
    for (const kw of parts.slice(0, 6)) {
      const h = searchCheat(kw, 3);
      if (h.length) hits.push(...h);
    }
    const seen = new Set();
    hits = hits.filter(h => (seen.has(h.id) ? false : (seen.add(h.id), true)));
    hits.sort((a, b) => b.score - a.score);
  }
  if (!hits.length || hits[0].score < minScore) return null;

  const top = hits.slice(0, 3);
  const lines = top.map(h => {
    const docName = docTitles.get(h.doc) || h.doc;
    const head = `${h.doc} ст. ${h.number} — ${h.title}`;
    const pen = hasPenalty(h.penalty) ? `\nНаказание: ${h.penalty}` : '';
    const snip = h.snippet ? `\n${h.snippet}` : '';
    return `— ${head} (${docName}):${pen}${snip}`;
  });
  return {
    answer: lines.join('\n\n'),
    sources: top.map(h => ({
      kind: 'cheatsheet',
      slug: null,
      cheatId: h.id,
      doc: h.doc,
      number: h.number,
      title: `${h.doc} ст. ${h.number}: ${h.title}`,
      short: `${h.doc} ${h.number}`,
      penalty: hasPenalty(h.penalty) ? h.penalty : '',
      url: null,
    })),
    kind: 'cheatsheet',
    topScore: top[0].score,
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
    topScore: top.score,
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

const DOC_ALIASES_FOR_OVERVIEW = {
  rules: ['правила проекта', 'общие правила'],
  poip: ['правила ограблений и поставок', 'ограблений и поставок'],
  pvzk: ['война за краз', 'войны за краз', 'правила войны за краз'],
  pn: ['правила налетов', 'правила налётов', 'налеты', 'налёты'],
  pNioft: ['правила нападения и обороны федеральной тюрьмы', 'федеральная тюрьма'],
  pks: ['правила криминальных событий', 'криминальных событий'],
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

function buildDocOverview(query) {
  const qn = norm(query);
  const doc = findMentionedDoc(query);
  if (!doc) return null;
  const qTokens = tokenize(query);
  if (qTokens.length > 5) return null;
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

function answer(question, db, role) {
  const { expanded, matches: slangMatches } = expandSlangQuery(question);
  const isLawQuery = LAW_HINT_RE.test(norm(question));

  if (isLawQuery) {
    const cheatExact = buildCheatAnswer(question, expanded, 20);
    if (cheatExact) return cheatExact;
  }

  const clause = buildClauseAnswer(question);
  if (clause && clause.answer.length > 12) return clause;

  const cheatNum = buildCheatAnswer(question, expanded, 50);
  if (cheatNum) return cheatNum;

  const docOverview = buildDocOverview(question) || (expanded !== question ? buildDocOverview(expanded) : null);
  if (docOverview) return docOverview;

  const g = searchGlossary(question) || (expanded !== question ? searchGlossary(expanded) : null);
  if (g) return { answer: g.a, sources: [], kind: 'glossary' };

  const chapter = buildChapterAnswer(question);
  if (chapter) return chapter;

  const kbRaw = buildKbAnswer(question);
  const kbExp = !kbRaw && expanded !== question ? buildKbAnswer(expanded) : null;
  const kb = kbRaw || kbExp;

  const cheat = buildCheatAnswer(question, expanded, 25);

  if (kb && cheat) {
    return {
      answer: `${kb.answer}\n\nИз шпаргалки НПА:\n${cheat.answer}`,
      sources: [...kb.sources.slice(0, 2), ...cheat.sources.slice(0, 2)],
      kind: 'hybrid',
    };
  }
  if (kb) return kb;
  if (cheat) return cheat;

  const content = buildContentAnswer(question, db, role) || (expanded !== question ? buildContentAnswer(expanded, db, role) : null);
  if (content) return content;

  if (slangMatches.length) {
    const note = slangMatches.map(m => m.note).join('\n');
    return { answer: note, sources: [], kind: 'slang' };
  }

  return { answer: NO_INFO, sources: [], kind: 'none' };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }

  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в аккаунт' }, { status: 401 });

  const question = String(body.question || '').trim().slice(0, 1000);
  if (question.length < 2) {
    return NextResponse.json({ error: 'Задайте вопрос' }, { status: 400 });
  }

  const res = answer(question, db, user.role);
  db.atlasLog = db.atlasLog || [];
  db.atlasLog.push({
    id: uid(), memberId: user.id, question, createdAt: Date.now(),
    kind: res.kind, unanswered: res.kind === 'none', resolved: false,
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
