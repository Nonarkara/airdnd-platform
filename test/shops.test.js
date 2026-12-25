import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminIndex } from '../scripts/lib/geo_index.js';
import { finishSnapshot } from '../scripts/lib/finish_snapshot.js';
import { linkKey, readEmbedPage, readMapsUrl } from '../src/lib/maps_link.js';
import { linksToOpen, resolveLink } from '../scripts/resolve_map_links.js';
import { betterOf } from '../scripts/lib/map_links.js';
import { prepareAdminIndex } from '../src/lib/place_resolver.js';
import { pictureKey, uniquePhotos } from '../src/lib/photo_identity.js';
import { buildShops, cleanName, phonesOf } from '../src/lib/shops.js';
import { entryOf, liveBuildIsOurs } from '../scripts/verify_live_build.js';
import { priceStats, shopActivity } from '../src/lib/market_stats.js';

const index = prepareAdminIndex(buildAdminIndex());
const CID = '11591304539148004311';
const PAGE = `x,[["0x30e28399745c40f9:0xa0dc9610a34a2bd7","QQ Spa 46/140 Pak Kret District, Nonthaburi 11120, Thailand",[13.9382653,100.5544305],"${CID}"],"QQ Spa",["46/140"],5,["tel:+66968645696"]]`;

test('a long Google link gives the marker, never the viewport', () => {
  const marked = readMapsUrl('https://www.google.com/maps/place/QQ/@13.1,100.1,19z/data=!4m6!3m5!1s0x30e28399745c40f9:0xa0dc9610a34a2bd7!8m2!3d13.9382767!4d100.5544354');
  assert.deepEqual(marked.point, [13.9382767, 100.5544354]);
  assert.equal(marked.cid, CID);
  assert.equal(readMapsUrl('https://www.google.com/maps/@13.9522,100.565,15z').point, null);
  assert.equal(readMapsUrl('https://www.google.com/maps?q=40.7484,-73.9857').point, null, 'outside Thailand');
});

test('an embed page is believed only for the place that was asked for', () => {
  const place = readEmbedPage(PAGE, CID);
  assert.deepEqual(place, { name: 'QQ Spa', address: '46/140 Pak Kret District, Nonthaburi 11120, Thailand', phone: '+66968645696', point: [13.9382653, 100.5544305] });
  assert.equal(readEmbedPage(PAGE, '123'), null);
  assert.equal(readEmbedPage('<html>[[3872.6,100.565,13.9522]]</html>', CID), null);
});

