import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { can } from '@/lib/permissions';

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!can(user.role, 'exams:edit', db) && user.role !== 'admin') {
    return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
  }
  return NextResponse.json({
    exams: (db.exams || []).map(e => ({
      spec: e.spec,
      questions: e.questions.map(q => ({ id: q.id, text: q.text, options: q.options, answer: q.answer, explanation: q.explanation || '' })),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
