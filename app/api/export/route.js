import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { isAdmin, ROLE_LABELS, STATUS_LABELS, RESULT_LABELS } from '@/lib/access';

function csvCell(v) {
  let s = String(v ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[;"]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(';')];
  for (const row of rows) lines.push(row.map(csvCell).join(';'));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function fmtTs(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!isAdmin(user.role) && user.role !== 'leadership') {
    return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
  }

  const what = request.nextUrl.searchParams.get('what') || 'members';
  const usersById = new Map((db.users || []).map(u => [u.id, u]));
  const dateTag = new Date().toISOString().slice(0, 10);
  let csv = '';
  let filename = `auvd-${what}-${dateTag}.csv`;

  if (what === 'members') {
    const rows = (db.users || []).map(u => [
      u.characterName || u.name || '',
      u.login || '',
      u.staticId || '',
      ROLE_LABELS[u.role] || u.role,
      u.rank || '',
      u.department || '',
      u.archived ? 'Архив' : 'Активен',
      fmtTs(u.createdAt),
      fmtTs(u.lastActiveAt),
    ]);
    csv = toCsv(['Имя персонажа', 'Логин', 'Статик', 'Роль', 'Звание', 'Отдел', 'Статус', 'Регистрация', 'Активность'], rows);
  } else if (what === 'results') {
    const rows = [...(db.results || [])].reverse().map(r => {
      const u = usersById.get(r.memberId);
      const pct = Math.round(((Number(r.score) || 0) / Math.max(1, Number(r.maxScore) || 1)) * 100);
      return [
        fmtTs(r.createdAt),
        u?.characterName || u?.name || 'Участник',
        u?.staticId || '',
        r.examTitle || '',
        r.score ?? 0,
        r.maxScore ?? 0,
        `${pct}%`,
        RESULT_LABELS[r.status] || r.status || '',
        r.durationSec || '',
        r.timedOut ? 'Да' : '',
        r.source || '',
      ];
    });
    csv = toCsv(['Дата', 'Сотрудник', 'Статик', 'Экзамен', 'Баллы', 'Макс', 'Процент', 'Статус', 'Длительность (с)', 'Тайм-аут', 'Источник'], rows);
  } else if (what === 'ranks') {
    const rows = [...(db.rankEntries || [])].reverse().map(e => [
      e.date || fmtTs(e.createdAt),
      e.memberName || '',
      e.activityTitle || '',
      e.whoAccepted || '',
      e.whoFrom || '',
      e.count ?? 1,
      e.points ?? 0,
      e.notes || '',
    ]);
    csv = toCsv(['Дата', 'Сотрудник', 'Деятельность', 'Кто принимал', 'У кого принимал', 'Кол-во', 'Баллы', 'Примечания'], rows);
  } else if (what === 'applications') {
    const rows = [...(db.applications || [])].reverse().map(a => {
      const u = usersById.get(a.memberId);
      return [
        a.ticketNumber || '',
        fmtTs(a.createdAt),
        u?.characterName || a.memberName || '',
        u?.staticId || '',
        a.course || '',
        STATUS_LABELS[a.status] || a.status || '',
        a.assignedName || '',
        a.medium || '',
        fmtTs(a.scheduledAt),
        (a.messages || []).filter(m => m.kind !== 'system' && !m.internal).length,
      ];
    });
    csv = toCsv(['Тикет #', 'Создан', 'Курсант', 'Статик', 'Курс', 'Статус', 'Ответственный', 'Связь', 'Назначено', 'Сообщений'], rows);
  } else {
    return NextResponse.json({ error: 'Неизвестный тип экспорта' }, { status: 400 });
  }

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
