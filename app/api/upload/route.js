import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOADS_DIR } from '@/lib/paths';
import { getDb } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { isStaff, can } from '@/lib/permissions';
import { checkRateLimit } from '@/lib/rateLimit';
import { detectMediaType } from '@/lib/uploads';
import { serverBasePath } from '@/lib/basePath';

const MAX = {
  image: 6 * 1024 * 1024,
  video: 40 * 1024 * 1024,
};

export async function POST(request) {
  try {
    const db = getDb();
    const user = getSessionUser(db, request);
    if (!user) {
      return NextResponse.json({ error: 'Войдите в личный кабинет' }, { status: 401 });
    }
    const allowed = isStaff(user.role) || can(user.role, 'reports:create', db) || can(user.role, 'content:edit', db);
    if (!allowed) {
      return NextResponse.json({ error: 'Недостаточно прав для загрузки файлов' }, { status: 403 });
    }

    const rl = checkRateLimit(`upload:${user.id}`, { windowMs: 15 * 60_000, max: 30 });
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Слишком много загрузок. Повторите через ${rl.retryAfterSec} сек.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const form = await request.formData();
    const file = form.get('file');
    const requestedKind = String(form.get('kind') || '').trim();
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'Файл не передан' }, { status: 400 });
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: 'Пустой файл' }, { status: 400 });
    }
    if (file.size > MAX.video) {
      return NextResponse.json({ error: 'Слишком большой файл (максимум 40 МБ)' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectMediaType(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: 'Недопустимый формат файла. Разрешены JPEG, PNG, WebP, GIF, MP4, WebM, MOV, MKV.' },
        { status: 400 }
      );
    }

    if (requestedKind === 'image' && detected.kind !== 'image') {
      return NextResponse.json({ error: 'Ожидается изображение (JPEG, PNG, WebP или GIF)' }, { status: 400 });
    }
    if (requestedKind === 'video' && detected.kind !== 'video') {
      return NextResponse.json({ error: 'Ожидается видео (MP4, WebM, MOV или MKV)' }, { status: 400 });
    }

    const maxBytes = MAX[detected.kind] || MAX.image;
    if (buffer.length > maxBytes) {
      return NextResponse.json(
        { error: `Слишком большой файл (максимум ${Math.round(maxBytes / 1024 / 1024)} МБ)` },
        { status: 400 }
      );
    }

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, name), buffer);

    const bp = serverBasePath();
    return NextResponse.json({
      ok: true,
      url: `${bp}/uploads/${name}`,
      kind: detected.kind,
      mime: detected.mime,
      size: buffer.length,
      name: String(file.name || name).slice(0, 160),
    });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить файл' }, { status: 500 });
  }
}
