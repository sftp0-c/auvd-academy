import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR, LEGACY_UPLOADS_DIR } from '@/lib/paths';

export const dynamic = 'force-dynamic';

const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
};

function resolveFile(name) {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes('..')) return null;
  for (const dir of [UPLOADS_DIR, LEGACY_UPLOADS_DIR]) {
    const file = path.join(dir, name);
    if (path.dirname(file) !== dir) continue;
    try {
      const stat = fs.statSync(file);
      if (stat.isFile()) return { file, stat };
    } catch {}
  }
  return null;
}

export async function GET(request, { params }) {
  const { name } = await params;
  const found = resolveFile(name);
  if (!found) return new Response('Файл не найден', { status: 404 });

  const { file, stat } = found;
  const type = MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';
  const range = request.headers.get('range');

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m) {
      let start = m[1] === '' ? null : parseInt(m[1], 10);
      let end = m[2] === '' ? null : parseInt(m[2], 10);
      if (start === null && end !== null) { start = Math.max(0, stat.size - end); end = stat.size - 1; }
      if (start === null) start = 0;
      if (end === null || end >= stat.size) end = stat.size - 1;
      if (start > end || start >= stat.size) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
      }
      const chunk = fs.createReadStream(file, { start, end });
      return new Response(chunk, {
        status: 206,
        headers: {
          'Content-Type': type,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
  }

  return new Response(fs.createReadStream(file), {
    headers: {
      'Content-Type': type,
      'Content-Length': String(stat.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
