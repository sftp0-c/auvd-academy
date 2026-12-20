import { NextResponse } from 'next/server';
import { getDb, saveDb, getGlossary } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { canSee } from '@/lib/access';
import {
  searchKb, findByClauseNumber, findChapterByNumber, listDocs, getDoc,
  getCategories, norm, tokenize, findMentionedDoc, getClauseRef,
} from '@/lib/kb';
import {
  searchCheat, hasPenalty, cheatDocs, cheatMeta, cheatEntry,
  resolveCheatDoc, findCheatArticle,
} from '@/lib/cheatsheet';
import { expandSlangQuery } from '@/lib/slang';
import { findPlaybook, listPlaybooks } from '@/lib/playbooks';
import { sumPenalties, fmtRange } from '@/lib/penalty';

const NO_INFO = 'В базе знаний академии и шпаргалке НПА нет точного ответа на этот вопрос. Попробуйте перефразировать, указать номер статьи (например, «УК 37.1» или «ПК ст. 10») или уточните у инструктора.';

const GLOSS_STOP = new Set(['что', 'такое', 'значит', 'слово', 'чем', 'отличается', 'от', 'и', 'кто', 'такой', 'такая', 'такие', 'это', 'означает']);
const SUFFIX_RE = /(иями|ями|ами|ыми|ими|ого|его|ому|ему|ых|их|ой|ей|ов|ев|ам|ям|ах|ях|ом|ем|ую|юю|ая|яя|ое|ее|ые|ие|ый|ий|а|я|ы|и|о|е|у|ю|ь|й)$/;

