import assert from 'node:assert/strict';
import test from 'node:test';
import hidden from '../src/lib/hidden_media.json' with { type: 'json' };
import { isHiddenPhone, isHiddenPhoto, isListingMediaSafe } from '../src/lib/listings.js';
import { finishSnapshot } from '../scripts/lib/finish_snapshot.js';
import { screenFeed } from '../scripts/lib/screen_feed.js';

const url = (hash) => `https://airdnd-media.pages.dev/library/${hash.slice(0, 2)}/${hash}.jpg`;
const plain = url('a'.repeat(64));
const banned = url(hidden.photos[0]);
const number = `0${hidden.phones[0].slice(-9)}`;
const card = (over) => ({ id: 1, description: 'นวดแผนไทย', phone: '0811111111', photoUrls: [plain], ...over });

test('a hidden shop and a hidden picture are recognised however they are written', () => {
  assert.ok(isHiddenPhone(`+66 ${hidden.phones[0].slice(-9)}`.replace('+66 ', '+66')));
  assert.ok(isHiddenPhone(`0811111111, ${number}`));
  assert.ok(isHiddenPhoto(banned));
  // The feed serves the same file from a second folder.
  assert.ok(isHiddenPhoto(banned.replace('/library/', '/listing-photos/sha256/')));
  assert.equal(isHiddenPhoto(plain), false);
  assert.equal(isListingMediaSafe({ phone: number }), false);
});

test('the directory drops a hidden picture and keeps the shop', () => {
  const { listings } = finishSnapshot([{ id: 7, name: 'ร้านทดสอบ', phone: '0811111111', isSafeImage: true, imageUrl: banned, allPhotoUrls: [banned, plain] }]);
  assert.equal(listings.length, 1);
  assert.deepEqual(listings[0].allPhotoUrls, [plain]);
  assert.equal(listings[0].imageUrl, plain);
});

test('the feed follows the directory: same words, same shops, same hidden list', () => {
  const shops = [{ id: 3, phone: '0822222222', isSafeImage: false }];
  const out = screenFeed([
    card({}),
    card({ photoUrls: [banned, plain] }),
    card({ phone: number }),
    card({ phone: '0822222222' }),
    card({ phone: null, description: 'โทร 082-222-2222' }),
    card({ linkedCompanionId: 3 }),
    card({ description: 'บริการพิเศษ' }),
  ], shops);
  assert.deepEqual(out.map((c) => c.photoUrls.length), [1, 1, 0, 0, 0, 0, 0]);
  assert.equal(out[1].primaryPhoto, plain);
  assert.equal(out[2].primaryPhoto, null);
  assert.equal(out.length, 7, 'a screened card keeps its words and its number');
});
