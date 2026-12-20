import fs from 'node:fs';
import path from 'node:path';

// Каталог с данными, которые поставляются вместе с приложением (seed, база знаний, шпаргалка).
export const BUNDLED_DATA_DIR = path.join(process.cwd(), 'data');

// Изменяемые данные (db.json, загруженные файлы). В продакшене задаётся AUVD_DATA_DIR
// на постоянном диске/томе, чтобы данные переживали перезапуск и передеплой.
export const DATA_DIR = process.env.AUVD_DATA_DIR
  ? path.resolve(process.env.AUVD_DATA_DIR)
  : BUNDLED_DATA_DIR;

export const UPLOADS_DIR = process.env.AUVD_UPLOADS_DIR
  ? path.resolve(process.env.AUVD_UPLOADS_DIR)
  : path.join(DATA_DIR, 'uploads');

// Файлы, загруженные до появления AUVD_UPLOADS_DIR (например, локально в public/uploads).
export const LEGACY_UPLOADS_DIR = path.join(process.cwd(), 'public', 'uploads');

export const DB_PATH = path.join(DATA_DIR, 'db.json');

// Читаемые справочники: сначала ищем в DATA_DIR (можно переопределить на хостинге),
// затем — в комплекте приложения.
export function dataFile(name) {
  const external = path.join(DATA_DIR, name);
  if (fs.existsSync(external)) return external;
  return path.join(BUNDLED_DATA_DIR, name);
}
