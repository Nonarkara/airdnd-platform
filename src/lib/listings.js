// Which of a listing's photos may be shown.
import hidden from './hidden_media.json' with { type: 'json' };
import { isFlaggedUnsafe } from './listing_contract.js';

const HIDDEN_PHONES = new Set(hidden.phones);
const HIDDEN_PHOTOS = new Set(hidden.photos);
/** True for a number, or a list of numbers, that a person has hidden. */
export const isHiddenPhone = (phone) => String(phone || '').split(/[\s,/]+/).some((part) => HIDDEN_PHONES.has(part.replace(/\D/g, '').slice(-9)));
export const isHiddenPhoto = (url) => HIDDEN_PHOTOS.has(String(url || '').match(/[0-9a-f]{64}/)?.[0]);

const UNSAFE_VISUAL_TAGS = new Set([
  'Adult Entertainment',
  'Adult Services',
  'Erotic Massage',
  'Escort',
  'Model',
  'Young Talent',
]);

const UNSAFE_VISUAL_RE =
  /(?:adult|erotic|escort|full\s*service|xxx|porn|nude|naked|onlyfans|18\+|vip\s*group|งานแรง|งานครบ|บริการพิเศษ|เสียว|เสร[็้]จ|อม(?:ไม่)?อั้?น|อมไม|จบ\s*\d{3,5}|โป้|โป๊|กลุ่มลับ|คลิป(?:โป้|โป๊|ลับ))/i;

export function getListingGalleryUrls(listing) {
  if (!listing) return [];

  // Hero image first (pipeline rotates it to the latest post's photo), then the
  // archived photo arrays reversed so newest uploads lead — never the same
  // first-ever photo forever.
  const urls = [
    listing.imageUrl,
    listing.image_url,
    ...(Array.isArray(listing.allPhotoUrls) ? [...listing.allPhotoUrls].reverse() : []),
    ...(Array.isArray(listing.photo_urls) ? [...listing.photo_urls].reverse() : []),
  ];

  return [...new Set(
    urls
      .filter(Boolean)
      .map((url) => String(url).trim())
      .filter((url) => url && !url.startsWith('/mockups/')),
  )];
}

export function hasUnsafeVisualSignal(listing) {
  const tags = [
    ...(Array.isArray(listing?.tags) ? listing.tags : []),
    ...(Array.isArray(listing?.serviceTags) ? listing.serviceTags : []),
    ...(Array.isArray(listing?.service_tags) ? listing.service_tags : []),
  ].map((tag) => String(tag).trim());

  if (tags.some((tag) => UNSAFE_VISUAL_TAGS.has(tag))) {
    return true;
  }

  const text = [
    listing?.name,
    listing?.location,
    listing?.description,
    listing?.rawText,
    listing?.raw_text,
    ...tags,
  ].filter(Boolean).join(' ');

  return UNSAFE_VISUAL_RE.test(text);
}

export function isListingMediaSafe(listing) {
  return !isHiddenPhone(listing?.phone) && !isFlaggedUnsafe(listing?.isSafeImage) && !isFlaggedUnsafe(listing?.is_safe_image) && !hasUnsafeVisualSignal(listing);
}

export function getSafeListingGalleryUrls(listing) {
  if (!isListingMediaSafe(listing)) return [];
  return getListingGalleryUrls(listing);
}
