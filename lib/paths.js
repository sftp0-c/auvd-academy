import fs from 'node:fs';
import path from 'node:path';

export const BUNDLED_DATA_DIR = path.join(process.cwd(), 'data');

export const DATA_DIR = process.env.AUVD_DATA_DIR
  ? path.resolve(process.env.AUVD_DATA_DIR)
  : BUNDLED_DATA_DIR;

export const UPLOADS_DIR = process.env.AUVD_UPLOADS_DIR
  ? path.resolve(process.env.AUVD_UPLOADS_DIR)
  : path.join(DATA_DIR, 'uploads');

export const LEGACY_UPLOADS_DIR = path.join(process.cwd(), 'public', 'uploads');

export const DB_PATH = path.join(DATA_DIR, 'db.json');
export const SQLITE_PATH = path.join(DATA_DIR, 'auvd.sqlite');

export function dataFile(name) {
  const external = path.join(DATA_DIR, name);
  if (fs.existsSync(external)) return external;
  return path.join(BUNDLED_DATA_DIR, name);
}
