#!/usr/bin/env node
/**
 * Moves the existing archive into the photo library, a slice at a time.
 *
 *   node scripts/build_photo_library.js                 60 seconds of work, then stop
 *   node scripts/build_photo_library.js --seconds 0     until finished
 *   node scripts/build_photo_library.js --report        counts only, changes nothing
 *
 * The publisher runs the 60-second form, so the archive files itself without a
 * long job. Originals are never moved or deleted; the library links to them.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { closeDataClient, createDataClient, MEDIA_BASE_URL, PHOTO_ROOT } from './lib/local_db.js';
import { ensurePhotoLibrary, libraryTotals, storePhoto } from './lib/photo_library.js';

const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const seconds = option('seconds', 60);
const deadline = seconds ? Date.now() + seconds * 1000 : Infinity;
const EXPORT_DIR = process.env.MEDIA_EXPORT_DIR || '/Volumes/Data/AirDnD/exports/storage-20261016-1121/objects';
const LOCAL_ROOTS = (process.env.PHOTO_LOCAL_ROOTS || '/Volumes/Data/AirDnD/intake/airdnd-platform/public,public').split(',');

function sourceFile(row) {
  const key = decodeURIComponent(String(row.supabase_url || '')).replace(/^https?:\/\/[^/]+\/(?:storage\/v1\/object\/public\/)?/, '');
  const inside = (root, name) => { const full = path.resolve(root, name.replace(/^\/+/, '')); return full.startsWith(path.resolve(root) + path.sep) ? full : null; };
  return [
    ...(key ? [inside(PHOTO_ROOT, key), inside(EXPORT_DIR, key)] : []),
    ...(row.local_path ? LOCAL_ROOTS.map((root) => inside(root, row.local_path)) : []),
  ].find((file) => file && fs.existsSync(file) && fs.statSync(file).size > 0) || null;
}

const db = createDataClient();
const { pool } = db;
try {
  await ensurePhotoLibrary(db);
  // A repost of a photo already filed needs no disk work at all.
  const inherit = `UPDATE photo_archive a SET sha256 = k.sha256, file_missing_at = NULL
    FROM (SELECT DISTINCT ON (photo_telegram_id) photo_telegram_id, sha256 FROM photo_archive WHERE sha256 IS NOT NULL AND photo_telegram_id IS NOT NULL) k
    WHERE a.sha256 IS NULL AND a.photo_telegram_id = k.photo_telegram_id`;
  if (!process.argv.includes('--report')) {
    let filed = 0;
    let missing = 0;
    await pool.query(inherit);
    while (Date.now() < deadline) {
      const { rows } = await pool.query(`
        SELECT DISTINCT ON (coalesce(photo_telegram_id, -id)) id, photo_telegram_id, supabase_url, local_path, mime_type FROM photo_archive
        WHERE sha256 IS NULL AND file_missing_at IS NULL ORDER BY coalesce(photo_telegram_id, -id), message_date DESC NULLS LAST LIMIT 200`);
      if (!rows.length) break;
      for (const row of rows) {
        if (Date.now() >= deadline) break;
        const file = sourceFile(row);
        if (!file) {
          await pool.query('UPDATE photo_archive SET file_missing_at = now() WHERE id = $1', [row.id]);
          missing += 1;
          continue;
        }
        const stored = await storePhoto(db, fs.readFileSync(file), { mime: row.mime_type || 'image/jpeg', linkFrom: file });
        await pool.query('UPDATE photo_archive SET sha256 = $1, file_missing_at = NULL WHERE id = $2 OR (photo_telegram_id = $3 AND sha256 IS NULL)', [stored.sha256, row.id, row.photo_telegram_id]);
        filed += 1;
      }
    }
    console.log(`[photo-library] filed ${filed}, no file on disk for ${missing}`);
  }
  const t = await libraryTotals(db);
  console.log(`[photo-library] posted ${t.posted} times · ${t.pictures} different pictures in ${t.files} files (${(t.bytes / 1e9).toFixed(2)} GB) · ${t.posted - t.filed - t.missing} still to file · ${t.missing} without a file`);
} finally {
  await closeDataClient();
}
