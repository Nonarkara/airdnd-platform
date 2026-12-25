// The last step before data.json is written: adverts become shops, and each
// shop shows each picture once, whatever file name it was reposted under.
import { buildAdminIndex } from './geo_index.js';
import { attachMapPlaces } from './map_links.js';
import { prepareAdminIndex } from '../../src/lib/place_resolver.js';
import { buildShops } from '../../src/lib/shops.js';
import { pictureKey, uniquePhotos } from '../../src/lib/photo_identity.js';

export const PHOTOS_PER_SHOP = Number(process.env.SNAPSHOT_PHOTOS_PER_LISTING || 24);

/** @param canonical Map from photo_library.canonicalPhotos; empty when there is no library. */
export function finishSnapshot(listings, { canonical = new Map(), links } = {}) {
  const { shops, dropped } = buildShops(attachMapPlaces(listings, links), prepareAdminIndex(buildAdminIndex()));

  const one = (url) => canonical.get(url)?.url || url;
  const photosOf = shops.map((shop) => uniquePhotos([...(shop.allPhotoUrls || []), shop.imageUrl].filter(Boolean).map(one)));
  // A picture used by three or more shops is a stock banner, not a photo of any of them.
  const uses = new Map();
  photosOf.flat().forEach((url) => uses.set(pictureKey(url), (uses.get(pictureKey(url)) || 0) + 1));

  return {
    dropped: dropped.length,
    listings: shops.map((shop, i) => {
      const photos = photosOf[i].filter((url) => uses.get(pictureKey(url)) < 3).slice(0, PHOTOS_PER_SHOP);
      return { ...shop, city: shop.geoUnit?.province?.en || shop.city, imageUrl: photos[0] || null, allPhotoUrls: photos };
    }),
  };
}
