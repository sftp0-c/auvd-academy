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
  const stats = db.questionStats || {};
  return NextResponse.json({
    exams: (db.exams || []).map(e => ({
      spec: { ...e.spec, timeLimitMin: Number(e.spec.timeLimitMin) || 0 },
      questions: e.questions.map(q => {
        const st = stats[q.id] || { asked: 0, wrong: 0 };
        return {
          id: q.id,
          text: q.text,
          options: q.options,
          answer: q.answer,
          explanation: q.explanation || '',
          stats: {
            asked: st.asked || 0,
            wrong: st.wrong || 0,
            wrongPct: st.asked ? Math.round((st.wrong / st.asked) * 100) : 0,
          },
        };
      }),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
