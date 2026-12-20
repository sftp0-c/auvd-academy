import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';

const ATTEMPT_LIMIT = 3;
const RETRY_DELAY = 60 * 60 * 1000;

function stateKey(userId, examId) {
  return `${userId}:${examId}`;
}

function getState(db, userId, examId) {
  db.examState = db.examState || {};
  const key = stateKey(userId, examId);
  if (!db.examState[key]) db.examState[key] = { attempts: 0, nextAt: 0, passed: false, lastAt: 0 };
  return db.examState[key];
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Создаёт персональную версию экзамена: вопросы и варианты в случайном порядке. */
function makeAttempt(db, userId, exam) {
  const qOrder = shuffle(exam.questions.map(q => q.id));
  const optionMaps = {};
  const answerKey = {};
  for (const q of exam.questions) {
    const idx = shuffle(q.options.map((_, i) => i));
    optionMaps[q.id] = idx;
    answerKey[q.id] = idx.indexOf(q.answer);
  }
  const session = { qOrder, optionMaps, answerKey, createdAt: Date.now() };
  db.attemptSessions = db.attemptSessions || {};
  db.attemptSessions[`${userId}:${exam.spec.id}`] = session;
  return session;
}

function getAttemptSession(db, userId, examId) {
  return (db.attemptSessions || {})[`${userId}:${examId}`] || null;
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!user.characterName || !user.staticId) {
    return NextResponse.json({ error: 'Сначала заполните профиль персонажа' }, { status: 400 });
  }

  const examId = request.nextUrl.searchParams.get('id');
  const mode = request.nextUrl.searchParams.get('mode');
  const exam = (db.exams || []).find(e => e.spec.id === examId);
  if (!exam) return NextResponse.json({ error: 'Экзамен не найден' }, { status: 404 });

  const state = getState(db, user.id, examId);
  const now = Date.now();
  const blocked = state.passed ? false : state.attempts >= ATTEMPT_LIMIT || (state.nextAt > now && !state.passed);

  // Training mode: random subset, shuffled options, no answers sent to client
  if (mode === 'train') {
    const count = Math.min(Math.max(Number(request.nextUrl.searchParams.get('count')) || 10, 3), exam.questions.length);
    const picked = shuffle(exam.questions).slice(0, count);
    const withAnswers = picked.map(q => {
      const idx = shuffle(q.options.map((_, i) => i));
      return { id: q.id, text: q.text, options: idx.map(i => q.options[i]), answer: idx.indexOf(q.answer) };
    });
    return NextResponse.json({
      spec: exam.spec,
      mode: 'train',
      questions: withAnswers.map(q => ({ id: q.id, text: q.text, options: q.options })),
      answerKey: Object.fromEntries(withAnswers.map(q => [q.id, q.answer])),
      total: exam.questions.length,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  // Real exam: индивидуальная версия для пользователя (вопросы и варианты перемешаны)
  const session = makeAttempt(db, user.id, exam);
  saveDb(db);

  const byId = Object.fromEntries(exam.questions.map(q => [q.id, q]));
  const questions = session.qOrder
    .map(id => byId[id])
    .filter(Boolean)
    .map(q => ({
      id: q.id,
      text: q.text,
      options: session.optionMaps[q.id].map(i => q.options[i]),
    }));

  return NextResponse.json({
    spec: exam.spec,
    questions,
    attempts: state.attempts,
    nextAt: state.nextAt,
    blocked: blocked || state.passed ? false : blocked,
    passed: state.passed,
    attemptsLeft: Math.max(0, ATTEMPT_LIMIT - state.attempts),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!user.characterName || !user.staticId) {
    return NextResponse.json({ error: 'Сначала заполните профиль персонажа' }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 });
  }

  const exam = (db.exams || []).find(e => e.spec.id === body.examId);
  if (!exam) return NextResponse.json({ error: 'Экзамен не найден' }, { status: 404 });

  /* ---------- TRAINING ---------- */
  if (body.mode === 'train') {
    const answers = body.answers || {};
    const answerKey = body.answerKey || {};
    const mistakes = [];
    const review = [];
    let score = 0;
    for (const q of exam.questions) {
      if (!(q.id in answers)) continue;
      const given = Number(answers[q.id]);
      const correct = q.id in answerKey ? Number(answerKey[q.id]) : q.answer;
      const ok = given === correct;
      if (ok) score += 1;
      else mistakes.push({ questionId: q.id, explanation: q.explanation || '' });
      review.push({ questionId: q.id, question: q.text, correct: ok, explanation: q.explanation || '' });
    }
    const total = review.length;
    return NextResponse.json({ ok: true, mode: 'train', score, total, mistakes, review });
  }

  /* ---------- REAL EXAM ---------- */
  const state = getState(db, user.id, body.examId);
  const now = Date.now();

  if (state.passed) {
    return NextResponse.json({ error: 'Экзамен уже сдан' }, { status: 409 });
  }
  if (state.attempts >= ATTEMPT_LIMIT) {
    return NextResponse.json({ error: 'Лимит трёх попыток исчерпан. За дополнительным допуском обратитесь к руководству.' }, { status: 403 });
  }
  if (state.nextAt > now) {
    return NextResponse.json({ error: `Следующая попытка не раньше ${new Date(state.nextAt).toLocaleString('ru-RU')}` }, { status: 429 });
  }

  const answers = body.answers || {};
  const mistakes = [];
  let score = 0;
  const session = getAttemptSession(db, user.id, body.examId);

  for (const q of exam.questions) {
    const given = Number(answers[q.id]);
    // Если у пользователя была персональная версия — правильный ответ берём из неё
    const correct = session && q.id in (session.answerKey || {}) ? Number(session.answerKey[q.id]) : q.answer;
    if (Number.isInteger(given) && given === correct) {
      score += 1;
    } else {
      mistakes.push({ questionId: q.id, explanation: q.explanation || '' });
    }
  }

  const maxScore = exam.questions.length;
  const minScore = exam.spec.minScore;
  const passed = score >= minScore;

  state.attempts += 1;
  state.lastAt = now;
  if (passed) {
    state.passed = true;
    state.nextAt = 0;
  } else {
    state.nextAt = state.attempts >= ATTEMPT_LIMIT ? 0 : now + RETRY_DELAY;
  }

  // Новая попытка = новая перемешанная версия
  if (db.attemptSessions) delete db.attemptSessions[`${user.id}:${body.examId}`];

  db.results.push({
    id: uid(),
    memberId: user.id,
    examTitle: exam.spec.title,
    score,
    maxScore,
    status: passed ? 'passed' : 'failed',
    source: 'academy-exam',
    createdAt: now,
  });
  db.notifications = db.notifications || [];
  db.notifications.push({
    id: uid(), userId: user.id,
    title: passed ? 'Экзамен сдан' : 'Экзамен не сдан',
    text: `${exam.spec.title}: ${score}/${maxScore}. ${passed ? 'Зачёт.' : `Порог ${minScore}. Попытка ${state.attempts} из ${ATTEMPT_LIMIT}.`}`,
    link: '', read: false, createdAt: now,
  });
  if (db.notifications.length > 1000) db.notifications = db.notifications.slice(-1000);
  saveDb(db);

  return NextResponse.json({
    ok: true,
    score,
    maxScore,
    passed,
    minScore,
    mistakes,
    attempts: state.attempts,
    attemptsLeft: Math.max(0, ATTEMPT_LIMIT - state.attempts),
  });
}
