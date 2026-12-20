import { NextResponse } from 'next/server';
import { getCheatDb, cheatMeta, cheatDocs, cheatQuick, cheatDocEntries, cheatEntry, searchCheat } from '@/lib/cheatsheet';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const doc = url.searchParams.get('doc');
    const q = url.searchParams.get('q');

    if (id) {
      const entry = cheatEntry(id);
      if (!entry) return NextResponse.json({ error: 'Запись не найдена' }, { status: 404 });
      return NextResponse.json({ entry });
    }

    if (q != null) {
      const query = q.trim();
      return NextResponse.json({ query, results: query.length >= 2 ? searchCheat(query) : [] });
    }

    if (doc) {
      const docInfo = cheatDocs().find(d => d.key === doc);
      if (!docInfo) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 });
      return NextResponse.json({ doc: docInfo, entries: cheatDocEntries(doc) });
    }

    getCheatDb();
    return NextResponse.json({
      meta: cheatMeta(),
      docs: cheatDocs(),
      quick: cheatQuick(),
    });
  } catch (e) {
    return NextResponse.json({ error: 'Не удалось загрузить шпаргалку' }, { status: 500 });
  }
}
