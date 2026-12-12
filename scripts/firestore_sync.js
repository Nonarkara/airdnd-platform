// The database is closed to client keys, so this script authenticates as a
// service account — an identity with a role, not a string the whole world can
// read. The credential file is named by FIREBASE_ADMIN_CREDENTIALS and lives
// outside the repository; without it the script fails loudly rather than
// quietly measuring nothing.
import 'dotenv/config';

import { firestore } from './lib/firestore-admin.js';

import { canonicalizePublicListings } from '../src/lib/listing_contract.js';

const db = firestore();

function stripUndefined(value) {
  if (Array.isArray(value)) {
    return value.map(stripUndefined);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, nestedValue]) => nestedValue !== undefined)
        .map(([key, nestedValue]) => [key, stripUndefined(nestedValue)]),
    );
  }

  return value;
}

function getDocumentId(listing) {
  const identity = listing.id ?? listing.canonicalKey;
  return identity == null ? null : encodeURIComponent(String(identity));
}

export async function syncListingsToFirestore(listings) {
  const publicListings = canonicalizePublicListings(listings, { source: 'supabase', allowUnverified: true })
    .map(stripUndefined)
    .filter((listing) => getDocumentId(listing));

  let synced = 0;
  for (let offset = 0; offset < publicListings.length; offset += 400) {
    const batch = db.batch();
    const chunk = publicListings.slice(offset, offset + 400);

    chunk.forEach((listing) => {
      batch.set(db.doc('companions/' + getDocumentId(listing)), listing, { merge: true });
    });

    await batch.commit();
    synced += chunk.length;
  }

  return synced;
}

export async function syncFeedToFirestore(feedCards) {
  if (!Array.isArray(feedCards) || feedCards.length === 0) return 0;
  const cleaned = feedCards.slice(0, 400).map(stripUndefined);
  let synced = 0;
  for (let offset = 0; offset < cleaned.length; offset += 400) {
    const batch = db.batch();
    const chunk = cleaned.slice(offset, offset + 400);
    chunk.forEach((card) => {
      const docId = encodeURIComponent(String(card.id));
      batch.set(db.doc('feed_activity/' + docId), card, { merge: true });
    });
    await batch.commit();
    synced += chunk.length;
  }
  return synced;
}

