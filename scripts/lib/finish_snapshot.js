// The last step before data.json is written: adverts become shops, and each
// shop shows each picture once, whatever file name it was reposted under.
import { buildAdminIndex } from './geo_index.js';
import { attachMapPlaces } from './map_links.js';
import { prepareAdminIndex } from '../../src/lib/place_resolver.js';
import { buildShops } from '../../src/lib/shops.js';
import { isHiddenPhoto, isListingMediaSafe } from '../../src/lib/listings.js';
import { pictureKey, uniquePhotos } from '../../src/lib/photo_identity.js';

export const PHOTOS_PER_SHOP = Number(process.env.SNAPSHOT_PHOTOS_PER_LISTING || 24);

/**
 * One address per picture, in the order given. Of several saves of a picture
 * the one this shop posted last is kept: a shop that reposts a photo with the
 * face covered has said which it wants shown.
 */
function photosOf(shop, canonical) {
  const kept = new Map();
  for (const url of uniquePhotos([...(shop.allPhotoUrls || []), shop.imageUrl].filter(Boolean))) {
    const photo = canonical.get(url) || { url, picture: pictureKey(url), posted: 0 };
    const other = kept.get(photo.picture);
    if (!other) kept.set(photo.picture, photo);
    else if (photo.posted > other.posted) kept.set(photo.picture, photo); // same place in the order
  }
  return [...kept.values()].map((photo) => photo.url).filter((url) => !isHiddenPhoto(url));
}

/** @param canonical Map from photo_library.canonicalPhotos; empty when there is no library. */
export function finishSnapshot(listings, { canonical = new Map(), links } = {}) {
  const { shops, dropped } = buildShops(attachMapPlaces(listings, links), prepareAdminIndex(buildAdminIndex()));

  // Photos of a flagged shop are not published at all: the browser hiding them is not enough.
  const photos = shops.map((shop) => (isListingMediaSafe(shop) ? photosOf(shop, canonical) : []));
  // A picture used by three or more shops is a stock banner, not a photo of any of them.
  const uses = new Map();
  photos.flat().forEach((url) => uses.set(pictureKey(url), (uses.get(pictureKey(url)) || 0) + 1));

  return {
    dropped: dropped.length,
    listings: shops.map((shop, i) => {
      const shown = photos[i].filter((url) => uses.get(pictureKey(url)) < 3).slice(0, PHOTOS_PER_SHOP);
      return {
        ...shop, city: shop.geoUnit?.province?.en || shop.city, isSafeImage: isListingMediaSafe(shop),
        imageUrl: shown[0] || null, allPhotoUrls: shown,
      };
    }),
  };
}
