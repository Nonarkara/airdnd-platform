#!/usr/bin/env node
/**
 * Opens every Google Maps link the shops posted, once, and remembers where it
 * leads. refresh_public_snapshot.js uses the answers to place the pins.
 *
 *   node scripts/resolve_map_links.js              links in local Postgres
 *   node scripts/resolve_map_links.js --snapshot   links in public/data.json and feed.json
 *
 * Answers live in scripts/data/map_links.json (shipped with the code) and, on
 * the station, in $AIRDND_STATE_DIR/map_links.json, which wins. A link that
 * failed is tried again after three days, or after an hour if the network was
 * the reason. A run stops after RUN_MS, MAX_PER_RUN links or three network
 * failures in a row, so the publisher never stalls on this step.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { embedUrl, linkKey, readEmbedPage, readMapsUrl } from '../src/lib/maps_link.js';
import { betterOf, readMapLinks, STATE_FILE, SEED_FILE } from './lib/map_links.js';

const RETRY_MS = 3 * 86_400_000;
const RETRY_NETWORK_MS = 3_600_000;
const RUN_MS = Number(process.env.MAP_LINKS_RUN_MS || 45_000);
const NETWORK = new Set(['timeout', 'unreachable']);
const MAX_PER_RUN = Number(process.env.MAP_LINKS_PER_RUN || 40);
const PAUSE_MS = Number(process.env.MAP_LINKS_PAUSE_MS || 400);
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// The links come from adverts anyone can post, so only Google is ever asked.
const GOOGLE = /^(?:[\w-]+\.)*(?:google\.(?:com|[a-z]{2}|com?\.[a-z]{2})|goo\.gl|g\.co|g\.page)$/i;
function ask(url, fetchImpl, options) {
  const target = new URL(url);
  target.protocol = 'https:';
  if (!GOOGLE.test(target.hostname) || target.port) throw Object.assign(new Error('not a Google address'), { reason: 'not a Google link' });
  return fetchImpl(target.href, options);
}

async function follow(url, fetchImpl) {
  let current = url;
  for (let hop = 0; hop < 4; hop += 1) {
    const seen = readMapsUrl(current);
    if (seen.cid || seen.point) return seen;
    const response = await ask(current, fetchImpl, { redirect: 'manual', signal: AbortSignal.timeout(8_000) });
    if (response.status >= 500 || response.status === 429) throw new Error(`Google answered ${response.status}`);
    const next = response.headers.get('location');
    if (!next) return seen;
    current = new URL(next, current).href;
  }
  return readMapsUrl(current);
}

/** { ok, lat, lng, name, nameTh, address, addressTh, phone, checkedAt } or { ok: false, reason }. */
export async function resolveLink(url, { fetchImpl = fetch, now = Date.now() } = {}) {
  const checkedAt = new Date(now).toISOString();
  try {
    const target = await follow(url, fetchImpl);
    const page = async (language) => {
      if (!target.cid) return null;
      const response = await ask(embedUrl(target.cid, language), fetchImpl, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`Google answered ${response.status}`);
      return readEmbedPage(await response.text(), target.cid);
    };
    const en = await page('en');
    const at = en?.point || target.point;
    if (!at) return { ok: false, reason: target.cid ? 'place not found' : 'no place in link', checkedAt };
    const th = en ? await page('th').catch(() => null) : null;
    return {
      ok: true, lat: at[0], lng: at[1],
      // The point is known but the place page could not be read: ask again later.
      ...(target.cid && !en ? { partial: true } : {}),
      name: en?.name || null, nameTh: th?.name || null,
      address: en?.address || null, addressTh: th?.address || null,
      phone: en?.phone || null, checkedAt,
    };
  } catch (error) {
    return { ok: false, reason: error.reason || (error.name === 'TimeoutError' ? 'timeout' : 'unreachable'), checkedAt };
  }
}

export function linksToOpen(urls, cache, now = Date.now()) {
  return [...new Set(urls.filter(Boolean).map(linkKey))].filter((key) => {
    const known = cache[key];
    if (!known || (known.ok && !known.partial)) return !known;
    return now - Date.parse(known.checkedAt) > (NETWORK.has(known.reason) ? RETRY_NETWORK_MS : RETRY_MS);
  });
}

async function postedLinks() {
  if (process.argv.includes('--snapshot')) {
    return ['public/data.json', 'public/feed.json'].flatMap((file) => JSON.parse(fs.readFileSync(file, 'utf8')).map((row) => row.mapsUrl));
  }
  const { createDataClient, closeDataClient } = await import('./lib/local_db.js');
  const { data, error } = await createDataClient().from('companions').select('maps_url').order('updated_at', { ascending: false, nullsFirst: false }).limit(5000);
  await closeDataClient();
  if (error) throw new Error(error.message);
  return data.map((row) => row.maps_url);
}

async function main() {
  const cache = readMapLinks();
  const todo = linksToOpen(await postedLinks(), cache).slice(0, MAX_PER_RUN);
  const stopAt = process.argv.includes('--snapshot') ? Infinity : Date.now() + RUN_MS;
  let found = 0;
  let opened = 0;
  let down = 0;
  for (const key of todo) {
    if (Date.now() > stopAt || down >= 3) break;
    const answer = await resolveLink(key);
    opened += 1;
    down = NETWORK.has(answer.reason) ? down + 1 : 0;
    if (answer.ok) found += 1;
    const kept = betterOf(cache[key], answer);
    cache[key] = kept === answer ? answer : { ...kept, checkedAt: answer.checkedAt };
    await sleep(PAUSE_MS);
  }
  if (opened) {
    const file = process.argv.includes('--snapshot') ? SEED_FILE : STATE_FILE;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const sorted = Object.fromEntries(Object.entries(cache).sort(([a], [b]) => (a < b ? -1 : 1)));
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(sorted, null, 1)}\n`);
    fs.renameSync(`${file}.tmp`, file);
  }
  console.log(`[map-links] opened ${opened} of ${todo.length}, placed ${found}, known ${Object.values(cache).filter((entry) => entry.ok).length} of ${Object.keys(cache).length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error('[map-links] failed:', error.message); process.exit(1); });
}
