import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR } from './paths';

export function detectMediaType(buf) {
  if (!buf || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    return { kind: 'image', mime: 'image/png', ext: 'png' };
  }
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
      (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61) {
    return { kind: 'image', mime: 'image/gif', ext: 'gif' };
  }
  // WEBP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { kind: 'image', mime: 'image/webp', ext: 'webp' };
  }
  // EBML (WebM / MKV): 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    const head = buf.subarray(0, Math.min(buf.length, 64)).toString('ascii').toLowerCase();
    if (head.includes('webm')) return { kind: 'video', mime: 'video/webm', ext: 'webm' };
    return { kind: 'video', mime: 'video/x-matroska', ext: 'mkv' };
  }
  // ISO BMFF (MP4 / MOV): ....ftyp
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand.startsWith('qt')) return { kind: 'video', mime: 'video/quicktime', ext: 'mov' };
    const mp4Brands = ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'm4v ', 'dash', 'msnv', 'f4v '];
    if (mp4Brands.includes(brand) || /^[a-z0-9 ]{4}$/.test(brand)) {
      return { kind: 'video', mime: 'video/mp4', ext: 'mp4' };
    }
  }
  return null;
}

const UPLOAD_NAME_RE = /\/uploads\/([A-Za-z0-9._-]+)(?:[?#]|$)/;

export function extractUploadNames(items, out = new Set()) {
  if (!items) return out;
  const list = Array.isArray(items) ? items : [items];
  for (const item of list) {
    const val = typeof item === 'string' ? item : item?.url;
    if (!val || typeof val !== 'string') continue;
    const m = val.match(UPLOAD_NAME_RE);
    if (m && !m[1].includes('..')) out.add(m[1]);
  }
  return out;
}

export function collectReferencedUploads(db) {
  const refs = new Set();
  for (const r of db?.reports || []) extractUploadNames(r.media, refs);
  for (const e of db?.rankEntries || []) extractUploadNames(e.media, refs);
  for (const c of db?.content || []) {
    extractUploadNames(c.cover, refs);
    extractUploadNames(c.url, refs);
    extractUploadNames(c.attachments, refs);
  }
  for (const t of db?.trash || []) {
    if (t?.item) {
      extractUploadNames(t.item.cover, refs);
      extractUploadNames(t.item.url, refs);
      extractUploadNames(t.item.attachments, refs);
    }
  }
  return refs;
}

export function deleteOrphanUploads(db, candidates) {
  const names = extractUploadNames(candidates);
  if (!names.size) return 0;
  const refs = collectReferencedUploads(db);
  let deleted = 0;
  for (const name of names) {
    if (refs.has(name)) continue;
    const file = path.join(UPLOADS_DIR, name);
    if (path.dirname(file) !== UPLOADS_DIR) continue;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
        deleted++;
      }
    } catch {}
  }
  return deleted;
}
