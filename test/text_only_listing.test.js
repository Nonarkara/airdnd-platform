import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/scraper_env.js';
import { buildFallbackListings } from '../scripts/telegram_scraper.js';

const cluster = (text, media = []) => ({ texts: text ? [text] : [], mediaMessages: media, messageIds: [1], rawMessages: [] });
const advert = 'เทพี นวดเพื่อสุขภาพ\nพิกัด ศาลายา นครปฐม\nโทร. 086-423-6324\nเปิด 10.00 - 22.00 น.';

test('an advert with a phone number and no photo is still a listing', () => {
  const [listing] = buildFallbackListings([cluster(advert)], '@shop');
  assert.ok(listing);
  assert.match(listing.phone, /086/);
});

test('text with no photo and no phone is not', () => {
  assert.deepEqual(buildFallbackListings([cluster('ร้านนวดเปิดแล้ววันนี้ ยินดีต้อนรับทุกท่านนะคะ')], '@shop'), []);
  assert.deepEqual(buildFallbackListings([cluster('')], '@shop'), []);
});
