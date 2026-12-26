// What the map page needs to know about a listing. Pure, so it can be tested
// without a browser. Nothing here invents a position: a listing whose address
// names only a province stays in the list and off the map.
import { isPlaceholderName, UNNAMED_VENUE } from './listing_contract.js';
import { distanceKm, isOpenAt, parseOpeningHours } from './mapAvailability.js';

/** Where a listing may be drawn: { coords, exact, radiusKm } or null. */
export function placeOf(listing) {
  const lat = Number.parseFloat(listing?.latitude);
  const lng = Number.parseFloat(listing?.longitude);
  // Outside Thailand is a bad geocode, not a place.
  if (!(lat >= 5 && lat <= 21 && lng >= 97 && lng <= 106)) return null;
  const level = listing.geoPrecision;
  if (level === undefined || level === 'exact') return { coords: [lat, lng], exact: true, radiusKm: 0 };
  if (level === 'tambon' || level === 'district') {
    return { coords: [lat, lng], exact: false, radiusKm: Number(listing.geoRadiusKm) || 0 };
  }
  return null;
}

const clock = (minutes) => {
  const m = minutes % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** { state: 'open'|'closed'|'unknown', allDay, at }, `at` being when it next changes. */
export function hoursNow(hours, now = Date.now()) {
  const range = parseOpeningHours(hours);
  if (!range) return { state: 'unknown', allDay: false, at: null };
  const open = isOpenAt(hours, new Date(now));
  const allDay = range.startMinutes === 0 && range.endMinutes === 1440;
  return { state: open ? 'open' : 'closed', allDay, at: allDay ? null : clock(open ? range.endMinutes : range.startMinutes) };
}

const unit = (listing, level, language) => {
  const entry = listing.geoUnit?.[level];
  if (!entry) return null;
  return (language === 'th' ? entry.th || entry.en : entry.en || entry.th) || null;
};

/**
 * The shop's name. When a post was headed by a hashtag or "now open", the name
 * is usually in its first lines: "🪷ร้านเรือนเจ้าคุณ นวดเพื่อสุขภาพ ☎️โทร…".
 * Null when there is none, so the page can say so in the reader's language.
 */
export function shopName(listing) {
  const name = String(listing.name || '').trim();
  if (name && name !== UNNAMED_VENUE && !isPlaceholderName(name)) return name;
  const candidate = String(listing.description || '').split(/[\p{Extended_Pictographic}\uFE0F\n"“”:]+/u)
    .map((part) => part.trim())
    .find((part) => part.length >= 4 && part.length <= 34 && /นวด|สปา|massage|\bspa\b/i.test(part) && !isPlaceholderName(part) && !/[.!]$|โปร|บริการ/.test(part));
  return candidate || null;
}

/** One row of the list, with its pin if it has one. */
export function toVenue(listing, { now = Date.now(), language = 'en', from = null } = {}) {
  const place = placeOf(listing);
  const province = unit(listing, 'province', language) || listing.city || null;
  const district = unit(listing, 'district', language);
  const hours = hoursNow(listing.hours, now);
  const postedAt = Date.parse(listing.postedAt || listing.updatedAt || '') || 0;
  const quiet = postedAt > 0 && now - postedAt > QUIET_MS; // no date is not silence
  return {
    id: String(listing.id),
    listing,
    name: shopName(listing),
    place,
    province,
    district,
    area: [district, province].filter(Boolean).join(', '),
    hours: quiet && hours.state !== 'unknown' ? { ...hours, state: 'quiet' } : hours,
    postedAt,
    quiet,
    distance: from && place ? distanceKm(from, place.coords) : null,
  };
}

const fold = (value) => String(value || '').normalize('NFKC').toLowerCase().replace(/[-\s]+/g, '');
/** Thai names have many Latin spellings: Lat Phrao, Lat Prao, Ladprao. */
const sound = (value) => fold(value).replace(/([pkt])h/g, '$1').replace(/d(?![aeiouy])/g, 't').replace(/([a-z])\1/g, '$1');

/** Every word must match somewhere; a phone number matches with or without dashes. */
export function matchesSearch(venue, query) {
  const words = String(query || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const { listing } = venue;
  const units = ['tambon', 'district', 'province'].flatMap((level) => [listing.geoUnit?.[level]?.en, listing.geoUnit?.[level]?.th]);
  const parts = [listing.name, listing.nameEn, listing.location, listing.address, listing.addressEn, listing.description, listing.phone, listing.city, ...units].filter(Boolean);
  const hay = fold(parts.join(' '));
  if (words.every((word) => hay.includes(fold(word)))) return true;
  // Whole words only, so a loose match on sound stays inside one word or name.
  const heard = parts.map((part) => ` ${part.split(/\s+/).map(sound).join(' ')} ${sound(part)} `).join('|');
  return words.every((word) => sound(word).length >= 3 && heard.includes(sound(word)));
}

/** Beyond this a shop is not "near". */
export const NEAR_KM = 50;

const RANK = { open: 0, unknown: 1, closed: 2, quiet: 1 };
/** A shop silent this long may have closed: it is listed last and never shown as open. */
export const QUIET_MS = 60 * 86_400_000;

/** Recent adverts before quiet shops. Then nearest first if we know where the reader is, else open, then recent. */
export function sortVenues(venues) {
  return [...venues].sort((a, b) => {
    if (a.quiet !== b.quiet) return a.quiet ? 1 : -1;
    if (a.distance != null || b.distance != null) return (a.distance ?? Infinity) - (b.distance ?? Infinity);
    return RANK[a.hours.state] - RANK[b.hours.state] || b.postedAt - a.postedAt;
  });
}

/** [{ key, label, count }] for the area picker: provinces, then their districts. */
export function areaOptions(venues) {
  const provinces = new Map();
  for (const { province, district } of venues) {
    if (!province) continue;
    if (!provinces.has(province)) provinces.set(province, { count: 0, districts: new Map() });
    const entry = provinces.get(province);
    entry.count += 1;
    if (district) entry.districts.set(district, (entry.districts.get(district) || 0) + 1);
  }
  const bySize = (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]);
  return [...provinces.entries()].sort(bySize).map(([province, { count, districts }]) => ({
    province,
    count,
    districts: [...districts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([district, n]) => ({ district, count: n })),
  }));
}

export function inArea(venue, key) {
  if (!key) return true;
  const [province, district] = key.split('|');
  return venue.province === province && (!district || venue.district === district);
}
