#!/usr/bin/env node
/**
 * build_market_stats.js — write public/data/market.json, the figures behind
 * /insights, from the Telegram archive.
 *
 *   node scripts/build_market_stats.js              read the station's Postgres
 *   node scripts/build_market_stats.js --snapshot   read public/data.json + feed.json
 *
 * The publisher runs the first form. If the database cannot be read the script
 * fails and leaves the previous file in place: old figures with their own dates
 * are honest, a file of zeros is not. The second form exists for a checkout
 * with no database, and labels its output as computed from the published
 * snapshot.
 *
 * All computation is in src/lib/market_stats.js. This file only fetches rows.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeMarketStats } from '../src/lib/market_stats.js';
import { closeDataClient, createDataClient } from './lib/local_db.js';
import { intakeLedger } from './lib/intake_ledger.js';
import { libraryTotals } from './lib/photo_library.js';
import { readPhotoFilingNotes } from './lib/photo_log.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const OUT = path.join(PUBLIC, 'data', 'market.json');
const WINDOW_DAYS = 30;
const PAGE = 5000;
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(PUBLIC, file), 'utf8'));

function loadListings() {
  // The same rows the site shows, so /insights and the directory never disagree
  // on how many venues there are.
  return readJson('data.json');
}

function fromSnapshot() {
  const posts = readJson('feed.json').map((card) => ({
    channel: card.channel, messageId: card.telegramMessageId, groupId: card.groupedId, date: card.messageDate, text: `${card.description || ''} ${card.phone || ''}`,
  }));
  // The archive cannot be counted from here, so its last counts stay, with their date.
  const last = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  return { source: 'snapshot', posts, archive: last.archive || null, history: last.history || null };
}

async function must(query, what) {
  const { data, error, count } = await query;
  if (error) throw new Error(`${what}: ${error.message}`);
  return { data, count };
}

async function fromDatabase() {
  const db = createDataClient();
  const { data: [latest] } = await must(
    db.from('channel_messages').select('message_date').eq('message_type', 'listing').order('message_date', { ascending: false, nullsFirst: false }).limit(1),
    'newest post',
  );
  if (!latest?.message_date) throw new Error('channel_messages holds no dated listing posts');
  const since = new Date(Date.parse(latest.message_date) - WINDOW_DAYS * 86_400_000).toISOString();

  const posts = [];
  for (let lastId = 0; ;) {
    const { data } = await must(
      db.from('channel_messages')
        .select('id,telegram_message_id,channel_id,channel_name,grouped_id,message_date,message_text')
        .eq('message_type', 'listing').gt('message_date', since).gt('id', lastId)
        .order('id', { ascending: true }).limit(PAGE),
      'recent posts',
    );
    for (const row of data) {
      posts.push({ channel: row.channel_name || row.channel_id, messageId: row.telegram_message_id, groupId: row.grouped_id, date: row.message_date, text: row.message_text });
    }
    if (data.length < PAGE) break;
    lastId = data[data.length - 1].id;
  }

  // Aggregated in the database: the whole archive is far too large to pull.
  const { rows: monthly } = await db.pool.query(`
    SELECT to_char(date_trunc('month', message_date AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM') AS month, count(*) AS messages,
           count(*) FILTER (WHERE message_type = 'listing') AS posts
    FROM channel_messages WHERE message_date IS NOT NULL GROUP BY 1 ORDER BY 1`);
  const { count: messages } = await must(db.from('channel_messages').select('id', { count: 'exact', head: true }), 'message count');
  const { count: photos } = await must(db.from('photo_archive').select('id', { count: 'exact', head: true }), 'photo count');

  const { rows: sources } = await db.pool.query(`
    SELECT coalesce(channel_name, channel_id) AS name, max(message_date) AS last,
           count(*) FILTER (WHERE message_date > now() - interval '24 hours') AS day
    FROM channel_messages WHERE message_date > now() - interval '30 days' GROUP BY 1 ORDER BY 3 DESC, 1`);
  const library = await libraryTotals(db).catch((error) => { console.warn(`[market] no photo library figures: ${error.message}`); return null; });

  // The full day-by-channel ledger stays on the station's drive, beside its other state.
  const ledger = path.join(process.env.AIRDND_STATE_DIR || '/Volumes/Data/AirDnD/state', 'ledger', 'intake.csv');
  const intake = await intakeLedger(db, ledger).catch((error) => { console.warn(`[market] no intake ledger: ${error.message}`); return null; });

  const photoFiling = readPhotoFilingNotes(path.join(process.env.AIRDND_LOG_DIR || '/Volumes/Data/AirDnD/logs', 'publish-photos.log'));

  return { source: 'archive', posts, archive: { asOf: new Date().toISOString(), messages, photos, since: monthly[0]?.month || null, sources, library, photoFiling, intake }, history: monthly };
}

try {
  const input = process.argv.includes('--snapshot') ? fromSnapshot() : await fromDatabase();
  const stats = computeMarketStats({ ...input, listings: loadListings(), generatedAt: new Date().toISOString() });
  if (!stats.posting || !stats.directory) throw new Error('no posts or no listings to compute from');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(`${OUT}.tmp`, `${JSON.stringify(stats, null, 1)}\n`);
  fs.renameSync(`${OUT}.tmp`, OUT);
  console.log(`[market] ${stats.posting.posts} posts ${stats.posting.from.slice(0, 10)}..${stats.posting.to.slice(0, 10)}, ${stats.directory.venues} venues, from ${stats.source}`);
} catch (error) {
  console.error(`[market] not written: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDataClient();
}
