// The photo library: every picture is stored once.
//
//   <PHOTO_ROOT>/listing-photos/library/<first two of sha256>/<sha256>.jpg
//
// photo_files     one row per file, and which picture it shows
// photo_archive   one row per time a photo was posted, pointing at its file
//
// Three checks, cheapest first:
//   1. Telegram gives a reposted photo the same id: no download at all.
//   2. The same bytes give the same sha256: no second file.
//   3. A resized or recompressed copy has nearly the same fingerprint: it keeps
//      its file but shares a picture_id, so the site shows the picture once.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_BASE_URL, PHOTO_ROOT } from './local_db.js';
import { pictureKey } from '../../src/lib/photo_identity.js';

const BUCKET = 'listing-photos';
const EXT = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
export const storageKey = (sha, mime = 'image/jpeg') => `${BUCKET}/library/${sha.slice(0, 2)}/${sha}.${EXT[mime] || 'jpg'}`;
export const filePath = (key) => path.join(PHOTO_ROOT, key);
export const publicUrl = (key) => `${MEDIA_BASE_URL}${key}`;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS photo_files (
  sha256 TEXT PRIMARY KEY,
  storage_key TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  width INTEGER, height INTEGER,
  fingerprint TEXT,
  picture_id TEXT NOT NULL,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_photo_files_picture ON photo_files (picture_id);
ALTER TABLE photo_archive ADD COLUMN IF NOT EXISTS sha256 TEXT;
ALTER TABLE photo_archive ADD COLUMN IF NOT EXISTS file_missing_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_photo_archive_sha ON photo_archive (sha256);
CREATE INDEX IF NOT EXISTS idx_photo_archive_photo_id ON photo_archive (photo_telegram_id);
`;

/** True when the table, both columns and the indexes are all there. */
export async function photoLibraryExists(client) {
  const { rows: [row] } = await client.pool.query(`
    SELECT to_regclass('photo_files') IS NOT NULL AND to_regclass('idx_photo_files_picture') IS NOT NULL
       AND to_regclass('idx_photo_archive_sha') IS NOT NULL AND to_regclass('idx_photo_archive_photo_id') IS NOT NULL
       AND (SELECT count(*) FROM information_schema.columns WHERE table_schema = current_schema()
            AND table_name = 'photo_archive' AND column_name IN ('sha256', 'file_missing_at')) = 2 AS ok`);
  return row.ok;
}

const ready = new WeakMap();
/**
 * Adds the tables and columns if they are missing. Only ever adds.
 * ALTER TABLE takes an exclusive lock even when it has nothing to do, so it is
 * not run at all once they exist, and gives up after three seconds rather than
 * queue behind a long read and hold up the intake.
 */
export function ensurePhotoLibrary(client) {
  if (!ready.has(client)) {
    const add = async () => {
      if (await photoLibraryExists(client)) return true;
      const connection = await client.pool.connect();
      try {
        await connection.query("BEGIN; SET LOCAL lock_timeout = '3s'");
        await connection.query("SELECT pg_advisory_xact_lock(hashtext('airdnd photo library'))");
        await connection.query(SCHEMA);
        await connection.query('COMMIT');
      } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;
      } finally { connection.release(); }
      client.types.delete('photo_archive');
      return true;
    };
    ready.set(client, add().catch((error) => { ready.delete(client); throw error; }));
  }
  return ready.get(client);
}

// ── fingerprints ────────────────────────────────────────────────────────────

const SIDE = 16;
const BITS = SIDE * SIDE;
// Two saves of one picture differ in a few of 256 bits; two different pictures
// differ in about half. Adverts on a shared template sit in between, so the
// limit is kept low: showing a copy twice is better than hiding a real photo.
const MAX_DISTANCE = 8;

let sharpModule;
async function loadSharp() {
  if (sharpModule === undefined) {
    sharpModule = await import('sharp').then((m) => m.default).catch(() => null);
    if (!sharpModule) console.warn('[photo-library] sharp is not installed: exact copies are still caught, resized copies are not');
  }
  return sharpModule;
}

/** { width, height, fingerprint } — nulls when the image cannot be read. */
export async function fingerprint(buffer) {
  const none = { width: null, height: null, fingerprint: null };
  const sharp = await loadSharp();
  if (!sharp) return none;
  try {
    const { width, height } = await sharp(buffer).metadata();
    const px = await sharp(buffer).greyscale().resize(SIDE + 1, SIDE, { fit: 'fill' }).raw().toBuffer();
    let hex = '';
    let nibble = 0;
    let set = 0;
    for (let i = 0; i < BITS; i += 1) {
      const at = Math.floor(i / SIDE) * (SIDE + 1) + (i % SIDE);
      const bit = px[at] > px[at + 1] + 1 ? 1 : 0;
      set += bit;
      nibble = (nibble << 1) | bit;
      if (i % 4 === 3) { hex += nibble.toString(16); nibble = 0; }
    }
    // A nearly flat image matches every other flat image: exact copies only.
    return { width, height, fingerprint: set < 24 || set > BITS - 24 ? null : hex };
  } catch {
    return none;
  }
}

const POP = Array.from({ length: 16 }, (_, n) => n.toString(2).replace(/0/g, '').length);
export function distance(a, b, limit = BITS) {
  let d = 0;
  for (let i = 0; i < a.length && d <= limit; i += 1) d += POP[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}

/** Finds the picture a fingerprint belongs to. 16 bands: any two prints within
 *  8 bits share at least one band, so only those are compared. */
export class PictureIndex {
  constructor() { this.bands = new Map(); }
  add(row) {
    if (!row.fingerprint) return;
    for (let b = 0; b < 16; b += 1) {
      const key = `${b}${row.fingerprint.slice(b * 4, b * 4 + 4)}`;
      if (!this.bands.has(key)) this.bands.set(key, []);
      this.bands.get(key).push(row);
    }
  }
  find({ fingerprint: print, width, height }) {
    if (!print) return null;
    let best = null;
    const seen = new Set();
    for (let b = 0; b < 16; b += 1) {
      for (const row of this.bands.get(`${b}${print.slice(b * 4, b * 4 + 4)}`) || []) {
        if (seen.has(row)) continue;
        seen.add(row);
        if (Math.abs(width / height - row.width / row.height) > 0.03) continue;
        const d = distance(print, row.fingerprint, MAX_DISTANCE);
        if (d <= MAX_DISTANCE && (!best || d < best.d)) best = { d, row };
      }
    }
    return best?.row || null;
  }
}

const indexes = new WeakMap();
function pictureIndex(client) {
  if (!indexes.has(client)) {
    indexes.set(client, client.pool.query('SELECT sha256, picture_id, fingerprint, width, height FROM photo_files WHERE fingerprint IS NOT NULL')
      .then(({ rows }) => { const index = new PictureIndex(); rows.forEach((row) => index.add(row)); return index; })
      .catch((error) => { indexes.delete(client); throw error; }));
  }
  return indexes.get(client);
}

// ── storing ─────────────────────────────────────────────────────────────────

function place(key, buffer, linkFrom) {
  const file = filePath(key);
  if (fs.existsSync(file) && fs.statSync(file).size === buffer.length) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  // A link costs no space. Drives that cannot link get a copy.
  try { if (!linkFrom) throw new Error('no source'); fs.linkSync(linkFrom, temporary); } catch {
    // On the disk before it gets its name: this may be the only copy.
    const handle = fs.openSync(temporary, 'w');
    try { fs.writeFileSync(handle, buffer); fs.fsyncSync(handle); } finally { fs.closeSync(handle); }
  }
  fs.renameSync(temporary, file);
  return true;
}

/** Stores one image. { sha256, key, url, isNewFile, pictureId } */
export async function storePhoto(client, buffer, { mime = 'image/jpeg', linkFrom = null } = {}) {
  const sha = sha256(buffer);
  const key = storageKey(sha, mime);
  const isNewFile = place(key, buffer, linkFrom);
  const result = { sha256: sha, key, url: publicUrl(key), isNewFile, pictureId: sha };
  // The file is safe from here on. A database problem costs the grouping, never the photo.
  await ensurePhotoLibrary(client);
  const known = await client.pool.query('SELECT picture_id FROM photo_files WHERE sha256 = $1', [sha]);
  if (known.rows.length) return { ...result, pictureId: known.rows[0].picture_id };
  const print = await fingerprint(buffer);
  const index = await pictureIndex(client);
  const same = index.find(print);
  const row = { sha256: sha, picture_id: same?.picture_id || sha, ...print };
  await client.pool.query(
    `INSERT INTO photo_files (sha256, storage_key, bytes, width, height, fingerprint, picture_id, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (sha256) DO NOTHING`,
    [sha, key, buffer.length, print.width, print.height, print.fingerprint, row.picture_id, mime],
  );
  index.add(row);
  return { ...result, pictureId: row.picture_id };
}

const isWhole = (row) => { try { return fs.statSync(filePath(row.storage_key)).size === row.bytes; } catch { return false; } };

/** The stored file for a Telegram photo id, if we already have all of it on disk. */
export async function findByTelegramId(client, photoId) {
  if (!photoId) return null;
  await ensurePhotoLibrary(client);
  const { rows } = await client.pool.query(
    `SELECT f.sha256, f.storage_key, f.bytes, f.picture_id FROM photo_archive a JOIN photo_files f USING (sha256)
     WHERE a.photo_telegram_id = $1 LIMIT 1`, [photoId],
  );
  if (!rows.length || !isWhole(rows[0])) return null;
  return { sha256: rows[0].sha256, key: rows[0].storage_key, url: publicUrl(rows[0].storage_key), bytes: rows[0].bytes, pictureId: rows[0].picture_id, isNewFile: false };
}

// Telegram photo ids have 19 digits and must fit a BIGINT. No query casts $n to
// one: the column is TEXT on the station, so Postgres takes the type from it.
const isPhotoId = (key) => /^\d{6,19}$/.test(key) && BigInt(key) <= 9223372036854775807n;

/**
 * What the library knows about each URL: Map(url → { url, picture, posted }).
 *   url      the stored file with exactly these bytes
 *   picture  shared by resized and re-saved copies
 *   posted   when that file was last posted, in ms
 * A picture_id is a likeness, not an identity: two shops using one poster
 * template can share it. So it may drop a repeat inside one shop (see
 * finish_snapshot.js) and never swaps one shop's file for another's.
 * URLs the library does not know yet are left out.
 */
export async function canonicalPhotos(client, urls) {
  await ensurePhotoLibrary(client);
  const keys = new Map(urls.map((url) => [url, pictureKey(url)]));
  const ids = [...keys.values()].filter(isPhotoId);
  const shas = [...keys.values()].filter((key) => /^[0-9a-f]{64}$/.test(key));
  const { rows } = await client.pool.query(
    `WITH wanted AS (
       SELECT photo_telegram_id::text AS key, sha256 FROM photo_archive WHERE photo_telegram_id = ANY($1) AND sha256 IS NOT NULL
       UNION SELECT sha256, sha256 FROM photo_files WHERE sha256 = ANY($2)
     ), dated AS (
       SELECT sha256, max(message_date) AS posted FROM photo_archive WHERE sha256 IN (SELECT sha256 FROM wanted) GROUP BY sha256
     )
     SELECT DISTINCT ON (key) key, f.picture_id, f.storage_key, f.bytes, dated.posted
     FROM wanted JOIN photo_files f USING (sha256) LEFT JOIN dated USING (sha256) ORDER BY key, f.sha256`, [ids, shas],
  );
  const byKey = new Map(rows.filter(isWhole).map((row) => [row.key, {
    url: publicUrl(row.storage_key), picture: row.picture_id, posted: row.posted ? new Date(row.posted).getTime() : 0,
  }]));
  return new Map([...keys].filter(([, key]) => byKey.has(key)).map(([url, key]) => [url, byKey.get(key)]));
}

/** Totals for the statistics page. */
export async function libraryTotals(client) {
  await ensurePhotoLibrary(client);
  const { rows: [r] } = await client.pool.query(`
    SELECT (SELECT count(*) FROM photo_archive) AS posted,
           (SELECT count(DISTINCT photo_telegram_id) FROM photo_archive) AS telegram_photos,
           (SELECT count(*) FROM photo_archive WHERE sha256 IS NOT NULL) AS filed,
           (SELECT count(*) FROM photo_archive WHERE sha256 IS NULL AND file_missing_at IS NOT NULL) AS missing,
           count(*) AS files, count(DISTINCT picture_id) AS pictures, coalesce(sum(bytes), 0) AS bytes FROM photo_files`);
  return r;
}
