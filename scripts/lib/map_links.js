// Where the resolved Google Maps links are kept. See scripts/resolve_map_links.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { linkKey } from '../../src/lib/maps_link.js';

export const SEED_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'map_links.json');
export const STATE_FILE = path.join(process.env.AIRDND_STATE_DIR || '/Volumes/Data/AirDnD/state', 'map_links.json');

const read = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };

export function readMapLinks() {
  const seed = read(SEED_FILE);
  const state = read(STATE_FILE);
  // A later failure (Google down for an hour) never erases a known place.
  return Object.fromEntries([...new Set([...Object.keys(seed), ...Object.keys(state)])]
    .map((key) => [key, state[key]?.ok || !seed[key]?.ok ? state[key] || seed[key] : seed[key]]));
}

/** Adds mapsPlace to every listing whose link has been opened. */
export function attachMapPlaces(listings, links = readMapLinks()) {
  return listings.map((listing) => {
    const place = listing.mapsUrl ? links[linkKey(listing.mapsUrl)] : null;
    if (!place?.ok) return listing;
    return { ...listing, mapsPlace: { lat: place.lat, lng: place.lng, name: place.name, nameTh: place.nameTh, address: place.address, addressTh: place.addressTh, phone: place.phone } };
  });
}
