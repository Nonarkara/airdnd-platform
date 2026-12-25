// From cleaned adverts to shops: the shop's own map link decides its name,
// address and position; two entries at one door become one; an entry nobody
// could call, message or visit is an advert, not a shop. Pure.
import { extractRates } from './market_stats.js';
import { assessPoint, haversineKm, placeListings, resolveListingPlace, resolvePlace } from './place_resolver.js';
import { isPlaceholderName } from './listing_contract.js';
import { uniquePhotos } from './photo_identity.js';

const GENERIC_NAME = /^(?:unnamed venue|relax society|open ?chat|เทเรแกรม|telegram|line|g\.co|https?:|@|#|นวดใกล้ฉัน|หมอนวด|นวดน้ำมัน|เรื่องนวด|ร้านสปาและนวด)|จำนวนจำกัด/i;
const NOT_A_SHOP = /ได้รับคำเชิญ|detergent|crypto/i;
// "น้อง พอลล่า" is a person. People are never listed.
const PERSON = /^(?:น้อง|พี่|คุณ|สาว|นางฟ้า)\s*\S+/;

/** Every dialable Thai number in a phone field, digits only. */
const DIALABLE = /(?<!\d)(?:\+?66[\s.-]?|0)(?:[689](?:[\s.-]?\d){8}|[2-7](?:[\s.-]?\d){7})(?!\d)/g;
export function phonesOf(value) {
  return [...new Set((String(value || '').match(DIALABLE) || []).map((raw) => raw.replace(/\D/g, '').replace(/^66/, '0')))];
}

/** Styled letters to plain ones, without splitting the Thai vowel ำ in two. */
const tidy = (value) => String(value || '').normalize('NFKC').replace(/\u0E4D\u0E32/g, '\u0E33');

export function cleanName(name) {
  const text = tidy(name)
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200B-\u200D]/gu, ' ')
    .replace(/open now|now open|เปิดแล้ววันนี้/gi, ' ')
    .replace(/\s*(?:พิกัด|📍).*$/u, '')
    .replace(/\s+/g, ' ').trim();
  return !text || GENERIC_NAME.test(text) || isPlaceholderName(text) ? null : text;
}

const bare = (value) => String(value || '').normalize('NFKC').toLowerCase()
  .replace(/นวดเพื่อสุขภาพ|นวดแผนไทย|massage|สาขา|ร้าน|\bspa\b|สปา|นวด/g, '').replace(/[^\p{L}\p{N}]/gu, '');

const MASSAGE = /นวด|สปา|massage|\bspa\b|sauna|ซาวน่า|onsen|ออนเซ็น|wellness|เพื่อสุขภาพ|therap/i;

/**
 * Where does the shop's link lead?
 *   'shop'  to the shop: the phone or name agrees, or it is a massage business in the right area
 *   'spot'  to something else in the right area, often the nearest station: the point helps, the name is not the shop's
 *   null    to a place the advert contradicts
 */
function linkLeadsTo(listing, place, named) {
  const phones = phonesOf(listing.phone);
  if (phonesOf(place.phone).some((phone) => phones.includes(phone))) return 'shop';
  const posted = bare(listing.name);
  const google = bare(`${place.nameTh || ''}${place.name || ''}`);
  if (posted.length >= 3 && google.includes(posted)) return 'shop';
  if (assessPoint([place.lat, place.lng], named) === 'contradicted') return null;
  return MASSAGE.test(`${place.name || ''} ${place.nameTh || ''}`) ? 'shop' : 'spot';
}

const unitOf = (place) => (place ? Object.fromEntries(['province', 'district', 'tambon']
  .map((level) => [level, place[level] ? { code: place[level].code, th: place[level].th, en: place[level].en } : null])) : null);

/** Google writes "MG7F+V7J The shop, 12/3 Soi X, Bangkok 10260, Thailand": keep the part that helps. */
function tidyAddress(value, name) {
  let text = String(value || '');
  if (name) text = text.split(name).join(' ');
  return text.replace(/^[\s,]*[2-9A-Z]{4}\+[2-9A-Z]{2,3}/, '').replace(/[,\s]*(?:Thailand|ประเทศไทย|\sไทย)\s*$/i, '')
    .replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '') || null;
}

/** The district of a point: the one whose nearest subdistrict centre is closest. */
function nearestPlace([lat, lng], index) {
  let best = null;
  for (const tambons of index.tambonsByDistrict.values()) {
    for (const tambon of tambons) {
      const km = haversineKm([lat, lng], [tambon.lat, tambon.lng]);
      if (km < 12 && (!best || km < best.km)) best = { km, tambon };
    }
  }
  if (!best) return null;
  const district = index.districts.get(best.tambon.districtCode);
  return { province: index.provinces.get(best.tambon.provinceCode), district, tambon: null };
}

