// The pure half always runs. The database half needs a scratch Postgres:
//   TEST_DATABASE_URL=postgresql://… node --test test/photo_library.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

process.env.PHOTO_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-library-'));
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://127.0.0.1:1/none';
const library = await import('../scripts/lib/photo_library.js');
const { closeDataClient, createDataClient } = await import('../scripts/lib/local_db.js');

// Soft overlapping shapes: like a photograph, hardly any area is perfectly flat.
const picture = (seed, quality = 90, width = 320) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#222"/><stop offset="1" stop-color="#ddd"/></linearGradient><radialGradient id="w"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="k"><stop/><stop offset="1" stop-opacity="0"/></radialGradient></defs><rect width="320" height="400" fill="url(#g)"/>${
  Array.from({ length: 14 }, (_, i) => { const r = (n) => Math.abs(Math.sin(seed * 97 + i * 13 + n) * 10_000) % 1; return `<circle cx="${r(1) * 320}" cy="${r(2) * 400}" r="${60 + r(3) * 90}" fill="url(#${i % 2 ? 'w' : 'k'})"/>`; }).join('')}</svg>`))
  .resize(width).jpeg({ quality }).toBuffer();

test('a recompressed, resized copy is the same picture; another photo is not', async () => {
  const [a, copy, other] = await Promise.all([picture(1), picture(1, 45, 200), picture(2)]);
  const [pa, pc, po] = await Promise.all([a, copy, other].map(library.fingerprint));
  assert.ok(library.distance(pa.fingerprint, pc.fingerprint) <= 8);
  assert.ok(library.distance(pa.fingerprint, po.fingerprint) > 40);
  const index = new library.PictureIndex();
  index.add({ picture_id: 'a', ...pa });
  assert.equal(index.find(pc)?.picture_id, 'a');
  assert.equal(index.find(po), null);
});

test('a blank image never matches another blank image', async () => {
  const blank = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  assert.equal((await library.fingerprint(blank)).fingerprint, null);
});

test('intake stores a picture once, records every post, and skips known downloads', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const db = createDataClient();
  await db.pool.query('DROP TABLE IF EXISTS photo_files; TRUNCATE photo_archive; ALTER TABLE photo_archive DROP COLUMN IF EXISTS sha256, DROP COLUMN IF EXISTS file_missing_at');
  t.after(closeDataClient);
  const store = await import('../scripts/photo_storage.js');
  const [first, copy, other] = await Promise.all([picture(1), picture(1, 45, 200), picture(2)]);
  let downloads = 0;
  const intake = async (id, photo, buffer) => {
    const msg = { id, date: 1_790_000_000 + id * 60, media: { photo: { id: photo } } };
    const info = await store.downloadAndStorePhoto({ downloadMedia: async () => { downloads += 1; return buffer; } }, msg, '@test');
    await store.archivePhotoMetadata(info, msg, '1', '@test');
    return info;
  };
  const a = await intake(1, '5300000001', first);
  const again = await intake(2, '5300000001', first);
  const reuploaded = await intake(3, '5300000002', first);
  const smaller = await intake(4, '5300000003', copy);
  const b = await intake(5, '5300000004', other);

  assert.equal(downloads, 4, 'the repost was not downloaded again');
  assert.equal(again.supabaseUrl, a.supabaseUrl);
  assert.equal(reuploaded.supabaseUrl, a.supabaseUrl, 'same bytes, same file');
  assert.match(a.supabaseUrl, /\/listing-photos\/library\/[0-9a-f]{2}\/[0-9a-f]{64}\.jpg$/);
  const totals = await library.libraryTotals(db);
  assert.deepEqual([totals.posted, totals.files, totals.pictures], [5, 3, 2]);

  const canonical = await library.canonicalPhotos(db, [a.supabaseUrl, smaller.supabaseUrl, b.supabaseUrl, 'https://x/old_photo5300000001.jpg', 'https://x/unknown_photo5399999999.jpg']);
  assert.equal(canonical.size, 4);
  assert.equal(canonical.get(a.supabaseUrl).url, smaller.supabaseUrl, 'the version posted last is shown');
  assert.equal(canonical.get('https://x/old_photo5300000001.jpg').url, smaller.supabaseUrl);
  assert.equal(canonical.get(b.supabaseUrl).url, b.supabaseUrl);
});
