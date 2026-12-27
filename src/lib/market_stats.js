// What the archive says about the market, computed the same way every time.
//
// Rules this module keeps, each learned from a number that was wrong:
//   - One business, one vote. A shop that repeats its line 250 times is one
//     price, not 250. (The site once reported "฿200/hr, and the quartiles
//     agree": one shop's repeated line, and the line was a discount.)
//   - A figure in baht counts as a price only if the words around it do not
//     say discount, wage, deposit or tip.
//   - Every block carries the count and the dates it was computed from.
//   - Aggregates only. No worker names, no message text, no phone numbers.
//
// Pure: no I/O and no clock. scripts/build_market_stats.js supplies the data.
import { normalizePhone } from './normalization.js';
import { parseOpeningHours } from './mapAvailability.js';

const DAY_MS = 86_400_000;
const BANGKOK_MS = 7 * 3_600_000;

const AMOUNT = String.raw`\d{1,2},\d{3}|\d{3,5}`;
const RATE_RE = new RegExp(
  String.raw`฿\s*(${AMOUNT})(?![\d,])|(?<!\d)(?<!\d[,.\-])(${AMOUNT})\s*(?:฿|บาท|baht|thb|บ\.|บ(?![ก-๙])|\.-|\/\s*(?:ชม|hr|hour))`,
  'gi',
);
const NOT_A_PRICE_BEFORE = /(?:ลด(?!เหลือ)|discount|save|คูปอง|coupon|การันตี|รายได้|เงินเดือน|ค่าแรง|มัดจำ|deposit|ทิป|\btips?|ประกัน|รับสมัคร|ปกติ|(?:regular|usual|normal|original)\s+(?:price|rate))[^\d฿]{0,14}$/i;
const NOT_A_PRICE_AFTER = /^[^\d]{0,6}(?:ต่อวัน|ต่อเดือน|\/\s*(?:วัน|เดือน|day|month)|off\b|ส่วนลด|discount)/i;
const DURATION_RE = /(\d{1,2})(?:[.:](\d{1,2}))?\s*(ชม|ชั่วโมง|hrs?\b|hours?\b|h\b|นาที|min)/gi;

function durationMinutes(match) {
  const whole = Number(match[1]);
  if (/นาที|min/i.test(match[3])) return whole >= 30 && whole <= 99 ? whole : null;
  const part = match[2];
  // "1.5 ชม" is ninety minutes and so is "1:30 ชม".
  const extra = !part ? 0 : part.length === 1 ? Number(part) * 6 : Number(part);
  const total = whole * 60 + extra;
  return total >= 30 && total <= 300 ? total : null;
}

// NFKC turns decorative digits (𝟔𝟗𝟎) into plain ones, but it also splits the
// Thai vowel ำ in two, which would stop every word containing it matching.
const plain = (text) => String(text || '').normalize('NFKC').replace(/\u0E4D\u0E32/g, '\u0E33');

/** Service prices stated in a post: [{ baht, minutes }]. */
export function extractRates(text) {
  const source = plain(text);
  const rates = [];
  for (const match of source.matchAll(RATE_RE)) {
    const baht = Number((match[1] || match[2]).replace(',', ''));
    if (baht < 150 || baht > 10_000) continue;
    const before = source.slice(Math.max(0, match.index - 28), match.index);
    const end = match.index + match[0].length;
    if (NOT_A_PRICE_BEFORE.test(before) || NOT_A_PRICE_AFTER.test(source.slice(end, end + 18))) continue;
    // The nearest duration names the session: "2ชม.690บาท", "690 บาท / 90 นาที".
    const near = [...source.slice(Math.max(0, match.index - 18), end + 14).matchAll(DURATION_RE)];
    const minutes = near.map(durationMinutes).find(Boolean) || (/\/\s*(?:ชม|hr|hour)/i.test(match[0]) ? 60 : null);
    rates.push({ baht, minutes });
  }
  return rates;
}

const PHONE_RE = /(?:\+?66|0)[\s.-]?\d(?:[\s.-]?\d){7,8}(?!\d)/;
export function phoneInText(text) {
  const match = String(text || '').match(PHONE_RE);
  return match ? normalizePhone(match[0]) : null;
}

/** Same words, whatever the emoji, spacing or date stamp around them. */
export function textFingerprint(text) {
  const key = plain(text).toLowerCase()
    .replace(/\d+/g, '')
    .replace(/[^\p{L}\p{M}]+/gu, '');
  return key.length >= 24 ? key.slice(0, 240) : null;
}

export function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const share = (part, whole) => (whole > 0 ? Math.round((1000 * part) / whole) / 10 : null);
const bangkok = (ms) => new Date(ms + BANGKOK_MS);
const bangkokDay = (ms) => bangkok(ms).toISOString().slice(0, 10);

