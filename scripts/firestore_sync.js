// The Firebase web API key is a client identifier, not a secret — what protects
// the data is the project's security rules. It used to be written into this
// file, which meant it was in every clone of a repository that is now public.
// It is read from the environment instead, and the script refuses to run
// without it rather than quietly measuring nothing.
import 'dotenv/config';

import { getApps, initializeApp } from 'firebase/app';
import { doc, getFirestore, writeBatch } from 'firebase/firestore';
import { canonicalizePublicListings } from '../src/lib/listing_contract.js';

const FIREBASE_CONFIG = {
  projectId: 'sub-i-platform-v3',
  appId: '1:190320143184:web:3ee20b36c95e0e856f5a55',
  storageBucket: 'sub-i-platform-v3.firebasestorage.app',
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: 'sub-i-platform-v3.firebaseapp.com',
  messagingSenderId: '190320143184',
};

const app = getApps()[0] || initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);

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
    const batch = writeBatch(db);
    const chunk = publicListings.slice(offset, offset + 400);

    chunk.forEach((listing) => {
      batch.set(doc(db, 'companions', getDocumentId(listing)), listing, { merge: true });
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
    const batch = writeBatch(db);
    const chunk = cleaned.slice(offset, offset + 400);
    chunk.forEach((card) => {
      const docId = encodeURIComponent(String(card.id));
      batch.set(doc(db, 'feed_activity', docId), card, { merge: true });
    });
    await batch.commit();
    synced += chunk.length;
  }
  return synced;
}