function placeShop(listing, index, fallback) {
  const place = listing.mapsPlace;
  const base = { ...listing, name: cleanName(listing.name), phone: phonesOf(listing.phone).join(' ') || null, ...fallback };
  delete base.mapsPlace;
  const leads = place && linkLeadsTo(listing, place, resolveListingPlace(listing, index));
  if (!leads) return base;
  const written = resolvePlace(place.addressTh || place.address || '', index);
  const unit = written?.district ? written : nearestPlace([place.lat, place.lng], index) || written;
  const door = {
    latitude: place.lat, longitude: place.lng,
    geoPrecision: 'exact', geoRadiusKm: 0.02, geoSource: leads === 'shop' ? 'maps-place' : 'maps-spot', geoUnit: unitOf(unit) || base.geoUnit, geoNote: null,
  };
  if (leads === 'spot') return { ...base, ...door };
  return {
    ...base,
    name: place.nameTh || place.name || base.name,
    nameEn: place.name && place.name !== place.nameTh ? place.name : null,
    address: tidyAddress(place.addressTh || place.address, place.nameTh || place.name),
    addressEn: tidyAddress(place.address, place.name),
    phone: phonesOf(listing.phone).join(' ') || phonesOf(place.phone).join(' ') || null,
    ...door,
  };
}

const time = (listing) => Date.parse(listing.postedAt || listing.updatedAt || listing.createdAt || '') || 0;

function merge(group) {
  if (group.length === 1) return group[0];
  const [first, ...rest] = [...group].sort((a, b) => time(b) - time(a));
  const pick = (key) => first[key] || rest.map((row) => row[key]).find(Boolean) || first[key];
  return {
    ...first,
    ...Object.fromEntries(['name', 'nameEn', 'address', 'addressEn', 'hours', 'lineUrl', 'telegramUrl', 'priceLabel', 'priceValue', 'description', 'imageUrl'].map((key) => [key, pick(key)])),
    phone: [...new Set(group.flatMap((row) => phonesOf(row.phone)))].join(' ') || first.phone,
    // One unsafe entry keeps the merged shop's photos hidden.
    isSafeImage: group.every((row) => row.isSafeImage !== false),
    allPhotoUrls: uniquePhotos(group.flatMap((row) => row.allPhotoUrls || [])),
    mentionCount: group.reduce((sum, row) => sum + (Number(row.mentionCount) || 0), 0),
    aliasIds: rest.map((row) => row.id),
  };
}

/** A price is shown only if the advert's own words state it, by the rule the statistics use. */
function withPrintedPrice(shop) {
  if (!shop.priceValue || extractRates(shop.description).some((rate) => rate.baht === shop.priceValue)) return shop;
  return { ...shop, priceValue: null, priceLabel: null };
}

/**
 * A LINE link that three or more shops carry belongs to whoever posts for them,
 * and /ti/g links invite to a group chat. Neither reaches the shop.
 */
function withoutSharedLine(shops) {
  const id = (url) => String(url || '').replace(/[?#].*$/, '').replace(/^.*?\/ti\//, '').replace('~', '');
  const uses = new Map();
  shops.forEach((shop) => shop.lineUrl && uses.set(id(shop.lineUrl), (uses.get(id(shop.lineUrl)) || 0) + 1));
  return shops.map((shop) => (shop.lineUrl && (uses.get(id(shop.lineUrl)) >= 3 || /^g2?\//.test(id(shop.lineUrl))) ? { ...shop, lineUrl: null } : shop));
}

export function buildShops(listings, index) {
  const verdicts = placeListings(listings, index);
  const placed = listings
    .filter((listing) => !NOT_A_SHOP.test(`${listing.name} ${listing.description || ''}`.slice(0, 200)))
    .map((listing) => placeShop(listing, index, verdicts.get(listing.id)))
    .filter((shop) => shop.geoSource === 'maps-place' || !PERSON.test(shop.name || ''));

  const doorOf = (shop) => (shop.geoSource === 'maps-place' ? `${shop.latitude.toFixed(5)},${shop.longitude.toFixed(5)}` : null);
  const doorByName = new Map(placed.filter(doorOf).map((shop) => [bare(shop.name), doorOf(shop)]));
  const groups = new Map();
  for (const shop of placed) {
    const door = doorOf(shop);
    const phone = phonesOf(shop.phone)[0];
    // No door and no phone: the name is the only thing left to match on.
    const name = bare(shop.name);
    const line = String(shop.lineUrl || '').match(/ti\/p\/~?([^/?#]+)/)?.[1];
    const key = door || (phone ? `phone:${phone}`
      : name.length >= 3 ? doorByName.get(name) || `name:${name}`
        : line && shop.name ? `line:${line}:${shop.name.toLowerCase()}` : `id:${shop.id}`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(shop);
  }
  const shops = withoutSharedLine([...groups.values()].map(merge)).map(withPrintedPrice);
  const reachable = (shop) => shop.geoSource === 'maps-place' || phonesOf(shop.phone).length > 0 || (shop.lineUrl && shop.name);
  return { shops: shops.filter(reachable), dropped: shops.filter((shop) => !reachable(shop)) };
}
