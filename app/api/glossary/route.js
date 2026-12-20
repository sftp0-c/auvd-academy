import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { can } from '@/lib/permissions';

export async function GET(request) {
  const db = getDb();
  const user = getSessionUser(db, request);
  if (!user) return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
  if (!can(user.role, 'glossary:edit', db) && user.role !== 'admin') {
    return NextResponse.json({ error: 'Недостаточно прав' }, { status: 403 });
  }
  return NextResponse.json({ glossary: db.glossary || [] }, { headers: { 'Cache-Control': 'no-store' } });
}
