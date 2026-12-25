// Which of a listing's photos may be shown.
import { isFlaggedUnsafe } from './listing_contract.js';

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
  return !isFlaggedUnsafe(listing?.isSafeImage) && !isFlaggedUnsafe(listing?.is_safe_image) && !hasUnsafeVisualSignal(listing);
}

export function getSafeListingGalleryUrls(listing) {
  if (!isListingMediaSafe(listing)) return [];
  return getListingGalleryUrls(listing);
}