function countBy(items, keyOf) {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (key != null && key !== '') counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

// An album arrives as several messages. It is one post.
function collapseAlbums(posts) {
  const byKey = new Map();
  for (const post of posts) {
    const at = Date.parse(post.date);
    if (!Number.isFinite(at)) continue;
    const key = post.groupId ? `${post.channel}|g${post.groupId}` : `${post.channel}|m${post.messageId ?? byKey.size}`;
    const text = String(post.text || '');
    const seen = byKey.get(key);
    if (!seen) byKey.set(key, { channel: post.channel, at, text });
    else if (text.length > seen.text.length) seen.text = text;
  }
  return [...byKey.values()];
}

/** The words an advert opens with. Kept only to be counted: it can name a person. */
export function headingKey(text) {
  for (const line of plain(text).split('\n')) {
    const key = line.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, '');
    if (key.length >= 4) return key.slice(0, 80);
  }
  return null;
}

/** How many different headings each phone number posted under. Counts only. */
function headingStats(posts) {
  const byNumber = new Map();
  let counted = 0;
  for (const post of posts) {
    const phone = phoneInText(post.text);
    const key = phone && headingKey(post.text);
    if (!key) continue;
    counted += 1;
    if (!byNumber.has(phone)) byNumber.set(phone, new Set());
    byNumber.get(phone).add(key);
  }
  if (!byNumber.size) return null;
  const sizes = [...byNumber.values()].map((set) => set.size);
  const bucket = (low, high) => sizes.filter((n) => n >= low && n <= high).length;
  return {
    posts: counted,
    numbers: sizes.length,
    max: Math.max(...sizes),
    buckets: { 1: bucket(1, 1), '2-4': bucket(2, 4), '5-9': bucket(5, 9), '10-19': bucket(10, 19), '20+': bucket(20, Infinity) },
  };
}

export function postingStats(rawPosts, { windowDays = 30 } = {}) {
  const all = collapseAlbums(rawPosts);
  if (!all.length) return null;
  const newest = all.reduce((max, post) => Math.max(max, post.at), 0);
  const posts = all.filter((post) => post.at > newest - windowDays * DAY_MS);
  const oldest = posts.reduce((min, post) => Math.min(min, post.at), newest);
  const total = posts.length;

  const byHour = Array(24).fill(0);
  const byWeekday = Array(7).fill(0);
  for (const post of posts) {
    byHour[bangkok(post.at).getUTCHours()] += 1;
    byWeekday[bangkok(post.at).getUTCDay()] += 1;
  }
  let busiest = { startHour: 0, posts: -1 };
  for (let h = 0; h < 24; h += 1) {
    const n = byHour[h] + byHour[(h + 1) % 24] + byHour[(h + 2) % 24];
    if (n > busiest.posts) busiest = { startHour: h, posts: n };
  }

  const perBusiness = countBy(posts, (post) => phoneInText(post.text)).map(([, n]) => n);
  const identified = perBusiness.reduce((sum, n) => sum + n, 0);

  const channelsByText = new Map();
  let withText = 0;
  let repeats = 0;
  for (const post of posts) {
    const key = textFingerprint(post.text);
    if (!key) continue;
    withText += 1;
    if (channelsByText.has(key)) repeats += 1;
    else channelsByText.set(key, new Set());
    channelsByText.get(key).add(post.channel);
  }
  const crossPosted = [...channelsByText.values()].filter((set) => set.size > 1).length;

  return {
    from: new Date(oldest).toISOString(),
    to: new Date(newest).toISOString(),
    posts: total,
    days: new Set(posts.map((post) => bangkokDay(post.at))).size,
    byHour,
    byWeekday,
    byDay: countBy(posts, (post) => bangkokDay(post.at)).sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, count]) => ({ day, posts: count })),
    busiest: { startHour: busiest.startHour, endHour: (busiest.startHour + 3) % 24, posts: busiest.posts, share: share(busiest.posts, total) },
    businesses: {
      identified: perBusiness.length,
      medianPosts: median(perBusiness),
      maxPosts: perBusiness[0] ?? null,
      topTenShare: share(perBusiness.slice(0, 10).reduce((sum, n) => sum + n, 0), identified),
      postsWithPhone: identified,
    },
    repetition: {
      postsCompared: withText,
      repeatShare: share(repeats, withText),
      distinctTexts: channelsByText.size,
      crossPostedShare: share(crossPosted, channelsByText.size),
    },
    channels: countBy(posts, (post) => post.channel).map(([name, count]) => ({ name, posts: count, share: share(count, total) })),
    headings: headingStats(posts),
  };
}

const timeOf = (listing) => Date.parse(listing.postedAt || listing.updatedAt || listing.createdAt || '');

