import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';

const ATTEMPT_LIMIT = 3;
const RETRY_DELAY = 60 * 60 * 1000;
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TRAIN_TTL_MS = 2 * 60 * 60 * 1000;

function stateKey(userId, examId) {
  return `${userId}:${examId}`;
}

function getState(db, userId, examId) {
  db.examState = db.examState || {};
  const key = stateKey(userId, examId);
  if (!db.examState[key]) {
    db.examState[key] = { attempts: 0, extraAttempts: 0, nextAt: 0, passed: false, lastAt: 0 };
  }
  if (typeof db.examState[key].extraAttempts !== 'number') db.examState[key].extraAttempts = 0;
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

function makeAttempt(db, userId, exam) {
  const qOrder = shuffle(exam.questions.map(q => q.id));
  const optionMaps = {};
  const answerKey = {};
  for (const q of exam.questions) {
    const idx = shuffle(q.options.map((_, i) => i));
    optionMaps[q.id] = idx;
    answerKey[q.id] = idx.indexOf(q.answer);
  }
  const session = { id: uid(), qOrder, optionMaps, answerKey, createdAt: Date.now() };
  db.attemptSessions = db.attemptSessions || {};
  db.attemptSessions[stateKey(userId, exam.spec.id)] = session;
  return session;
}

function getValidAttemptSession(db, userId, exam, now) {
  const session = (db.attemptSessions || {})[stateKey(userId, exam.spec.id)];
  if (!session) return null;
  const timeLimitMin = Number(exam.spec.timeLimitMin) || 0;
  const maxAge = timeLimitMin > 0 ? timeLimitMin * 60_000 + 60_000 : SESSION_MAX_AGE_MS;
  if (now - (session.createdAt || 0) > maxAge) return null;
  const examIds = new Set(exam.questions.map(q => q.id));
  if (!Array.isArray(session.qOrder) || session.qOrder.length !== examIds.size) return null;
  for (const id of session.qOrder) {
    if (!examIds.has(id)) return null;
  }
  return session;
}

function pruneTrainSessions(db, now) {
  const map = (db.trainSessions = db.trainSessions || {});
  const entries = Object.entries(map).filter(([, s]) => now - (s?.createdAt || 0) < TRAIN_TTL_MS);
  entries.sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  db.trainSessions = Object.fromEntries(entries.slice(0, 150));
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

  const now = Date.now();

  if (mode === 'train') {
    const count = Math.min(Math.max(Number(request.nextUrl.searchParams.get('count')) || 10, 3), exam.questions.length);
    const picked = shuffle(exam.questions).slice(0, count);
    const optionMaps = {};
    const answerKey = {};
    const questions = picked.map(q => {
      const idx = shuffle(q.options.map((_, i) => i));
      optionMaps[q.id] = idx;
      answerKey[q.id] = idx.indexOf(q.answer);
      return { id: q.id, text: q.text, options: idx.map(i => q.options[i]) };
    });
    pruneTrainSessions(db, now);
    const trainId = uid();
    db.trainSessions[trainId] = {
      userId: user.id,
      examId,
      optionMaps,
      answerKey,
      questionIds: picked.map(q => q.id),
      createdAt: now,
    };
    saveDb(db);
    return NextResponse.json({
      spec: exam.spec,
      mode: 'train',
      trainId,
      questions,
      total: exam.questions.length,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const state = getState(db, user.id, examId);
  const attemptLimit = ATTEMPT_LIMIT + (Number(state.extraAttempts) || 0);
  const blocked = state.passed ? false : (state.attempts >= attemptLimit || state.nextAt > now);
  const attemptsLeft = Math.max(0, attemptLimit - state.attempts);
  const timeLimitMin = Number(exam.spec.timeLimitMin) || 0;

  if (blocked) {
    return NextResponse.json({
      spec: exam.spec,
      questions: [],
      attempts: state.attempts,
      attemptLimit,
      nextAt: state.nextAt,
      blocked: true,
      passed: state.passed,
      attemptsLeft,
      timeLimitMin,
      serverNow: now,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  let session = getValidAttemptSession(db, user.id, exam, now);
  if (!session) {
    session = makeAttempt(db, user.id, exam);
    saveDb(db);
  }

  const byId = Object.fromEntries(exam.questions.map(q => [q.id, q]));
  const questions = session.qOrder
    .map(id => byId[id])
    .filter(Boolean)
    .map(q => ({
      id: q.id,
      text: q.text,
      options: (session.optionMaps[q.id] || q.options.map((_, i) => i)).map(i => q.options[i]),
    }));

  return NextResponse.json({
    spec: exam.spec,
    questions,
    attempts: state.attempts,
    attemptLimit,
    nextAt: state.nextAt,
    blocked: false,
    passed: state.passed,
    attemptsLeft,
    timeLimitMin,
    attemptId: session.id || String(session.createdAt),
    attemptCreatedAt: session.createdAt,
    expiresAt: timeLimitMin > 0 ? session.createdAt + timeLimitMin * 60_000 : 0,
    serverNow: now,
  }, { headers: { 'Cache-Control': 'no-store' } });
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
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!user.characterName || !user.staticId) {
    return NextResponse.json({ error: 'Сначала заполните профиль персонажа' }, { status: 400 });
  }

  const exam = (db.exams || []).find(e => e.spec.id === body.examId);
  if (!exam) return NextResponse.json({ error: 'Экзамен не найден' }, { status: 404 });

  const now = Date.now();

  if (body.mode === 'train') {
    const trainId = String(body.trainId || '');
    const tSession = trainId && db.trainSessions ? db.trainSessions[trainId] : null;
    if (!tSession || tSession.userId !== user.id || tSession.examId !== body.examId) {
      return NextResponse.json({ error: 'Сессия тренировки устарела. Начните заново.' }, { status: 409 });
    }
    const answers = body.answers || {};
    const byId = Object.fromEntries(exam.questions.map(q => [q.id, q]));
    const mistakes = [];
    const review = [];
    let score = 0;
    for (const qid of tSession.questionIds || Object.keys(tSession.answerKey || {})) {
      const q = byId[qid];
      if (!q) continue;
      const optMap = tSession.optionMaps?.[qid] || q.options.map((_, i) => i);
      const rendered = optMap.map(i => q.options[i]);
      const correctIdx = Number(tSession.answerKey[qid]);
      const hasGiven = qid in answers && answers[qid] !== null && answers[qid] !== undefined;
      const givenIdx = hasGiven ? Number(answers[qid]) : -1;
      const ok = Number.isInteger(givenIdx) && givenIdx === correctIdx;
      const givenText = Number.isInteger(givenIdx) && rendered[givenIdx] !== undefined ? rendered[givenIdx] : 'Не выбран';
      const correctText = rendered[correctIdx] ?? '';
      if (ok) score += 1;
      else mistakes.push({ questionId: q.id, question: q.text, givenText, correctText, explanation: q.explanation || '' });
      review.push({ questionId: q.id, question: q.text, correct: ok, givenText, correctText, explanation: q.explanation || '' });
    }
    delete db.trainSessions[trainId];
    saveDb(db);
    return NextResponse.json({ ok: true, mode: 'train', score, total: review.length, mistakes, review });
  }

  const state = getState(db, user.id, body.examId);
  const attemptLimit = ATTEMPT_LIMIT + (Number(state.extraAttempts) || 0);

  if (state.passed) {
    return NextResponse.json({ error: 'Экзамен уже сдан' }, { status: 409 });
  }
  if (state.attempts >= attemptLimit) {
    return NextResponse.json({ error: `Лимит попыток (${attemptLimit}) исчерпан. За дополнительным допуском обратитесь к руководству.` }, { status: 403 });
  }
  if (state.nextAt > now) {
    return NextResponse.json({ error: `Следующая попытка не раньше ${new Date(state.nextAt).toLocaleString('ru-RU')}` }, { status: 429 });
  }

  const answers = body.answers || {};
  const session = (db.attemptSessions || {})[stateKey(user.id, body.examId)] || null;
  const timeLimitMin = Number(exam.spec.timeLimitMin) || 0;
  const durationSec = session ? Math.max(0, Math.round((now - (session.createdAt || now)) / 1000)) : 0;
  const timedOut = Boolean(body.timedOut || (session && timeLimitMin > 0 && durationSec > timeLimitMin * 60 + 30));

  const mistakes = [];
  let score = 0;
  db.questionStats = db.questionStats || {};

  for (const q of exam.questions) {
    const optMap = session?.optionMaps?.[q.id] || q.options.map((_, i) => i);
    const rendered = optMap.map(i => q.options[i]);
    const correctIdx = session && q.id in (session.answerKey || {}) ? Number(session.answerKey[q.id]) : q.answer;
    const hasGiven = q.id in answers && answers[q.id] !== null && answers[q.id] !== undefined;
    const givenIdx = hasGiven ? Number(answers[q.id]) : -1;
    const ok = Number.isInteger(givenIdx) && givenIdx === correctIdx;

    const st = (db.questionStats[q.id] = db.questionStats[q.id] || { examId: exam.spec.id, asked: 0, wrong: 0 });
    st.examId = exam.spec.id;
    st.asked += 1;
    if (!ok) st.wrong += 1;

    if (ok) {
      score += 1;
    } else {
      mistakes.push({
        questionId: q.id,
        question: q.text,
        givenText: Number.isInteger(givenIdx) && rendered[givenIdx] !== undefined ? rendered[givenIdx] : 'Не выбран',
        correctText: rendered[correctIdx] ?? '',
        explanation: q.explanation || '',
      });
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
    state.nextAt = state.attempts >= attemptLimit ? 0 : now + RETRY_DELAY;
  }

  if (db.attemptSessions) delete db.attemptSessions[stateKey(user.id, body.examId)];

  db.results.push({
    id: uid(),
    memberId: user.id,
    examId: exam.spec.id,
    examTitle: exam.spec.title,
    score,
    maxScore,
    status: passed ? 'passed' : 'failed',
    source: 'academy-exam',
    durationSec,
    timedOut,
    createdAt: now,
  });
  db.notifications = db.notifications || [];
  db.notifications.push({
    id: uid(),
    userId: user.id,
    title: passed ? 'Экзамен сдан' : 'Экзамен не сдан',
    text: `${exam.spec.title}: ${score}/${maxScore}. ${passed ? 'Зачёт.' : `Порог ${minScore}. Попытка ${state.attempts} из ${attemptLimit}.`}`,
    link: '',
    read: false,
    createdAt: now,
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
    durationSec,
    timedOut,
    attempts: state.attempts,
    attemptLimit,
    attemptsLeft: Math.max(0, attemptLimit - state.attempts),
  });
}
