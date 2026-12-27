#!/usr/bin/env node
/*
 * Sabai Sabai — compute the sociological patterns from the listing corpus.
 * Reads public/feed.json and public/data.json.
 * No Supabase. No env needed. Runs instantly.
 *
 * Outputs public/sociology.json — consumed by src/components/Sociology.jsx.
 *
 * What the Sociology page reads from it: the name taxonomy (counts only) and
 * the service lexicon. Timing figures come from compute_research.js.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');

function read(filename) {
  const p = path.join(ROOT, 'public', filename);
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    console.warn(`[sociology] Could not read ${filename}: ${e.message}`);
    return null;
  }
}

// ── NAME SEMIOTICS ────────────────────────────────────────────────────────

const NATURE_WORDS = [
  'ฝน', 'ดาว', 'ใบไม้', 'ดอกไม้', 'แสง', 'จันทร์', 'ฟ้า', 'หยก', 'ทะเล',
  'ลม', 'น้ำ', 'กุหลาบ', 'เดือน', 'มาลี', 'คำ', 'หอม', 'นาง', 'ฟ้า',
  'เมฆ', 'พราว', 'อรุณ', 'พระอาทิตย์', 'สายน้ำ',
];

function isEnglishName(name) {
  return /^[A-Za-z0-9\s .&@()'/-]+$/.test(name.trim());
}

function isNongName(name) {
  return name.includes('น้อง');
}

function isNatureName(name) {
  return !isNongName(name) && NATURE_WORDS.some((w) => name.includes(w));
}

function isShopName(name) {
  return !isNongName(name) && !isEnglishName(name) &&
    ['Spa', 'spa', 'นวด', 'Massage', 'massage', 'สปา', 'มาส', 'อโรมา'].some((w) => name.includes(w));
}

function computeNameCorpus(feed, data) {
  const raw = [
    ...feed.map((e) => e.name || ''),
    ...data.map((e) => e.name || ''),
  ]
    .map((n) => n.trim())
    .filter((n) => n.length > 2 && !n.startsWith('http') && !n.startsWith('www') && !n.startsWith('@'));

  const unique = [...new Set(raw)];
  const total = unique.length;

  const nong = unique.filter(isNongName);
  const english = unique.filter((n) => !isNongName(n) && isEnglishName(n));
  const nature = unique.filter(isNatureName);
  const shop = unique.filter(isShopName);
  const other = unique.filter(
    (n) => !isNongName(n) && !isEnglishName(n) && !isNatureName(n) && !isShopName(n),
  );

  return {
    total,
    nongPrefix: { count: nong.length, pct: Math.round((nong.length / total) * 100) }, // counts only: no worker names, ever
    englishNames: { count: english.length, pct: Math.round((english.length / total) * 100) },
    natureNames: { count: nature.length, pct: Math.round((nature.length / total) * 100) },
    shopNames: { count: shop.length, pct: Math.round((shop.length / total) * 100), examples: shop.filter((n) => /spa|massage|นวด|สปา/i.test(n) && !n.includes('น้อง')).slice(0, 10) },
    other: { count: other.length, pct: Math.round((other.length / total) * 100) },
  };
}

// ── SERVICE LEXICON ───────────────────────────────────────────────────────

const TH_TERMS = [
  'นวดไทย', 'นวดน้ำมัน', 'อโรมา', 'เพื่อสุขภาพ', 'กดจุด', 'นวดเท้า',
  'นวดฝ่าเท้า', 'นวดตัว', 'บอดี้', 'ฟรีสไตล์', 'น้องใหม่', 'หุ่นดี',
  'จองคิว', 'ผ่อนคลาย', 'สาวสวย', 'ราคาพิเศษ', 'เปิดให้บริการ',
  'ไม่เร่งงาน', 'บริการพิเศษ', 'อาบอบนวด', 'นวด', 'สปา',
];

const EN_TERMS = [
  'massage', 'spa', 'oil massage', 'aroma', 'thai massage', 'foot massage',
  'body to body', 'b2b', 'relaxing', 'model', 'outcall', 'healthy',
  'new girl', 'booking', 'special', 'gfe',
];

function computeServiceLexicon(feed, data) {
  const allText = [
    ...feed.map((e) => (e.description || '') + ' ' + (e.name || '')),
    ...data.map((e) => (e.description || '') + ' ' + (e.name || '')),
    ...data.flatMap((e) => [...(e.serviceTags || []), ...(e.tags || [])]),
  ]
    .join(' ')
    .toLowerCase();

  const results = [];

  for (const term of TH_TERMS) {
    const regex = new RegExp(term, 'g');
    const count = (allText.match(regex) || []).length;
    if (count > 0) results.push({ term, count, lang: 'TH' });
  }

  for (const term of EN_TERMS) {
    const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const count = (allText.match(regex) || []).length;
    if (count > 0) results.push({ term, count, lang: 'EN' });
  }

  results.sort((a, b) => b.count - a.count);

  const top40 = results.slice(0, 40);
  return {
    top40,
    thaiCount: top40.filter((t) => t.lang === 'TH').length,
    englishCount: top40.filter((t) => t.lang === 'EN').length,
  };
}

// ── MAIN ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('[sociology] Loading source files…');
  const feed = read('feed.json') || [];
  const data = read('data.json') || [];

  console.log(`[sociology] feed: ${feed.length} messages | data: ${data.length} listings`);

  const names = computeNameCorpus(feed, data);
  console.log(`[sociology] names: ${names.total} unique | น้อง ${names.nongPrefix.count} | EN ${names.englishNames.count} | nature ${names.natureNames.count}`);

  const lexicon = computeServiceLexicon(feed, data);
  console.log(`[sociology] lexicon: ${lexicon.top40.length} terms (TH:${lexicon.thaiCount} EN:${lexicon.englishCount})`);

  const out = {
    generatedAt: new Date().toISOString(),
    names,
    lexicon,
  };

  const outPath = path.join(ROOT, 'public', 'sociology.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log(`[sociology] ✓ Written to ${outPath}`);
}

main().catch((e) => {
  console.error('[sociology] Fatal:', e);
  process.exit(1);
});
