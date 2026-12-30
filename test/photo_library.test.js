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

test.after(closeDataClient);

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

// The station's photo_archive came from the old host, where the Telegram id is
// TEXT; scripts/migrate/schema.sql says BIGINT. Both must work.
for (const type of ['bigint', 'text']) {
  test(`intake stores a picture once, records every post, and skips known downloads (${type} ids)`, { skip: !process.env.TEST_DATABASE_URL }, async () => {
    const db = createDataClient();
    await db.pool.query('DROP TABLE IF EXISTS photo_files; TRUNCATE photo_archive; ALTER TABLE photo_archive DROP COLUMN IF EXISTS sha256, DROP COLUMN IF EXISTS file_missing_at');
    await db.pool.query(`ALTER TABLE photo_archive ALTER COLUMN photo_telegram_id TYPE ${type} USING photo_telegram_id::text::${type}`);
    // The intake's client remembers from the first pass that the tables exist.
    if (type === 'text') await library.ensurePhotoLibrary({ pool: db.pool, types: new Map() });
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
    assert.equal(canonical.get('https://x/old_photo5300000001.jpg').url, a.supabaseUrl, 'an old address leads to its own file');
    assert.equal(canonical.get(a.supabaseUrl).picture, canonical.get(smaller.supabaseUrl).picture, 'two saves of one picture');
    assert.equal(canonical.get(a.supabaseUrl).url, a.supabaseUrl, 'a likeness never replaces the file itself');
    assert.ok(canonical.get(smaller.supabaseUrl).posted > canonical.get(a.supabaseUrl).posted);
    assert.notEqual(canonical.get(b.supabaseUrl).picture, canonical.get(a.supabaseUrl).picture);

    // A half-written file is not "already have it".
    const key = b.supabaseUrl.replace(/^.*?listing-photos/, 'listing-photos');
    fs.truncateSync(library.filePath(key), 10);
    assert.equal(await library.findByTelegramId(db, '5300000004'), null);
    await intake(6, '5300000004', other);
    assert.equal(fs.statSync(library.filePath(key)).size, other.length, 'and it is repaired');
  });

  test(`an album of real 19-digit ids is filed without mixing neighbours, past a bad row (${type} ids)`, { skip: !process.env.TEST_DATABASE_URL }, async () => {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      await pool.query('TRUNCATE photo_archive, photo_files');
      const ids = ['5298765432109281999', '5298765432109282000', '5298765432109282001'];
      const pictures = await Promise.all([11, 12, 13].map((seed) => picture(seed)));
      const folder = path.join(process.env.PHOTO_ROOT, 'listing-photos/telegram/a');
      fs.mkdirSync(folder, { recursive: true });
      let message = 0;
      const post = (id, url) => { message += 1; return pool.query("INSERT INTO photo_archive (telegram_message_id, channel_id, stored_filename, supabase_url, photo_telegram_id) VALUES ($1, '1', $2, $3, $4)", [message, `f${message}`, url, id]); };
      await post('5298765432109000001', 'https://m/listing-photos/telegram/a/%E0%A4%A.jpg'); // malformed address, first in the order
      // An empty id is no id: two such posts are two pictures, not one.
      const blanks = type === 'text' ? await Promise.all([14, 15].map((seed) => picture(seed))) : [];
      for (const [i, buffer] of blanks.entries()) {
        fs.writeFileSync(path.join(folder, `blank_${i}.jpg`), buffer);
        await post('', `https://m/listing-photos/telegram/a/blank_${i}.jpg`);
      }
      for (let round = 0; round < 3; round += 1) {
        for (const [i, id] of ids.entries()) {
          fs.writeFileSync(path.join(folder, `${round}_${i}.jpg`), pictures[i]);
          await post(id, `https://m/listing-photos/telegram/a/${round}_${i}.jpg`);
        }
      }
      const { spawnSync } = await import('node:child_process');
      const done = spawnSync(process.execPath, ['scripts/build_photo_library.js', '--seconds', '20'], { encoding: 'utf8', env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL } });
      assert.equal(done.status, 0, done.stderr);
      assert.match(done.stdout, new RegExp(`filed ${3 + blanks.length}, no file on disk for 0, unreadable 1`), `each picture is read once: ${done.stdout}${done.stderr}`);
      const { rows } = await pool.query('SELECT photo_telegram_id::text AS id, array_agg(DISTINCT sha256) AS shas, count(sha256)::int AS n FROM photo_archive WHERE sha256 IS NOT NULL AND photo_telegram_id::text <> \'\' GROUP BY 1 ORDER BY 1');
      assert.deepEqual(rows, ids.map((id, i) => ({ id, shas: [library.sha256(pictures[i])], n: 3 })));
      const { rows: unnamed } = await pool.query("SELECT sha256 FROM photo_archive WHERE photo_telegram_id::text = '' ORDER BY telegram_message_id").catch(() => ({ rows: [] }));
      assert.deepEqual(unnamed.map((row) => row.sha256), blanks.map(library.sha256));
      const db = createDataClient();
      const found = await library.canonicalPhotos(db, [`https://x/y_photo${ids[1]}.jpg`, 'https://x/y_photo9999999999999999999.jpg']);
      assert.equal(found.size, 1, 'a real id is recognised, an impossible one is ignored');
    } finally { await pool.end(); }
  });
}

test('once the tables exist a long read does not hold anything up', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const reader = await pool.connect();
  try {
    await reader.query('BEGIN; SELECT count(*) FROM photo_archive');
    const started = Date.now();
    await library.ensurePhotoLibrary({ pool, types: new Map() });
    assert.ok(Date.now() - started < 1500);
    // With a column missing it gives up instead of queueing for ever.
    await reader.query('COMMIT');
    await reader.query('ALTER TABLE photo_archive RENAME COLUMN file_missing_at TO parked');
    await reader.query('BEGIN; SELECT count(*) FROM photo_archive');
    await assert.rejects(library.ensurePhotoLibrary({ pool, types: new Map() }), /lock timeout/);
  } finally {
    await reader.query('ROLLBACK');
    await reader.query('ALTER TABLE photo_archive RENAME COLUMN parked TO file_missing_at').catch(() => {});
    reader.release();
    await pool.end();
  }
});
