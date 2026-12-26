import { NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/store';
import { getSessionUser, publicMember, uid } from '@/lib/auth';
import { isStaff, isAdmin } from '@/lib/roles';
import { can } from '@/lib/permissions';
import { audit, notify } from '@/lib/audit';

function ok(message = 'Сохранено', extra = {}) { return NextResponse.json({ ok: true, message, ...extra }); }
function err(error, status = 400) { return NextResponse.json({ error }, { status }); }
function str(v, max = 1000) { return String(v ?? '').slice(0, max); }

const AUDIENCES = ['all', 'cadet', 'cadet1', 'cadet2', 'instructor', 'leadership'];

function canManagePolls(user, db) {
  return isStaff(user.role) || can(user.role, 'content:edit', db) || can(user.role, 'events:edit', db);
}

function audienceMatch(role, audience) {
  if (audience === 'all' || !audience) return true;
  if (audience === 'cadet') return ['cadet', 'cadet1', 'cadet2'].includes(role);
  return role === audience;
}

function pollWithVotes(db, poll, user) {
  const votes = (db.pollVotes || []).filter(v => v.pollId === poll.id);
  const staff = isStaff(user?.role) || isAdmin(user?.role);
  const now = Date.now();
  const closed = poll.closed || (poll.endsAt && poll.endsAt < now);
  const counts = {};
  for (const v of votes) for (const oid of v.optionIds || []) counts[oid] = (counts[oid] || 0) + 1;
  const totalVotes = Object.values(counts).reduce((s, n) => s + n, 0);
  const my = votes.find(v => v.userId === user?.id);
  const showResults = staff || poll.showResults !== false || Boolean(my?.optionIds?.length) || closed;
  return {
    id: poll.id,
    title: poll.title,
    description: poll.description || '',
    multi: Boolean(poll.multi),
    anonymous: Boolean(poll.anonymous),
    showResults: poll.showResults !== false,
    audience: poll.audience || 'all',
    endsAt: poll.endsAt || 0,
    closed: Boolean(closed),
    active: !closed,
    createdAt: poll.createdAt || 0,
    authorName: poll.authorName || '',
    authorId: poll.authorId || '',
    votersCount: votes.length,
    totalVotes,
    optionsCount: (poll.options || []).length,
    myOptionIds: my?.optionIds || [],
    options: (poll.options || []).map(o => ({
      id: o.id, text: o.text,
      votes: showResults ? (counts[o.id] || 0) : 0,
    })),
  };
}

function pollDetail(db, poll, user) {
  const base = pollWithVotes(db, poll, user);
  const staff = isStaff(user?.role);
  if (!staff || poll.anonymous) return base;
  const usersMap = new Map((db.users || []).map(u => [u.id, u]));
  const optText = new Map((poll.options || []).map(o => [o.id, o.text]));
  base.voters = (db.pollVotes || [])
    .filter(v => v.pollId === poll.id)
    .map(v => {
      const u = usersMap.get(v.userId);
      return {
        userId: v.userId,
        name: u?.characterName || u?.name || u?.login || 'Сотрудник',
        at: v.createdAt || 0,
        optionTexts: (v.optionIds || []).map(id => optText.get(id) || '—'),
      };
    })
    .sort((a, b) => b.at - a.at);
  return base;
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const staff = isStaff(user.role);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');

  const visible = (db.polls || []).filter(p => staff || (p.published !== false && audienceMatch(user.role, p.audience)));

  if (id) {
    const poll = visible.find(p => p.id === id);
    if (!poll) return err('Опрос не найден', 404);
    return NextResponse.json({ poll: pollDetail(db, poll, user), staff, canCreate: canManagePolls(user, db) }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const polls = visible
    .map(p => pollWithVotes(db, p, user))
    .sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));

  return NextResponse.json({
    polls,
    staff,
    canCreate: canManagePolls(user, db),
    audienceLabels: AUDIENCES,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return err('Войдите в личный кабинет', 401);
  const staff = isStaff(user.role);
  const manage = canManagePolls(user, db);

  let body;
  try { body = await request.json(); } catch { return err('Некорректный запрос'); }
  const action = body.action;

  if (action === 'poll:save') {
    if (!manage) return err('Недостаточно прав', 403);
    const title = str(body.title, 200).trim();
    const description = str(body.description, 1500).trim();
    const rawOptions = Array.isArray(body.options) ? body.options.map(o => str(o, 200).trim()).filter(Boolean) : [];
    if (!title) return err('Укажите вопрос опроса');
    if (rawOptions.length < 2) return err('Нужно минимум 2 варианта ответа');
    const audience = AUDIENCES.includes(body.audience) ? body.audience : 'all';
    const endsAt = Number(body.endsAt) || 0;
    const data = {
      title, description, audience, multi: Boolean(body.multi), anonymous: Boolean(body.anonymous),
      showResults: body.showResults !== false, endsAt: endsAt > 0 ? endsAt : 0,
    };

    if (body.id) {
      const poll = (db.polls || []).find(p => p.id === body.id);
      if (!poll) return err('Опрос не найден', 404);
      // сохраняем id вариантов при переименовании, чтобы не потерять голоса
      const oldOpts = poll.options || [];
      const nextOpts = rawOptions.map((text, i) => {
        const same = oldOpts.find(o => o.id === body.optionIds?.[i]) || oldOpts.find(o => o.text === text);
        return { id: same?.id || 'po-' + uid().slice(0, 8), text };
      });
      Object.assign(poll, data, { options: nextOpts, updatedAt: Date.now() });
      // голоса за удалённые варианты убираем
      const valid = new Set(nextOpts.map(o => o.id));
      db.pollVotes = (db.pollVotes || []).map(v => v.pollId === poll.id ? { ...v, optionIds: (v.optionIds || []).filter(id => valid.has(id)) } : v).filter(v => v.pollId !== poll.id || (v.optionIds || []).length > 0);
      audit(db, user, 'poll:edit', title);
      saveDb(db);
      return ok('Опрос обновлён', { id: poll.id });
    }

    const poll = {
      id: 'poll-' + uid().slice(0, 8),
      ...data,
      options: rawOptions.map(text => ({ id: 'po-' + uid().slice(0, 8), text })),
      authorId: user.id,
      authorName: user.characterName || user.name || user.login || '',
      published: true,
      closed: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    db.polls = db.polls || [];
    db.polls.push(poll);
    // уведомляем целевую аудиторию
    const targets = (db.users || []).filter(u => !u.archived && u.id !== user.id && audienceMatch(u.role, audience));
    for (const u of targets) notify(db, u.id, 'Новый опрос', `${title} — пройдите голосование в разделе «Опросы».`, 'polls:' + poll.id);
    audit(db, user, 'poll:create', title);
    saveDb(db);
    return ok('Опрос опубликован', { id: poll.id });
  }

  if (action === 'poll:delete') {
    if (!manage) return err('Недостаточно прав', 403);
    const idx = (db.polls || []).findIndex(p => p.id === body.id);
    if (idx < 0) return err('Опрос не найден', 404);
    const [poll] = db.polls.splice(idx, 1);
    db.pollVotes = (db.pollVotes || []).filter(v => v.pollId !== poll.id);
    audit(db, user, 'poll:delete', poll.title);
    saveDb(db);
    return ok('Опрос удалён');
  }

  if (action === 'poll:close') {
    if (!manage) return err('Недостаточно прав', 403);
    const poll = (db.polls || []).find(p => p.id === body.id);
    if (!poll) return err('Опрос не найден', 404);
    poll.closed = true;
    poll.updatedAt = Date.now();
    audit(db, user, 'poll:close', poll.title);
    saveDb(db);
    return ok('Опрос завершён');
  }

  if (action === 'poll:vote') {
    const poll = (db.polls || []).find(p => p.id === body.id);
    if (!poll || poll.published === false || !audienceMatch(user.role, poll.audience)) return err('Опрос не найден', 404);
    if (poll.closed || (poll.endsAt && poll.endsAt < Date.now())) return err('Опрос уже завершён');
    const valid = new Set((poll.options || []).map(o => o.id));
    let ids = Array.isArray(body.optionIds) ? body.optionIds.map(String).filter(id => valid.has(id)) : [];
    if (!poll.multi) ids = ids.slice(0, 1);
    if (!ids.length) return err('Выберите вариант ответа');
    db.pollVotes = db.pollVotes || [];
    const existing = db.pollVotes.find(v => v.pollId === poll.id && v.userId === user.id);
    if (existing) {
      existing.optionIds = ids;
      existing.updatedAt = Date.now();
    } else {
      db.pollVotes.push({ id: uid(), pollId: poll.id, userId: user.id, optionIds: ids, createdAt: Date.now(), updatedAt: Date.now() });
    }
    audit(db, user, 'poll:vote', poll.title);
    saveDb(db);
    return NextResponse.json({ ok: true, message: 'Голос учтён', poll: pollDetail(db, poll, user) });
  }

  return err('Неизвестное действие');
}
