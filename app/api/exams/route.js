import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, uid } from '@/lib/auth';
import { canSee } from '@/lib/roles';

const DEFAULT_ATTEMPT_LIMIT = 3;
const DEFAULT_RETRY_DELAY_MIN = 60;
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

function correctIndexes(q) {
  if (Array.isArray(q.answers) && q.answers.length) return q.answers.map(Number).filter(Number.isInteger);
  return [Number(q.answer) || 0];
}
function isMulti(q) { return Boolean(q.multi) || correctIndexes(q).length > 1; }
function normGiven(v) {
  if (Array.isArray(v)) return v.map(Number).filter(Number.isInteger);
  if (v === null || v === undefined || v === '') return [];
  const n = Number(v);
  return Number.isInteger(n) ? [n] : [];
}
function sameSet(a, b) {
  const sa = [...new Set(a)].sort((x, y) => x - y).join(',');
  const sb = [...new Set(b)].sort((x, y) => x - y).join(',');
  return sa === sb;
}
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function examSettings(exam) {
  const spec = exam.spec || {};
  const total = (exam.questions || []).length;
  const rawCount = Number(spec.questionCount) || 0;
  const questionCount = rawCount > 0 ? Math.min(rawCount, total) : total;
  const attemptLimit = Math.max(1, Math.min(20, Math.round(Number(spec.attemptLimit) || DEFAULT_ATTEMPT_LIMIT)));
  const retryMin = Number.isFinite(Number(spec.retryDelayMin)) ? Math.max(0, Math.min(24 * 60, Math.round(Number(spec.retryDelayMin)))) : DEFAULT_RETRY_DELAY_MIN;
  const retryDelay = retryMin * 60 * 1000;
  const timeLimitMin = Math.max(0, Math.round(Number(spec.timeLimitMin) || 0));
  const questionTimeSec = Math.max(0, Math.min(600, Math.round(Number(spec.questionTimeSec) || 0)));
  const passPercent = Math.max(0, Math.min(100, Math.round(Number(spec.passPercent) || 0)));
  // порог: если задан процент — считаем от количества вопросов в билете; иначе — minScore (старое поведение)
  const minScore = passPercent > 0
    ? Math.max(1, Math.ceil((questionCount * passPercent) / 100))
    : Math.max(0, Math.min(questionCount, Math.round(Number(spec.minScore) || 0)));
  return { total, questionCount, attemptLimit, retryDelay, retryMin, timeLimitMin, questionTimeSec, passPercent, minScore };
}

function makeAttempt(db, userId, exam, cfg) {
  const pool = exam.questions.map(q => q.id);
  const picked = shuffle(pool).slice(0, Math.max(1, Math.min(cfg.questionCount, pool.length)));
  const optionMaps = {};
  const answerKey = {};
  const byId = Object.fromEntries(exam.questions.map(q => [q.id, q]));
  for (const id of picked) {
    const q = byId[id];
    if (!q) continue;
    const idx = shuffle(q.options.map((_, i) => i));
    optionMaps[id] = idx;
    answerKey[id] = correctIndexes(q).map(orig => idx.indexOf(orig)).filter(i => i >= 0);
  }
  const session = { id: uid(), qOrder: picked, optionMaps, answerKey, createdAt: Date.now(), questionCount: picked.length, multi: {} };
  for (const id of picked) { const q = byId[id]; if (q) session.multi[id] = isMulti(q); }
  db.attemptSessions = db.attemptSessions || {};
  db.attemptSessions[stateKey(userId, exam.spec.id)] = session;
  return session;
}