const LAW_HINT_RE = /\b(ук|коап|пк|упк|гк|тк|бк|ик|фз|фкз|зоп|фзо|зот|пдд|конституц\w*|уголовн\w*|административн\w*|процессуальн\w*|штраф\w*|срок\w*|лишени\w*|розыск\w*|звезд\w*|наказан\w*|санкц\w*)\b/i;
const EXPLICIT_NUM_RE = /(?:^|\s)(?:ст\.?\s*|статья\s+|статьи\s+|п\.?\s*|пункт\s+|пункта\s+|пп\.?\s*)(\d{1,3}(?:[.\-]\d{1,2})?)/i;
const CALC_HINT_RE = /\b(посчитай|посчитать|сложи|сложить|итого|сумма|суммарн\w*|калькулятор|сколько вместе)\b/i;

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

  const direct = norm(question).match(/(?:что такое|что значит|что значит слово|кто такой|кто такая|что означает)\s+([a-zа-я0-9/-]+)/);
  if (direct) {
    const word = direct[1].replace(/^\//, '');
    for (const item of glossary) {
      const subj = glossarySubjectWords(item.q);
      if (subj.length === 1 && subj[0] === glossStem(word)) return item;
      if (subj.join('-') === word || subj.includes(glossStem(word)) && subj.length <= 3) {
        if (subj.includes(word) || subj.includes(glossStem(word))) return item;
      }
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

function cheatSource(e) {
  return {
    kind: 'cheatsheet',
    slug: null,
    cheatId: e.id,
    doc: e.doc,
    number: e.number,
    title: `${e.doc} ст. ${e.number}: ${e.title}`,
    short: `${e.doc} ${e.number}`,
    penalty: hasPenalty(e.penalty) ? e.penalty : '',
    url: e.url || null,
    entry: {
      id: e.id, doc: e.doc, number: e.number, title: e.title, penalty: e.penalty || '',
    },
  };
}

function kbSource(h) {
  return {
    kind: 'kb',
    slug: h.slug,
    title: h.docTitle || h.title,
    short: h.docShort || h.short || h.docTitle || h.title,
    chapter: h.chapterTitle || h.chapter || '',
    chapterNumber: h.chapterNumber || '',
    clause: h.clauseNumber || h.clause || '',
    text: (h.text || '').slice(0, 320),
    url: h.sourceUrl || h.url || null,
  };
}

/* ---------- 1. Multi-article penalty calculator ---------- */
function buildCalcAnswer(query) {
  const qn = String(query || '').trim();
  const resolvedDoc = resolveCheatDoc(qn);
  const hasPlusOrComma = /[+,;]/.test(qn) || CALC_HINT_RE.test(qn) || /\d\s+и\s+\d/.test(qn);
  if (!hasPlusOrComma) return null;

  // Match article tokens optionally prefixed by doc code, e.g. "УК 37.1", "КоАП 12.8", or bare "61"
  const re = /(?:(ук|коап|пк)\s+)?(?:ст\.?\s*)?(\d{1,3}(?:[.\-]\d{1,2})?)/gi;
  const found = [];
  const missing = [];
  const seen = new Set();
  let lastDoc = resolvedDoc || 'УК';
  let m;
  while ((m = re.exec(qn)) !== null) {
    const rawDoc = m[1] ? m[1].toLowerCase() : null;
    if (rawDoc === 'ук') lastDoc = 'УК';
    else if (rawDoc === 'коап') lastDoc = 'КоАП';
    else if (rawDoc === 'пк') lastDoc = 'ПК';

    const num = m[2];
    if (['10-0', '10-1', '10-2', '10-3', '10-4', '10-5', '10-6', '10-20', '10-55', '10-66'].includes(num)) continue;
    const key = `${lastDoc}:${num}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let entry = findCheatArticle(lastDoc, num);
    if (!entry && !rawDoc && !resolvedDoc) {
      entry = findCheatArticle('КоАП', num);
    }
    if (entry) found.push(entry);
    else missing.push(`${lastDoc} ${num}`);
  }

  if (found.length < 2 && !(found.length === 1 && CALC_HINT_RE.test(qn))) return null;

  const totals = sumPenalties(found);
  const summaryParts = [];
  const yearsStr = fmtRange(totals.years, 'г.');
  const daysStr = fmtRange(totals.days, 'сут.');
  const finesStr = fmtRange(totals.fines, '₽');
  if (yearsStr) summaryParts.push(`Срок: ${yearsStr}`);
  if (daysStr) summaryParts.push(`Арест: ${daysStr}`);
  if (finesStr) summaryParts.push(`Штраф: ${finesStr}`);
  if (totals.maxStars > 0) summaryParts.push(`Макс. звёзд: ${'★'.repeat(Math.min(totals.maxStars, 6))}`);
  if (totals.vu > 0) summaryParts.push('Лишение ВУ');

  const lines = ['Расчёт наказания по статьям:'];
  for (const e of found) {
    lines.push(`• ${e.doc} ст. ${e.number} — ${e.title}: ${hasPenalty(e.penalty) ? e.penalty : 'см. текст статьи'}`);
  }
  lines.push('');
  lines.push(`Итого: ${summaryParts.length ? summaryParts.join(' · ') : 'санкции не указаны / см. части статей'}.`);
  if (missing.length) {
    lines.push(`Не найдено в базе: ${missing.join(', ')}.`);
  }

  const byDoc = new Map();
  for (const e of found) {
    if (!byDoc.has(e.doc)) byDoc.set(e.doc, []);
    byDoc.get(e.doc).push(e.number);
  }
  const protoParts = [...byDoc.entries()].map(([d, nums]) => `${d} РФ ст. ${nums.join(', ')}`);
  const template = `${protoParts.join('; ')} | ${summaryParts.join(' · ') || 'см. статьи'} | УВД по ЦАО`;

  return {
    answer: lines.join('\n'),
    sources: found.map(cheatSource),
    templateLabel: 'Строка для личного дела (ПК ст. 18.3)',
    template,
    kind: 'calc',
    calcSummary: {
      years: yearsStr,
      days: daysStr,
      fines: finesStr,
      maxStars: totals.maxStars,
      vu: totals.vu > 0,
      count: found.length,
    },
    related: ['Порядок ареста', 'Права задержанного и Миранда'],
  };
}

/* ---------- 2. Exact law article lookup (e.g. "ПК ст. 10", "УК 37.1", "ЗоП 12") ---------- */
function buildExactCheatAnswer(query) {
  const docKey = resolveCheatDoc(query);
  if (!docKey) return null;

  const numMatch = String(query || '').match(/(?:ст\.?\s*|статья\s+|статьи\s+|ч\.?\s*)?(\d{1,3}(?:[.\-]\d{1,2})?)/i);
  if (!numMatch) return null;
  const num = numMatch[1];

  const entry = findCheatArticle(docKey, num);
  if (!entry) return null;

  const docTitle = cheatDocs().find(d => d.key === entry.doc)?.title || entry.doc;
  const pen = hasPenalty(entry.penalty) ? `\nНаказание: ${entry.penalty}` : '';
  const body = String(entry.body || '').trim();
  const trimmedBody = body.length > 1800 ? body.slice(0, 1800) + '\n…\nОткройте статью целиком в Шпаргалке.' : body;

  return {
    answer: `${entry.doc} ст. ${entry.number} — ${entry.title}\n(${docTitle})${pen}\n\n${trimmedBody}`,
    sources: [cheatSource(entry)],
    kind: 'cheatsheet',
    related: entry.doc === 'ПК'
      ? ['Порядок задержания', 'Права задержанного и Миранда']
      : ['Порядок ареста', 'Законное требование и обыск'],
  };
}

/* ---------- 3. Exact KB clause ---------- */
function fmtClause(hit) {
  const num = hit.clauseNumber ? `п. ${hit.clauseNumber}` : '';
  return `${num} ${hit.text}`.trim();
}

function buildClauseAnswer(query, scope) {
  if (scope === 'laws' || scope === 'glossary') return null;
  const found = findByClauseNumber(query);
  if (!found) return null;
  let numbered = found.hits.filter(h => h.clauseNumber);
  if (scope === 'ustav') numbered = numbered.filter(h => h.category === 'uvd');
  if (scope === 'rules') numbered = numbered.filter(h => h.category === 'rules');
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
      sources: [kbSource(h)],
      kind: 'clause',
    };
  }

  const head = `Пункт ${found.number} встречается в нескольких документах:`;
  const lines = picked.map(h => `• ${h.docTitle} (глава ${h.chapterNumber} «${h.chapterTitle}»): ${fmtClause(h)}`);
  return {
    answer: head + '\n' + lines.join('\n'),
    sources: picked.map(kbSource),
    kind: 'clause',
  };
}

/* ---------- 4. Playbook ---------- */
function buildPlaybookAnswer(query, scope) {
  const pb = findPlaybook(query, scope);
  if (!pb) return null;
  const sources = [];
  for (const cid of pb.cheatIds || []) {
    const e = cheatEntry(cid);
    if (e) sources.push(cheatSource(e));
  }
  for (const ref of pb.kbRefs || []) {
    const s = getClauseRef(ref.slug, ref.clause);
    if (s) sources.push(kbSource(s));
  }
  return {
    answer: pb.answer,
    sources,
    templateLabel: pb.templateLabel || '',
    template: pb.template || '',
    related: pb.related || [],
    toolHint: pb.toolHint || '',
    playbookId: pb.id,
    kind: 'playbook',
  };
}

/* ---------- 5. CheatSheet search ---------- */
function buildCheatAnswer(rawQuery, expandedQuery, minScore = 25) {
  let docTitles;
  try {
    docTitles = new Map(cheatDocs().map(d => [d.key, d.title]));
  } catch {
    return null;
  }

  const resolvedDoc = resolveCheatDoc(rawQuery);
  const clean = String(rawQuery || '')
    .replace(/^(?:что такое|что значит|какая|какое|какой|расскажи про|покажи|найди|наказание за|штраф за|срок за|статья за|сколько дают за|по какой статье)\s+/i, '')
    .trim();

  let hits = searchCheat(resolvedDoc ? `${resolvedDoc} ${clean}` : clean, 8);
  if (!hits.length) hits = searchCheat(clean, 8);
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
  if (resolvedDoc) {
    const scoped = hits.filter(h => h.doc === resolvedDoc);
    if (scoped.length) hits = scoped;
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
    sources: top.map(cheatSource),
    kind: 'cheatsheet',
    topScore: top[0].score,
  };
}

/* ---------- 6. Chapter & doc overview ---------- */
function buildChapterAnswer(query, scope) {
  if (scope === 'laws' || scope === 'glossary') return null;
  const found = findChapterByNumber(query);
  if (!found) return null;
  let hits = found.hits;
  if (scope === 'ustav') hits = hits.filter(h => getDoc(h.slug)?.category === 'uvd');
  if (scope === 'rules') hits = hits.filter(h => getDoc(h.slug)?.category === 'rules');
  if (!hits.length) return null;
  const [first] = hits;
  const ch = first.chapter;
  const doc = getDoc(first.slug);
  const lines = ch.clauses.map(c => `${c.number ? c.number + '. ' : ''}${c.text}`);
  const body = lines.join('\n');
  const firstClause = ch.clauses.find(c => c.number)?.number || '';
  const src = {
    kind: 'kb', slug: first.slug, title: first.docTitle, short: doc?.short || first.docTitle,
    chapter: ch.title, chapterNumber: ch.number, clause: firstClause,
    url: doc?.sourceUrl || null,
  };
  if (body.length > 3500) {
    const shown = lines.slice(0, 12).join('\n');
    return {
      answer: `Глава ${ch.number} «${ch.title}» (${first.docTitle}) — ${ch.clauses.length} пунктов:\n\n${shown}\n\n…и ещё ${ch.clauses.length - 12} пунктов. Откройте документ целиком или спросите конкретный пункт.`,
      sources: [src],
      kind: 'chapter',
    };
  }
  return {
    answer: `Глава ${ch.number} «${ch.title}» (${first.docTitle}):\n\n${body}`,
    sources: [src],
    kind: 'chapter',
  };
}

const DOC_ALIASES_FOR_OVERVIEW = {
  'pravila-proekta': ['правила проекта', 'общие правила'],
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

function buildDocOverview(query, scope) {
  if (scope === 'laws' || scope === 'glossary') return null;
  const qn = norm(query);
  const doc = findMentionedDoc(query);
  if (!doc) return null;
  if (scope === 'ustav' && doc.category !== 'uvd') return null;
  if (scope === 'rules' && doc.category !== 'rules') return null;
  const qTokens = tokenize(query);
  if (qTokens.length > 5) return null;
  const startsWithDocWord = /^(правила|правил|устав|документ|регламент|закон|кодекс)\b/.test(qn);
  const aliases = DOC_ALIASES_FOR_OVERVIEW[doc.slug] || [];
  const phraseMatch = aliases.some(a => a.includes(' ') && qn.includes(norm(a)));
  if (!startsWithDocWord && !phraseMatch) return null;

  const chapters = doc.chapters.map(ch => `Глава ${ch.number || ''} ${ch.title} (${ch.clauses.length} п.)`.replace(/\s+/g, ' ').trim());
  return {
    answer: `${doc.title} — ${doc.chapters.length} глав, ${doc.clauses} пунктов.\n\n${chapters.join('\n')}\n\nСпросите конкретный пункт, например «п. 1.1 ${doc.short}» или «глава 1 ${doc.short}».`,
    sources: [{ kind: 'kb', slug: doc.slug, title: doc.title, short: doc.short, url: doc.sourceUrl || null }],
    kind: 'doc',
  };
}

function buildKbAnswer(query, scope) {
  if (scope === 'laws' || scope === 'glossary') return null;
  let hits = searchKb(query, 8);
  if (scope === 'ustav') hits = hits.filter(h => h.category === 'uvd');
  if (scope === 'rules') hits = hits.filter(h => h.category === 'rules');
  if (!hits.length) return null;
  const top = hits[0];
  if (top.score < 5.5) return null;

  const lines = [];
  for (const h of hits.slice(0, 3)) {
    const label = `${h.docTitle}${h.chapterTitle ? ` · ${h.chapterTitle}` : ''}${h.clauseNumber ? ` · п. ${h.clauseNumber}` : ''}`;
    lines.push(`— ${label}:\n${h.text}`);
  }
  return {
    answer: lines.join('\n\n'),
    sources: hits.slice(0, 3).map(kbSource),
    kind: 'search',
    topScore: top.score,
  };
}

function buildContentAnswer(query, db, role, scope) {
  if (scope === 'laws' || scope === 'glossary') return null;
  const qTokens = new Set(tokenize(query));
  let best = null, bestScore = 0;
  for (const c of (db.content || [])) {
    if (c.type === 'hidden' || c.published === false || !canSee(role, c.access)) continue;
    const hay = new Set(tokenize(`${c.title} ${c.description}`));
    let s = 0;
    for (const t of qTokens) if (hay.has(t)) s += 3;
    if (s > bestScore) { bestScore = s; best = c; }
  }
  if (best && bestScore >= 3) {
    const text = String(best.body || best.description || '').trim();
    const trimmed = text.length > 1500 ? text.slice(0, 1500) + '\n…' : text;
    return {
      answer: `Материал академии «${best.title}»:\n\n${trimmed}`,
      sources: [{
        kind: 'content',
        contentId: best.id,
        contentType: best.type,
        title: best.title,
        url: best.url || null,
      }],
      kind: 'content',
    };
  }
  return null;
}

function answer(question, db, role, scope = 'all') {
  const { expanded, matches: slangMatches } = expandSlangQuery(question);
  const isLawQuery = LAW_HINT_RE.test(norm(question)) || Boolean(resolveCheatDoc(question));
  const hasExplicitNum = EXPLICIT_NUM_RE.test(question);

  // Glossary-only scope
  if (scope === 'glossary') {
    const g = searchGlossary(question) || (expanded !== question ? searchGlossary(expanded) : null);
    if (g) return { answer: g.a, sources: [], kind: 'glossary' };
    if (slangMatches.length) return { answer: slangMatches.map(m => m.note).join('\n'), sources: [], kind: 'slang' };
    return { answer: NO_INFO, sources: [], kind: 'none' };
  }

  // 1. Multi-article penalty calculator ("УК 37.1 + 61", "посчитай 37.1, 68.4")
  if (scope === 'all' || scope === 'laws') {
    const calc = buildCalcAnswer(question);
    if (calc) return calc;
  }

  // 2. Exact law article lookup ("ПК ст. 10", "УК 37.1", "ЗоП 12")
  if (scope === 'all' || scope === 'laws') {
    const exactLaw = buildExactCheatAnswer(question);
    if (exactLaw) return exactLaw;
  }

  // 3. Exact KB clause ("п. 12.1 устава", "статья 1.3 правил проекта")
  const clause = buildClauseAnswer(question, scope);
  if (clause && clause.answer.length > 12) return clause;

  // 4. UVD Tagansky operational playbook (only if user didn't ask for a specific numbered clause)
  if (!hasExplicitNum) {
    const pb = buildPlaybookAnswer(question, scope);
    if (pb) return pb;
  }

  // 5. Law query search
  if ((scope === 'all' || scope === 'laws') && isLawQuery) {
    const cheatExact = buildCheatAnswer(question, expanded, 20);
    if (cheatExact) return cheatExact;
  }

  // 6. Laws-only scope
  if (scope === 'laws') {
    const cheat = buildCheatAnswer(question, expanded, 12);
    if (cheat) return cheat;
    return { answer: NO_INFO, sources: [], kind: 'none' };
  }

  // 7. Numeric cheatsheet lookup (e.g. bare "37.1")
  if (scope === 'all') {
    const cheatNum = buildCheatAnswer(question, expanded, 50);
    if (cheatNum) return cheatNum;
  }

  // 8. Document overview
  const docOverview = buildDocOverview(question, scope) || (expanded !== question ? buildDocOverview(expanded, scope) : null);
  if (docOverview) return docOverview;

  // 9. Glossary term
  if (scope === 'all') {
    const g = searchGlossary(question) || (expanded !== question ? searchGlossary(expanded) : null);
    if (g) return { answer: g.a, sources: [], kind: 'glossary' };
  }

  // 10. Chapter reference
  const chapter = buildChapterAnswer(question, scope);
  if (chapter) return chapter;

  // 11. Hybrid KB + CheatSheet search
  const kbRaw = buildKbAnswer(question, scope);
  const kbExp = !kbRaw && expanded !== question ? buildKbAnswer(expanded, scope) : null;
  const kb = kbRaw || kbExp;

  const cheat = scope === 'all' ? buildCheatAnswer(question, expanded, 25) : null;

  if (kb && cheat) {
    return {
      answer: `${kb.answer}\n\nИз шпаргалки НПА:\n${cheat.answer}`,
      sources: [...kb.sources.slice(0, 2), ...cheat.sources.slice(0, 2)],
      kind: 'hybrid',
    };
  }
  if (kb) return kb;
  if (cheat) return cheat;

  // 12. Academy content (lectures/guides)
  const content = buildContentAnswer(question, db, role, scope) || (expanded !== question ? buildContentAnswer(expanded, db, role, scope) : null);
  if (content) return content;

  // 13. Slang note fallback
  if (slangMatches.length && scope === 'all') {
    return { answer: slangMatches.map(m => m.note).join('\n'), sources: [], kind: 'slang' };
  }

  return { answer: NO_INFO, sources: [], kind: 'none' };
}

const ALLOWED_SCOPES = new Set(['all', 'ustav', 'laws', 'rules', 'glossary']);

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
  const scope = ALLOWED_SCOPES.has(body.scope) ? body.scope : 'all';

  const res = answer(question, db, user.role, scope);
  db.atlasLog = db.atlasLog || [];
  db.atlasLog.push({
    id: uid(), memberId: user.id, question, scope, createdAt: Date.now(),
    kind: res.kind, unanswered: res.kind === 'none', resolved: false,
  });
  if (db.atlasLog.length > 500) db.atlasLog = db.atlasLog.slice(-500);
  saveDb(db);

  return NextResponse.json({
    answer: res.answer,
    sources: res.sources || [],
    kind: res.kind,
    templateLabel: res.templateLabel || '',
    template: res.template || '',
    related: res.related || [],
    toolHint: res.toolHint || '',
    calcSummary: res.calcSummary || null,
    provider: 'academy-kb-v2',
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  const url = new URL(request.url);
  if (url.searchParams.get('meta') === '1') {
    const docs = listDocs();
    const cm = (() => { try { return cheatMeta(); } catch { return { total: 0, docsCount: 0, checked: '' }; } })();
    const gl = getGlossary();
    return NextResponse.json({
      kbDocs: docs.length,
      kbClauses: docs.reduce((s, d) => s + (d.clauses || 0), 0),
      cheatEntries: cm.total || 0,
      cheatDocs: cm.docsCount || 0,
      cheatChecked: cm.checked || '',
      glossaryCount: gl.length,
      playbooks: listPlaybooks(),
    });
  }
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
