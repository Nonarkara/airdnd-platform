import { db } from './firebase.js';
import { collection, addDoc } from 'firebase/firestore';

const SESSION_KEY = 'sabai_session_id';
const GEO_KEY = 'sabai_geo';
const TRACKING_KEY = 'sabai_tracking_disabled';
let sessionId = null;
let geo = null;
let trackingDisabled = sessionStorage.getItem(TRACKING_KEY) === '1';

function getSessionId() {
  if (sessionId) return sessionId;
  try {
    sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      // crypto.randomUUID() is available in all modern browsers but
      // throws in a few contexts: Safari ITP private mode, certain
      // embedded WebViews, and any page where `window.crypto` has been
      // disabled by a privacy extension. Fall back to a timestamp+random
      // string so the rest of the app keeps working.
      sessionId = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch (storageError) {
    // sessionStorage throws in Safari private mode and when storage
    // quotas are exceeded. We can still keep a per-tab id in memory.
    sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return sessionId;
}

function coarseLocation(data) {
  return { country: data.country_name || data.country || null, city: data.city || null };
}

async function fetchGeo() {
  try {
    const cached = sessionStorage.getItem(GEO_KEY);
    if (cached) {
      geo = coarseLocation(JSON.parse(cached));
      // Rewrite caches from before the telemetry fields were reduced.
      sessionStorage.setItem(GEO_KEY, JSON.stringify(geo));
      return;
    }
  } catch {
    try { sessionStorage.removeItem(GEO_KEY); } catch { /* storage unavailable */ }
  }

  try {
    const resp = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(2000) });
    if (!resp.ok) return;
    geo = coarseLocation(await resp.json());
    try { sessionStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch { /* storage unavailable */ }
  } catch {
    geo = null;
  }
}

function disableTracking() {
  trackingDisabled = true;
  try { sessionStorage.setItem(TRACKING_KEY, '1'); } catch { /* storage unavailable */ }
}

function basePayload() {
  return {
    session_id: getSessionId(),
    referrer: document.referrer.split(/[?#]/, 1)[0] || null,
    user_agent: navigator.userAgent || null,
    language: navigator.language || null,
    screen_w: screen.width || null,
    screen_h: screen.height || null,
    country: geo?.country || null,
    city: geo?.city || null,
    created_at: new Date().toISOString(),
  };
}

async function insertPageView(payload) {
  try {
    await addDoc(collection(db, 'page_views'), payload);
  } catch (error) {
    // The write is refused: this database is closed to client keys, because
    // the key is in a public repository's history. The tracker is not broken —
    // it stops itself after the first refusal rather than asking the API the
    // same question on every page. Analytics from the browser are therefore
    // not being collected; they need a server-side writer to come back.
    disableTracking();
  }
}

export function trackPageView(page) {
  if (trackingDisabled) return;
  insertPageView({ ...basePayload(), page, event_type: 'pageview' }).catch(() => {});
}

export function trackListingClick(listingId) {
  if (trackingDisabled) return;
  insertPageView({
    ...basePayload(),
    page: window.location.hash || '/',
    listing_id: listingId,
    event_type: 'listing_click',
  }).catch(() => {});
}

function endSession() {
  if (trackingDisabled) return;
  insertPageView({
    ...basePayload(),
    page: window.location.hash || '/',
    event_type: 'session_end',
  }).catch(() => {});
}

// --- Demand signals (Phase 1: The Whisper) ---

const SAVES_KEY = 'sabai_saves';
let signalsDisabled = false;

function getSavedListings() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SAVES_KEY) || '[]'));
  } catch { return new Set(); }
}

function persistSaves(set) {
  sessionStorage.setItem(SAVES_KEY, JSON.stringify([...set]));
}

export function isListingSaved(listingId) {
  return getSavedListings().has(listingId);
}

export async function trackSignal(listingId, signalType, payload = {}) {
  if (trackingDisabled || signalsDisabled) return false;
  try {
    await addDoc(collection(db, 'signals'), {
      session_id: getSessionId(),
      listing_id: listingId,
      signal_type: signalType,
      payload,
      country: geo?.country || null,
      city: geo?.city || null,
      created_at: new Date().toISOString(),
    });
    if (signalType === 'save') {
      const saves = getSavedListings();
      saves.add(listingId);
      persistSaves(saves);
    }
    return true;
  } catch { 
    signalsDisabled = true;
    return false; 
  }
}

export async function unsaveSignal(listingId) {
  const saves = getSavedListings();
  saves.delete(listingId);
  persistSaves(saves);
}

export async function initSession() {
  if (trackingDisabled) return;
  getSessionId();
  await fetchGeo();

  trackPageView(window.location.hash || '/');

  window.addEventListener('hashchange', () => {
    trackPageView(window.location.hash || '/');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') endSession();
  });
  window.addEventListener('beforeunload', endSession);
}
