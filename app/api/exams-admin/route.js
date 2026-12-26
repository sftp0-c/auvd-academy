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
    exams: (db.exams || []).map(e => {
      const total = e.questions.length;
      const qc = Number(e.spec.questionCount) || 0;
      const effCount = qc > 0 ? Math.min(qc, total) : total;
      const passPercent = Math.max(0, Math.round(Number(e.spec.passPercent) || 0));
      const effMin = passPercent > 0
        ? Math.max(1, Math.ceil((effCount * passPercent) / 100))
        : Math.max(0, Math.min(effCount, Math.round(Number(e.spec.minScore) || 0)));
      const card = (db.content || []).find(c => c.id === e.spec.id || (c.type === 'exam' && c.url === e.spec.id));
      return {
      spec: {
        ...e.spec,
        timeLimitMin: Number(e.spec.timeLimitMin) || 0,
        questionCount: effCount,
        questionCountRaw: qc,
        minScore: effMin,
        attemptLimit: Math.max(1, Math.round(Number(e.spec.attemptLimit) || 3)),
        retryDelayMin: Number.isFinite(Number(e.spec.retryDelayMin)) ? Number(e.spec.retryDelayMin) : 60,
        passPercent,
        questionTimeSec: Math.max(0, Math.round(Number(e.spec.questionTimeSec) || 0)),
        topics: Array.isArray(e.spec.topics) ? e.spec.topics : [],
        access: card?.access || 'cadet',
        published: card ? card.published !== false : true,
        description: card?.description || '',
        hasCard: Boolean(card),
      },
      poolSize: total,
      questions: e.questions.map(q => {
        const st = stats[q.id] || { asked: 0, wrong: 0 };
        return {
          id: q.id,
          text: q.text,
          options: q.options,
          answer: q.answer,
          answers: Array.isArray(q.answers) && q.answers.length ? q.answers : [Number(q.answer) || 0],
          multi: Boolean(q.multi),
          image: q.image || '',
          topic: q.topic || '',
          explanation: q.explanation || '',
          stats: {
            asked: st.asked || 0,
            wrong: st.wrong || 0,
            wrongPct: st.asked ? Math.round((st.wrong / st.asked) * 100) : 0,
          },
        };
      }),
      };
    }),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
