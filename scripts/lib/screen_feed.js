// feed.json is public too: a card may only carry photos the directory would show.
import { isHiddenPhoto, isListingMediaSafe } from '../../src/lib/listings.js';
import { normalizePhone } from '../../src/lib/normalization.js';
import { phoneInText } from '../../src/lib/market_stats.js';

const numbers = (value) => String(value || '').split(/[\s,/]+/).map(normalizePhone).filter(Boolean);

/** @param shops the listings in data.json, which carry each shop's verdict. */
export function screenFeed(cards, shops) {
  const flagged = shops.filter((shop) => !isListingMediaSafe(shop));
  const flaggedIds = new Set(flagged.map((shop) => shop.id));
  const flaggedNumbers = new Set(flagged.flatMap((shop) => numbers(shop.phone)));
  return cards.map((card) => {
    const phone = card.phone || phoneInText(card.description);
    const safe = isListingMediaSafe({ ...card, phone }) && !flaggedIds.has(card.linkedCompanionId)
      && !numbers(phone).some((number) => flaggedNumbers.has(number));
    const photoUrls = safe ? (card.photoUrls || []).filter((url) => !isHiddenPhoto(url)) : [];
    return { ...card, photoUrls, photoCount: photoUrls.length, primaryPhoto: photoUrls[0] || null };
  });
}