export function directoryStats(listings) {
  const total = listings.length;
  if (!total) return null;
  const times = listings.map(timeOf).filter(Number.isFinite);
  const newest = times.length ? Math.max(...times) : null;
  const activeWithin = (days) => times.filter((time) => time > newest - days * DAY_MS).length;

  const ranges = listings.map((listing) => parseOpeningHours(listing.hours)).filter(Boolean);
  const openByHour = Array.from({ length: 24 }, (_, hour) => ranges.filter(({ startMinutes, endMinutes }) => {
    const at = hour * 60 + 30; // half past: a shop closing at 22:00 is not open "at 22"
    if (startMinutes === endMinutes) return true;
    return endMinutes > startMinutes ? at >= startMinutes && at < endMinutes : at >= startMinutes || at < endMinutes;
  }).length);

  const thaiNames = new Map(listings.map((listing) => [listing.geoUnit?.province?.en, listing.geoUnit?.province?.th]));
  const place = (listing) => listing.geoUnit?.district?.en || listing.geoUnit?.district?.th || null;
  const thaiDistricts = new Map(listings.map((listing) => [listing.geoUnit?.district?.en, listing.geoUnit?.district?.th]));
  const districts = countBy(listings, place).map(([name, count]) => ({ name, nameTh: thaiDistricts.get(name) || null, venues: count }));

  return {
    asOf: newest ? new Date(newest).toISOString() : null,
    venues: total,
    activeLast7Days: newest ? activeWithin(7) : null,
    activeLast30Days: newest ? activeWithin(30) : null,
    hours: {
      stated: ranges.length,
      openByHour,
      pastMidnight: ranges.filter(({ startMinutes, endMinutes }) => endMinutes < startMinutes && endMinutes > 0).length,
      allDay: ranges.filter(({ startMinutes, endMinutes }) => startMinutes === 0 && endMinutes === 1440).length,
    },
    contact: {
      phone: listings.filter((listing) => listing.phone).length,
      line: listings.filter((listing) => listing.lineUrl).length,
      maps: listings.filter((listing) => listing.mapsUrl).length,
      telegram: listings.filter((listing) => listing.telegramUrl).length,
    },
    districts,
    districtNamed: districts.reduce((sum, district) => sum + district.venues, 0),
    provinces: countBy(listings, (listing) => listing.geoUnit?.province?.en || listing.city)
      .map(([name, count]) => ({ name, nameTh: thaiNames.get(name) || null, venues: count })),
  };
}

/** Every number a shop gives leads to that shop: two numbers are not two businesses. */
const shopByPhone = (listings) => new Map(listings.flatMap((listing) => String(listing.phone || '').split(/[\s,/]+/)
  .map(normalizePhone).filter(Boolean).map((phone) => [phone, listing.id])));

/** One vote per business: each business's median hourly rate. */
export function priceStats(listings, rawPosts) {
  const shopOf = shopByPhone(listings);
  const byBusiness = new Map();
  const add = (key, text) => {
    if (!key) return;
    if (!byBusiness.has(key)) byBusiness.set(key, []);
    byBusiness.get(key).push(...extractRates(text));
  };
  for (const listing of listings) {
    add(`id:${listing.id}`, listing.description || '');
  }
  for (const post of collapseAlbums(rawPosts)) {
    const phone = phoneInText(post.text);
    add(shopOf.has(phone) ? `id:${shopOf.get(phone)}` : phone, post.text);
  }

  const hourly = [];
  let stating = 0;
  for (const rates of byBusiness.values()) {
    if (!rates.length) continue;
    stating += 1;
    const rate = median(rates.filter((r) => r.minutes).map((r) => (r.baht * 60) / r.minutes));
    if (rate) hourly.push(Math.round(rate / 10) * 10);
  }
  hourly.sort((a, b) => a - b);
  return {
    businesses: byBusiness.size,
    statingAPrice: stating,
    share: share(stating, byBusiness.size),
    // Below ten businesses a median is an anecdote, so it is not published.
    hourly: hourly.length >= 10 ? { businesses: hourly.length, median: median(hourly), low: hourly[0], high: hourly[hourly.length - 1], rates: hourly } : null,
    hourlyKnown: hourly.length,
  };
}

/** How often each shop on the site was advertised in the window: { id: { posts, days, channels, last } }. */
export function shopActivity(listings, rawPosts) {
  const idByPhone = shopByPhone(listings);
  const seen = new Map();
  for (const post of collapseAlbums(rawPosts)) {
    const id = idByPhone.get(phoneInText(post.text));
    if (id == null) continue;
    if (!seen.has(id)) seen.set(id, { posts: 0, days: new Set(), channels: new Set(), last: 0 });
    const row = seen.get(id);
    row.posts += 1;
    row.days.add(bangkokDay(post.at));
    row.channels.add(post.channel);
    row.last = Math.max(row.last, post.at);
  }
  return Object.fromEntries([...seen].map(([id, row]) => [id, {
    posts: row.posts, days: row.days.size, channels: row.channels.size, last: new Date(row.last).toISOString(),
  }]));
}

/** How precisely the site knows where its shops are. */
export function placementStats(listings) {
  const count = (...levels) => listings.filter((listing) => levels.includes(listing.geoPrecision)).length;
  return { door: count('exact'), area: count('tambon', 'district'), province: count('province', 'none') };
}

export function computeMarketStats({ listings = [], posts = [], archive = null, history = null, source, generatedAt }) {
  const posting = postingStats(posts);
  // The snapshot holds cleaned summaries, not the adverts' own first lines.
  if (posting && source !== 'archive') posting.headings = null;
  return {
    generatedAt,
    source,
    posting,
    directory: directoryStats(listings),
    prices: priceStats(listings, posts),
    placement: placementStats(listings),
    shops: shopActivity(listings, posts),
    archive,
    history,
  };
}
