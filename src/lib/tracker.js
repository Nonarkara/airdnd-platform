// Saved listings, kept in this browser tab.
//
// This module used to send page views and clicks to Firestore, after asking
// ipapi.co where the visitor was. The database has refused every browser
// write since 2026-12-12, so each visit paid for a third-party IP lookup and
// a 340 KB library to record nothing, and Save stopped working because it
// waited for a write that could not succeed. Visitor counts need a
// server-side writer; until one exists nothing leaves the browser.
const SAVES_KEY = 'sabai_saves';
let memory = null;

function savedListings() {
  if (memory) return memory;
  try {
    memory = new Set(JSON.parse(sessionStorage.getItem(SAVES_KEY) || '[]').map(String));
  } catch {
    memory = new Set(); // private mode or a corrupt entry
  }
  return memory;
}

function persist() {
  try {
    sessionStorage.setItem(SAVES_KEY, JSON.stringify([...savedListings()]));
  } catch { /* storage unavailable: the in-memory set still works for this tab */ }
}

export function isListingSaved(listingId) {
  return savedListings().has(String(listingId));
}

export function saveListing(listingId) {
  savedListings().add(String(listingId));
  persist();
}

export function unsaveListing(listingId) {
  savedListings().delete(String(listingId));
  persist();
}
