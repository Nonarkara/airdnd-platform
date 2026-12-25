// Where the resolved Google Maps links are kept. See scripts/resolve_map_links.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { linkKey } from '../../src/lib/maps_link.js';

export const SEED_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'map_links.json');
export const STATE_FILE = path.join(process.env.AIRDND_STATE_DIR || '/Volumes/Data/AirDnD/state', 'map_links.json');

const read = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };

const worth = (entry) => (!entry ? 0 : !entry.ok ? 1 : entry.partial ? 2 : 3);
/** The later answer, unless it knows less: Google being down never erases a place. */
export const betterOf = (before, after) => (worth(after) >= worth(before) ? after : before);

export function readMapLinks() {
  const seed = read(SEED_FILE);
  const state = read(STATE_FILE);
  return Object.fromEntries([...new Set([...Object.keys(seed), ...Object.keys(state)])]
    .map((key) => [key, betterOf(seed[key], state[key])]));
}

/** Adds mapsPlace to every listing whose link has been opened. */
export function attachMapPlaces(listings, links = readMapLinks()) {
  return listings.map((listing) => {
    const place = listing.mapsUrl ? links[linkKey(listing.mapsUrl)] : null;
    if (!place?.ok) return listing;
    return { ...listing, mapsPlace: { lat: place.lat, lng: place.lng, name: place.name, nameTh: place.nameTh, address: place.address, addressTh: place.addressTh, phone: place.phone } };
  });
}
