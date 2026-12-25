// The database is closed to client keys, so this script authenticates as a
// service account — an identity with a role, not a string the whole world can
// read. The credential file is named by FIREBASE_ADMIN_CREDENTIALS and lives
// outside the repository; without it the script fails loudly rather than
// quietly measuring nothing.
import 'dotenv/config';

import fs from 'fs';
import path from 'path';
import { createDataClient, closeDataClient } from './lib/local_db.js';
import { rewriteMediaUrl } from '../src/lib/media.js';
import dotenv from 'dotenv';
import { finishSnapshot } from './lib/finish_snapshot.js';
import { canonicalPhotos } from './lib/photo_library.js';
import { canonicalizePublicListings, publicListingPhotos, validatePublicListing } from '../src/lib/listing_contract.js';

dotenv.config();


let rawData = [];
try {
  const db = createDataClient();
  const { data, error } = await db
    .from('companions')
    .select('*')
    .order('updated_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  rawData = data || [];
  console.log(`Pulled ${rawData.length} companions from local Postgres`);
} catch (dbErr) {
  console.error(`Could not refresh snapshot from local Postgres: ${dbErr.message}`);
  process.exit(1);
} finally {
  await closeDataClient();
}

// Bridge until the Telegram intake runs on the M3: the old cloud worker still
// writes fresh posts to Firestore (not to Postgres). Merge only the Firestore
// docs posted after the newest Postgres row, so the snapshot is never staler
// than the intake. Disable with SNAPSHOT_FIRESTORE_DELTA=0.
if (process.env.SNAPSHOT_FIRESTORE_DELTA !== '0') {
  const latestPg = rawData.reduce((max, row) => {
    const t = Date.parse(row.updated_at || row.created_at || 0);
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  try {
    const { firestore, readAll } = await import('./lib/firestore-admin.js');
    const since = new Date(latestPg || 0).toISOString();
    const rows = await readAll(firestore().collection('companions').where('postedAt', '>', since));
    const fresh = rows.map((r) => ({ ...r.data, id: r.data.id || r.id }));
    console.log(`Merged ${fresh.length} Firestore doc(s) posted after ${since}`);
    rawData = [...rawData, ...fresh];
  } catch (fsErr) {
    console.warn(`Firestore delta skipped: ${fsErr.message}`);
  }
}

const publicListings = canonicalizePublicListings(rawData, { source: 'snapshot', allowUnverified: true })
  .filter((listing) => validatePublicListing(listing).ok);
console.log(`Canonicalized ${publicListings.length} unique parlour listings`);

function createImageIndex() {
  const imageRoot = path.join(process.cwd(), 'public', 'images');
  const byBasename = new Map();

  function visit(dir) {
    if (!fs.existsSync(dir)) {
      return;
    }

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const entryPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(entryPath);
      } else {
        byBasename.set(entry.name, `/${path.relative(path.join(process.cwd(), 'public'), entryPath)}`);
      }
    }
  }

  visit(imageRoot);
  return byBasename;
}

const imageIndex = createImageIndex();

function deployablePhotoUrl(url) {
  if (!url || typeof url !== 'string') {
    return null;
  }

  if (url.startsWith('/images/')) {
    return fs.existsSync(path.join(process.cwd(), 'public', url)) ? url : null;
  }

  if (url.startsWith('/photos/')) {
    return imageIndex.get(path.basename(url)) || null;
  }

  // Legacy Supabase storage URLs map 1:1 onto the airdnd-media Pages project.
  return rewriteMediaUrl(url);
}

function deployablePhotoUrls(urls) {
  if (!Array.isArray(urls)) {
    return [];
  }

  return [...new Set(urls.map(deployablePhotoUrl).filter(Boolean))];
}

// Per-listing credibility score (see research/findings-2026-05-02.md §5).
// Composite of mention volume, contact channel breadth, photo count,
// description quality, and recency. Range [0, 100]. Used as default sort
// on the directory and exposed on each card.
function computeCredibility(listing) {
  const mc = Number(listing.mentionCount) || 0;
  const photos = Array.isArray(listing.allPhotoUrls) ? listing.allPhotoUrls.length
    : Array.isArray(listing.photo_urls) ? listing.photo_urls.length : 0;
  const descLen = (listing.description || '').length;
  const ageDays = (Date.now() - new Date(listing.updatedAt || listing.createdAt || Date.now()).getTime()) / 86_400_000;
  const score =
    Math.min(25, Math.log2(1 + mc) * 5)
    + Math.min(12, Math.log2(1 + photos) * 3)
    + (listing.phone ? 10 : 0)
    + (listing.lineUrl ? 8 : 0)
    + (listing.mapsUrl ? 6 : 0)
    + (Number.isFinite(listing.latitude) && listing.latitude != null ? 8 : 0)
    + Math.min(12, descLen / 30)
    + Math.max(0, 12 - ageDays * 0.2);
  return Math.max(0, Math.min(100, +score.toFixed(1)));
}

function getSnapshotFreshnessValue(listing) {
  const value = listing?.postedAt || listing?.updatedAt || listing?.createdAt;
  const timestamp = value ? new Date(value).getTime() : 0;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function projectDirectoryMedia(listing) {
  const { imageUrl, allPhotoUrls } = publicListingPhotos(listing);
  return {
    imageUrl: deployablePhotoUrl(imageUrl),
    allPhotoUrls: deployablePhotoUrls(allPhotoUrls),
  };
}

const slimListings = publicListings.map((listing) => ({
  id: listing.id,
  canonicalKey: listing.canonicalKey,
  name: listing.name,
  age: listing.age,
  location: listing.location,
  city: listing.city,
  priceLabel: listing.priceLabel,
  priceValue: listing.priceValue,
  description: listing.description,
  tags: listing.tags,
  metrics: listing.metrics,
  ...projectDirectoryMedia(listing),
  rating: listing.rating,
  reviews: listing.reviews,
  updatedAt: listing.updatedAt,
  postedAt: listing.postedAt,
  // Carried into the snapshot to power the modal "Community Signal" section:
  // first-seen timestamp + Gemini-extracted feedback + community tags.
  createdAt: listing.createdAt,
  userFeedbackSummary: listing.userFeedbackSummary,
  serviceTags: listing.serviceTags,
  sourceChannel: listing.sourceChannel,
  sourceTarget: listing.sourceTarget,
  phone: listing.phone,
  hours: listing.hours,
  lineUrl: listing.lineUrl,
  telegramUrl: listing.telegramUrl,
  mapsUrl: listing.mapsUrl,
  latitude: listing.latitude,
  longitude: listing.longitude,
  isSafeImage: listing.isSafeImage,
  mentionCount: listing.mentionCount,
  aliasNames: Array.isArray(listing.aliasNames) ? listing.aliasNames : [],
  aliasCount: listing.aliasCount || ((listing.aliasNames?.length || 0) + 1),
  credibility: computeCredibility(listing),
})).sort((left, right) => {
  const timestampDelta = getSnapshotFreshnessValue(right) - getSnapshotFreshnessValue(left);
  if (timestampDelta !== 0) {
    return timestampDelta;
  }
  return Number(right.id || 0) - Number(left.id || 0);
});

// Without the photo library the snapshot still ships; copies are then told
// apart by Telegram's photo id alone.
const canonical = await canonicalPhotos(createDataClient(), slimListings.flatMap((listing) => listing.allPhotoUrls))
  .catch((error) => { console.warn(`Photo library not used: ${error.message}`); return new Map(); });
await closeDataClient();
const { listings: shops, dropped } = finishSnapshot(slimListings, { canonical });

// An empty or half-empty table means the database is wrong, not that the
// shops closed. Keep the last good directory; the publisher reports the failure.
const previousCount = (() => {
  try { return JSON.parse(fs.readFileSync('public/data.json', 'utf8')).length; } catch { return 0; }
})();
if (shops.length === 0 || (shops.length < previousCount / 2 && process.env.SNAPSHOT_ALLOW_SHRINK !== '1')) {
  console.error(`Refusing to replace ${previousCount} listings with ${shops.length}. Set SNAPSHOT_ALLOW_SHRINK=1 if this is intended.`);
  process.exit(1);
}

fs.writeFileSync('public/data.json', JSON.stringify(shops, null, 2));
console.log(`Refreshed public/data.json: ${shops.length} shops, ${shops.filter((shop) => shop.geoPrecision === 'exact').length} at an exact address; ${dropped} adverts gave no phone, LINE or address`);
