import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMarketStats, headingKey } from '../src/lib/market_stats.js';

const post = (id, text) => ({ channel: '@a', messageId: id, date: `2026-12-0${(id % 9) + 1}T05:00:00Z`, text });

test('a heading is the first line that has words, whatever surrounds them', () => {
  assert.equal(headingKey('🌹🌹\nร้าน กุหลาบ 🌹 11/12\nโทร 0985693062'), headingKey('ร้านกุหลาบ\nอย่างอื่น'));
  assert.equal(headingKey('🔥 24/7 🔥'), null);
});

test('headings are counted per phone number, and only as counts', () => {
  const posts = [
    post(1, 'Silver Spa\n081 111 1111'), post(2, 'SILVER SPA!!\n0811111111'), post(3, 'New staff today\n0811111111'),
    post(4, 'Lotus Massage\n0822222222'), post(5, 'no number here'),
  ];
  const stats = computeMarketStats({ posts, source: 'archive' });
  assert.deepEqual(stats.posting.headings, { posts: 4, numbers: 2, max: 2, buckets: { 1: 1, '2-4': 1, '5-9': 0, '10-19': 0, '20+': 0 } });
  assert.doesNotMatch(JSON.stringify(stats.posting.headings), /silver|lotus|081/i);
});

test('the published snapshot has no first lines, so it claims no headings', () => {
  assert.equal(computeMarketStats({ posts: [post(1, 'Silver Spa\n0811111111')], source: 'snapshot' }).posting.headings, null);
});