function getValidAttemptSession(db, userId, exam, now, cfg) {
  const session = (db.attemptSessions || {})[stateKey(userId, exam.spec.id)];
  if (!session) return null;
  const maxAge = cfg.timeLimitMin > 0 ? cfg.timeLimitMin * 60_000 + 60_000 : SESSION_MAX_AGE_MS;
  if (now - (session.createdAt || 0) > maxAge) return null;
  const examIds = new Set(exam.questions.map(q => q.id));
  if (!Array.isArray(session.qOrder) || !session.qOrder.length) return null;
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
  const card = (db.content || []).find(c => c.id === examId || (c.type === 'exam' && c.url === examId));
  if (card && card.published !== false && !canSee(user.role, card.access) && user.role !== 'admin') {
    return NextResponse.json({ error: 'Этот экзамен недоступен для вашей роли' }, { status: 403 });
  }

  const now = Date.now();
  const cfg = examSettings(exam);

  if (mode === 'train') {
    const poolSize = exam.questions.length;
    const reqCount = Number(request.nextUrl.searchParams.get('count')) || 10;
    const count = Math.max(1, Math.min(reqCount, poolSize));
    const picked = shuffle(exam.questions).slice(0, count);
    const optionMaps = {};
    const answerKey = {};
    const questions = picked.map(q => {
      const idx = shuffle(q.options.map((_, i) => i));
      optionMaps[q.id] = idx;
      answerKey[q.id] = idx.indexOf(q.answer);
      return { id: q.id, text: q.text, options: idx.map(i => q.options[i]), multi: isMulti(q), image: q.image || '' };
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
      spec: { ...exam.spec, minScore: cfg.minScore, questionCount: poolSize },
      mode: 'train',
      trainId,
      questions,
      total: poolSize,
      poolSize,
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const state = getState(db, user.id, examId);
  const attemptLimit = cfg.attemptLimit + (Number(state.extraAttempts) || 0);
  const blocked = state.passed ? false : (state.attempts >= attemptLimit || state.nextAt > now);
  const attemptsLeft = Math.max(0, attemptLimit - state.attempts);
  const baseInfo = {
    spec: { ...exam.spec, minScore: cfg.minScore, questionCount: cfg.questionCount, attemptLimit: cfg.attemptLimit, retryDelayMin: cfg.retryMin, passPercent: cfg.passPercent },
    minScore: cfg.minScore,
    attempts: state.attempts,
    attemptLimit,
    nextAt: state.nextAt,
    blocked,
    passed: state.passed,
    attemptsLeft,
    timeLimitMin: cfg.timeLimitMin,
    questionCount: cfg.questionCount,
    poolSize: cfg.total,
    passPercent: cfg.passPercent,
    retryDelayMin: cfg.retryMin,
    questionTimeSec: cfg.questionTimeSec,
    serverNow: now,
  };

  if (blocked) {
    return NextResponse.json({ ...baseInfo, questions: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }

  let session = getValidAttemptSession(db, user.id, exam, now, cfg);
  if (!session) {
    session = makeAttempt(db, user.id, exam, cfg);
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
      multi: isMulti(q),
      image: q.image || '',
    }));

  return NextResponse.json({
    ...baseInfo,
    questions,
    attemptId: session.id || String(session.createdAt),
    attemptCreatedAt: session.createdAt,
    expiresAt: cfg.timeLimitMin > 0 ? session.createdAt + cfg.timeLimitMin * 60_000 : 0,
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
  const cfg = examSettings(exam);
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
      const rawKey = tSession.answerKey[qid];
      const keyIdx = Array.isArray(rawKey) ? rawKey.map(Number) : [Number(rawKey)];
      const given = normGiven(answers[qid]);
      const ok = given.length > 0 && sameSet(given, keyIdx);
      const givenText = given.length ? given.map(i => rendered[i] ?? '—').join(', ') : 'Не выбран';
      const correctText = keyIdx.map(i => rendered[i] ?? '').join(', ');
      if (ok) score += 1;
      else mistakes.push({ questionId: q.id, question: q.text, givenText, correctText, explanation: q.explanation || '' });
      review.push({ questionId: q.id, question: q.text, correct: ok, givenText, correctText, explanation: q.explanation || '' });
    }
    delete db.trainSessions[trainId];
    saveDb(db);
    return NextResponse.json({ ok: true, mode: 'train', score, total: review.length, mistakes, review });
  }

  const state = getState(db, user.id, body.examId);
  const attemptLimit = cfg.attemptLimit + (Number(state.extraAttempts) || 0);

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
  const durationSec = session ? Math.max(0, Math.round((now - (session.createdAt || now)) / 1000)) : 0;
  const timedOut = Boolean(body.timedOut || (session && cfg.timeLimitMin > 0 && durationSec > cfg.timeLimitMin * 60 + 30));

  // вопросы билета: если сессия есть — только выданные вопросы, иначе (ручной вызов) — весь пул
  const examById = new Map(exam.questions.map(q => [q.id, q]));
  const ticketIds = session && Array.isArray(session.qOrder) && session.qOrder.length
    ? session.qOrder.filter(id => examById.has(id))
    : exam.questions.map(q => q.id);
  const ticketQuestions = ticketIds.map(id => examById.get(id));

  const mistakes = [];
  let score = 0;
  db.questionStats = db.questionStats || {};

  for (const q of ticketQuestions) {
    const optMap = session?.optionMaps?.[q.id] || q.options.map((_, i) => i);
    const rendered = optMap.map(i => q.options[i]);
    let keyIdx;
    if (session && q.id in (session.answerKey || {})) {
      const rawKey = session.answerKey[q.id];
      keyIdx = Array.isArray(rawKey) ? rawKey.map(Number) : [Number(rawKey)];
    } else {
      keyIdx = correctIndexes(q);
    }
    const given = normGiven(answers[q.id]);
    const ok = given.length > 0 && sameSet(given, keyIdx);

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
        givenText: given.length ? given.map(i => rendered[i] ?? '—').join(', ') : 'Не выбран',
        correctText: keyIdx.map(i => rendered[i] ?? '').join(', '),
        explanation: q.explanation || '',
      });
    }
  }

  const maxScore = ticketQuestions.length;
  const minScore = cfg.minScore;
  const passed = score >= minScore;

  state.attempts += 1;
  state.lastAt = now;
  if (passed) {
    state.passed = true;
    state.nextAt = 0;
  } else {
    state.nextAt = state.attempts >= attemptLimit ? 0 : now + cfg.retryDelay;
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
    nextAt: state.nextAt,
    retryDelayMin: cfg.retryMin,
  });
}