test('a short link is followed to its place; a dead one is retried days later, not every run', async () => {
  const fetchImpl = async (url) => (String(url).startsWith('https://maps.app.goo.gl')
    ? new Response(null, { status: 302, headers: { location: 'https://maps.google.com/?q=QQ&ftid=0x30e28399745c40f9:0xa0dc9610a34a2bd7' } })
    : new Response(PAGE));
  const found = await resolveLink('https://maps.app.goo.gl/abc', { fetchImpl });
  assert.equal(found.ok, true);
  assert.equal(found.name, 'QQ Spa');
  const down = await resolveLink('https://maps.app.goo.gl/abc', { fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(down.reason, 'unreachable');
  const later = Date.now();
  const cache = { 'https://maps.app.goo.gl/abc': { ...down, checkedAt: new Date(later).toISOString() } };
  assert.deepEqual(linksToOpen(['https://maps.app.goo.gl/abc?g_st=ic'], cache, later + 3_600_000), []);
  assert.equal(linksToOpen(['https://maps.app.goo.gl/abc?g_st=ic'], cache, later + 4 * 86_400_000).length, 1);
  assert.equal(linkKey('https://maps.app.goo.gl/abc?g_st=ic'), 'https://maps.app.goo.gl/abc');
});

test('names, phones and pictures are read the way people write them', () => {
  assert.equal(cleanName('𝐎𝐏𝐄𝐍 𝐍𝐎𝐖 Elysia Spa'), 'Elysia Spa');
  assert.equal(cleanName('LOUISSPA สาขา สำเพ็ง2'), 'LOUISSPA สาขา สำเพ็ง2', 'ำ stays one letter');
  assert.equal(cleanName('Unnamed venue'), null);
  assert.deepEqual(phonesOf('0985693062 0948636441'), ['0985693062', '0948636441']);
  assert.deepEqual(phonesOf('000 - 300'), []);
  assert.deepEqual(phonesOf('661279709612216'), []);
  const a = 'https://airdnd-media.pages.dev/listing-photos/telegram/x/2026-04-01/a_msg1_photo5312345678.jpg';
  const b = 'https://airdnd-media.pages.dev/listing-photos/telegram/y/2026-05-01/b_msg9_photo5312345678.jpg';
  assert.equal(pictureKey(a), pictureKey(b));
  assert.deepEqual(uniquePhotos([a, b, null]), [a]);
});

const google = { lat: 13.9382653, lng: 100.5544305, name: 'QQ Spa', nameTh: 'QQ Spa', address: '46/140 Pak Kret District, Nonthaburi 11120, Thailand', addressTh: '46/140 อำเภอปากเกร็ด นนทบุรี 11120 ไทย', phone: '+66968645696' };
const advert = (id, extra) => ({ id, name: 'Unnamed venue', location: 'Bangkok, Thailand', city: 'Bangkok', allPhotoUrls: [], postedAt: '2026-12-01T00:00:00Z', ...extra });

test('a shop stands at its own door, under its own name, once', () => {
  const { shops } = buildShops([
    advert(1, { mapsPlace: google, phone: '096-864-5696' }),
    advert(2, { name: 'QQ', mapsPlace: google, phone: '0812345678', postedAt: '2026-12-02T00:00:00Z' }),
  ], index);
  assert.equal(shops.length, 1);
  const [shop] = shops;
  assert.equal(shop.name, 'QQ Spa');
  assert.equal(shop.geoPrecision, 'exact');
  assert.equal(shop.geoUnit.district.en, 'Pak Kret');
  assert.equal(shop.address, '46/140 อำเภอปากเกร็ด นนทบุรี 11120');
  assert.deepEqual(phonesOf(shop.phone).sort(), ['0812345678', '0968645696']);
});

test('a link that leads somewhere else does not move the shop', () => {
  const { shops } = buildShops([advert(1, {
    name: 'เทพี นวดเพื่อสุขภาพ', location: 'ตำบลในเวียง อำเภอเมืองเชียงราย เชียงราย 57000', phone: '0811111111', mapsPlace: google,
  })], index);
  assert.equal(shops[0].name, 'เทพี นวดเพื่อสุขภาพ');
  assert.notEqual(shops[0].geoPrecision, 'exact');
});

test('people and unreachable adverts are not shops', () => {
  const { shops, dropped } = buildShops([
    advert(1, { name: 'น้อง พอลล่า', phone: '0872173000' }),
    advert(2, { name: 'นวดใกล้ฉัน', location: '7 สาขา' }),
    advert(3, { name: 'Arom Exclusive', phone: '0618829456' }),
  ], index);
  assert.deepEqual(shops.map((shop) => shop.id), [3]);
  assert.equal(dropped.length, 1);
});

test('one unsafe advert keeps the merged shop\'s photos hidden', () => {
  const { shops } = buildShops([
    advert(1, { mapsPlace: google, isSafeImage: false }), advert(2, { mapsPlace: google, isSafeImage: true }),
  ], index);
  assert.equal(shops[0].isSafeImage, false);
});

test('reposts of a photo and shared stock banners do not fill a gallery', () => {
  const url = (post, photo) => `https://airdnd-media.pages.dev/listing-photos/telegram/c/2026-12-01/p${post}_photo${photo}.jpg`;
  const rows = [1, 2, 3].map((id) => advert(id, { name: `Shop ${id}`, phone: `08100000${id}0`, allPhotoUrls: [url(id, 9999999), url(id, 1000000 + id), url(id + 50, 1000000 + id)] }));
  const { listings } = finishSnapshot(rows, { links: {} });
  assert.equal(listings.length, 3);
  for (const shop of listings) assert.equal(shop.allPhotoUrls.length, 1);
});

test('a site someone else deployed over is noticed; a network problem is not mistaken for it', async () => {
  const page = (name) => `<script type="module" crossorigin src="/assets/${name}.js"></script>`;
  assert.equal(entryOf(page('index-a')), '/assets/index-a.js');
  const serve = (body, status = 200) => async () => new Response(body, { status });
  assert.equal(await liveBuildIsOurs('https://x.invalid', '/assets/index-a.js', serve(page('index-a'))), true);
  assert.equal(await liveBuildIsOurs('https://x.invalid', '/assets/index-a.js', serve(page('index-b'))), false);
  assert.equal(await liveBuildIsOurs('https://x.invalid', '/assets/index-a.js', serve('', 502)), true);
  assert.equal(await liveBuildIsOurs('https://x.invalid', '/assets/index-a.js', async () => { throw new Error('dns'); }), true);
});

test('activity is counted per shop, whichever of its numbers the advert used', () => {
  const post = (messageId, date, text) => ({ channel: '@a', messageId, date, text });
  const activity = shopActivity([{ id: 7, phone: '0811111111 0822222222' }], [
    post(1, '2026-12-01T03:00:00Z', 'โทร 081-111-1111'), post(2, '2026-12-02T03:00:00Z', 'โทร 0822222222'), post(3, '2026-12-02T04:00:00Z', 'โทร 0899999999'),
  ]);
  assert.deepEqual(activity, { 7: { posts: 2, days: 2, channels: 1, last: '2026-12-02T03:00:00.000Z' } });
});

test('a link to the nearest station lends its point, not its name, and joins no shops', () => {
  const asok = { lat: 13.7370, lng: 100.5604, name: 'Asok', nameTh: 'สถานีบีทีเอสอโศก', address: 'Bangkok, Thailand', addressTh: 'กรุงเทพมหานคร ไทย' };
  const { shops } = buildShops([
    advert(1, { name: 'Lotus Spa', phone: '0811111111', mapsPlace: asok }), advert(2, { name: 'Golden Hand Massage', phone: '0822222222', mapsPlace: asok }),
  ], index);
  assert.deepEqual(shops.map((shop) => shop.name).sort(), ['Golden Hand Massage', 'Lotus Spa']);
  assert.ok(shops.every((shop) => shop.geoPrecision === 'exact' && !shop.address));
});

test('a short name with one LINE account is one shop', () => {
  const row = (id, line) => advert(id, { name: 'A5 Massage', lineUrl: `https://line.me/ti/p/${line}` });
  assert.equal(buildShops([row(1, '~@348bhknk'), row(2, '@348bhknk')], index).shops.length, 1);
  assert.equal(buildShops([row(1, '@one'), row(2, '@two')], index).shops.length, 2);
});

test('photos of a flagged shop are not published at all', () => {
  const url = 'https://airdnd-media.pages.dev/listing-photos/telegram/c/2026-12-01/p1_photo1234567.jpg';
  const { listings } = finishSnapshot([advert(1, { name: 'A shop', phone: '0810000010', isSafeImage: false, imageUrl: url, allPhotoUrls: [url] })], { links: {} });
  assert.deepEqual([listings[0].isSafeImage, listings[0].imageUrl, listings[0].allPhotoUrls], [false, null, []]);
});

test('two shops on one poster template keep their own posters', () => {
  const file = (n) => `https://airdnd-media.pages.dev/listing-photos/library/${n}${n}/${n.repeat(64)}.jpg`;
  const [a, aCovered, b] = ['a', 'b', 'c'].map(file);
  const canonical = new Map([[a, { url: a, picture: 'template', posted: 1 }], [aCovered, { url: aCovered, picture: 'template', posted: 2 }], [b, { url: b, picture: 'template', posted: 3 }]]);
  const { listings } = finishSnapshot([
    advert(1, { name: 'Shop A', phone: '0810000010', allPhotoUrls: [a, aCovered] }), advert(2, { name: 'Shop B', phone: '0810000020', allPhotoUrls: [b] }),
  ], { links: {}, canonical });
  assert.deepEqual(listings.find((shop) => shop.id === 1).allPhotoUrls, [aCovered], 'its own latest version');
  assert.deepEqual(listings.find((shop) => shop.id === 2).allPhotoUrls, [b]);
});

test('only Google is asked, and its error pages are not answers', async () => {
  const asked = [];
  const to = (location) => async (url) => { asked.push(String(url)); return new Response(null, { status: 302, headers: { location } }); };
  assert.equal((await resolveLink('https://maps.app.goo.gl/x', { fetchImpl: to('http://127.0.0.1:5432/') })).reason, 'not a Google link');
  assert.equal((await resolveLink('https://google.com.evil.example/x', { fetchImpl: to('/') })).reason, 'not a Google link');
  assert.deepEqual(asked, ['https://maps.app.goo.gl/x']);

  const long = 'https://www.google.com/maps/place/QQ/data=!1s0x30e28399745c40f9:0xa0dc9610a34a2bd7!3d13.9382767!4d100.5544354';
  assert.equal((await resolveLink(long, { fetchImpl: async () => new Response('busy', { status: 503 }) })).reason, 'unreachable');
  const unread = await resolveLink(long, { fetchImpl: async () => new Response('<html>new layout</html>') });
  assert.deepEqual([unread.ok, unread.partial], [true, true]);
  const now = Date.now();
  const at = new Date(now).toISOString();
  assert.equal(linksToOpen(['https://a', 'https://b', 'https://c'], {
    'https://a': { ok: false, reason: 'timeout', checkedAt: at }, 'https://b': { ok: true, partial: true, checkedAt: at }, 'https://c': { ok: true, checkedAt: at },
  }, now + 2 * 3_600_000).length, 1);
  const known = { ok: true, name: 'QQ' };
  assert.equal(betterOf(known, unread), known);
});

test('a shop with two numbers has one vote on prices', () => {
  const post = (messageId, text) => ({ channel: '@a', messageId, date: `2026-12-0${messageId}T03:00:00Z`, text });
  const stats = priceStats([{ id: 7, phone: '0811111111 0822222222' }], [post(1, 'โทร 0811111111 นวด 60 นาที 400 บาท'), post(2, 'โทร 0822222222 นวด 60 นาที 400 บาท')]);
  assert.deepEqual([stats.businesses, stats.statingAPrice], [1, 1]);
});

test('a LINE account three shops share, or a group invite, is not a shop contact', () => {
  const line = (id, lineUrl) => advert(id, { name: `Spa number ${id}`, phone: `081111${id}${id}`, lineUrl });
  const lines = (list) => buildShops(list, index).shops.map((shop) => shop.lineUrl || null);
  assert.deepEqual(lines([11, 22, 33].map((id) => line(id, 'https://line.me/ti/p/~agent'))), [null, null, null]);
  assert.deepEqual(lines([line(44, 'https://line.me/ti/g/abc'), line(55, 'https://line.me/ti/p/~own')]).filter(Boolean), ['https://line.me/ti/p/~own']);
});

test('a price is shown only when the advert states it, not when it is the old price', () => {
  const priced = (id, priceValue, description) => advert(id, { name: `Spa number ${id}`, phone: `081222${id}${id}`, priceValue, priceLabel: `${priceValue} THB`, description });
  const out = buildShops([priced(11, 600, '1 ชั่วโมง 600 บาท'), priced(22, 2500, 'Regular price 2500 baht, reduced to 1999 baht'), priced(33, 9000, 'Oil massage near the BTS')], index).shops;
  assert.deepEqual(Object.fromEntries(out.map((shop) => [shop.name, shop.priceValue])), { 'Spa number 11': 600, 'Spa number 22': null, 'Spa number 33': null });
});
