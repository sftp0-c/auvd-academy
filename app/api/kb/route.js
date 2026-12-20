import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { listDocs, getDoc, getCategories, searchKb, findByClauseNumber } from '@/lib/kb';

export async function GET(request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get('doc');
  if (slug) {
    const doc = getDoc(slug);
    if (!doc) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 });
    return NextResponse.json({ document: doc });
  }
  const q = url.searchParams.get('q');
  if (q && q.trim().length >= 2) {
    return NextResponse.json({ hits: searchKb(q, 20) });
  }
  return NextResponse.json({ categories: getCategories(), documents: listDocs() });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в аккаунт' }, { status: 401 });
  return NextResponse.json({ error: 'Используйте GET' }, { status: 405 });
}
