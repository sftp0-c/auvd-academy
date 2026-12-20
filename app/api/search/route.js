import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { searchKb, listDocs, norm, tokenize } from '@/lib/kb';
import { getGlossary } from '@/lib/store';
import { canSee } from '@/lib/access';
import { searchCheat, hasPenalty } from '@/lib/cheatsheet';

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  const role = user?.role || 'guest';
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  if (q.length < 2) return NextResponse.json({ query: q, results: [] });

  const results = [];

  // 1. Knowledge base clauses
  const kbHits = searchKb(q, 12);
  for (const h of kbHits) {
    results.push({
      kind: 'clause',
      title: `${h.docTitle}${h.clauseNumber ? ' · п. ' + h.clauseNumber : ''}`,
      subtitle: h.chapterTitle || '',
      text: h.text.slice(0, 240),
      url: `/kb?doc=${h.slug}#${h.clauseNumber || ''}`,
      score: h.score,
      meta: { slug: h.slug, clause: h.clauseNumber },
    });
  }

  // 2. Glossary terms
  const qn = norm(q);
  const glossary = getGlossary();
  for (const g of glossary) {
    const title = norm(g.q);
    if (!title.includes(qn) && !norm(g.a).includes(qn)) continue;
    results.push({
      kind: 'term',
      title: g.q,
      subtitle: 'Термин',
      text: g.a.slice(0, 200),
      url: null,
      score: title.includes(qn) ? 30 : 10,
      meta: { question: g.q },
    });
  }

  // 3. Academy content
  const qTokens = new Set(tokenize(q));
  for (const c of (db.content || [])) {
    if (c.type === 'hidden' || !canSee(role, c.access)) continue;
    const hay = norm(`${c.title} ${c.description} ${c.body}`);
    let sc = 0;
    if (hay.includes(qn)) sc = 20;
    else {
      const toks = new Set(tokenize(`${c.title} ${c.description}`));
      for (const t of qTokens) if (toks.has(t)) sc += 3;
    }
    if (sc > 0) {
      results.push({
        kind: 'content',
        title: c.title,
        subtitle: c.type === 'lecture' ? 'Лекция' : c.type === 'exam' ? 'Экзамен' : c.type === 'news' ? 'Новость' : 'Документ',
        text: (c.description || c.body || '').slice(0, 200),
        url: null,
        score: sc,
        meta: { id: c.id, type: c.type },
      });
    }
  }

  // 4. Documents themselves (if query matches title)
  for (const d of listDocs()) {
    if (norm(d.title).includes(qn) || norm(d.short).includes(qn)) {
      results.push({
        kind: 'doc',
        title: d.title,
        subtitle: 'Документ',
        text: `${d.clauses} пунктов`,
        url: `/kb?doc=${d.slug}`,
        score: 25,
        meta: { slug: d.slug },
      });
    }
  }

  // 5. CheatSheet (УК/КоАП/ПК/ФЗ)
  try {
    const cheatHits = searchCheat(q, 8);
    for (const h of cheatHits) {
      results.push({
        kind: 'cheat',
        title: `${h.doc} ст. ${h.number} — ${h.title}`,
        subtitle: hasPenalty(h.penalty) ? h.penalty : h.doc,
        text: (hasPenalty(h.penalty) ? `${h.penalty} · ` : '') + (h.snippet || '').slice(0, 180),
        url: null,
        score: Math.min(80, h.score * 0.55),
        meta: { id: h.id, doc: h.doc, number: h.number },
      });
    }
  } catch {}

  results.sort((a, b) => b.score - a.score);
  return NextResponse.json({ query: q, results: results.slice(0, 30) });
}
