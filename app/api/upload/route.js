import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads');
const ALLOWED = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'],
};
const MAX = {
  image: 6 * 1024 * 1024,
  video: 40 * 1024 * 1024,
};

export async function POST(request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    const kind = String(form.get('kind') || 'image');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'Файл не передан' }, { status: 400 });
    }
    const type = file.type || '';
    const list = ALLOWED[kind] || ALLOWED.image;
    if (!list.includes(type)) {
      return NextResponse.json({ error: kind === 'video' ? 'Нужно видео MP4/WebM/MOV' : 'Нужно изображение JPEG, PNG, WebP или GIF' }, { status: 400 });
    }
    if (file.size > (MAX[kind] || MAX.image)) {
      return NextResponse.json({ error: `Слишком большой файл (максимум ${Math.round((MAX[kind] || MAX.image) / 1024 / 1024)} МБ)` }, { status: 400 });
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const ext = (file.name?.split('.').pop() || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buffer);

    return NextResponse.json({
      ok: true,
      url: `/uploads/${name}`,
      kind,
      size: file.size,
      name: file.name || name,
    });
  } catch (e) {
    return NextResponse.json({ error: 'Не удалось загрузить файл' }, { status: 500 });
  }
}
