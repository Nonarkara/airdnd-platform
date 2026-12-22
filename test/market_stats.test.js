import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  computeMarketStats, directoryStats, extractRates, phoneInText, postingStats, priceStats, textFingerprint,
} from '../src/lib/market_stats.js';

test('reads real prices with their session length', () => {
  assert.deepEqual(extractRates('นวดออย2ชม.690บาท (แก้อาการ)'), [{ baht: 690, minutes: 120 }]);
  assert.deepEqual(extractRates('อโรม่า 1:30 ชม. ฿ 2,399'), [{ baht: 2399, minutes: 90 }]);
  assert.deepEqual(extractRates('Thai massage 500 baht / 60 min'), [{ baht: 500, minutes: 60 }]);
  assert.deepEqual(extractRates('ลดเหลือ 690 บาท'), [{ baht: 690, minutes: null }]);
});

test('a discount, a wage, a phone number or a clock is not a price', () => {
  for (const text of [
    'วันนี้วันสุดท้ายสำหรับโปรโมชั่นลด 200 บาท',
    'โปรโมชั่นทุกคอร์สลด 100 บาท',
    'รับสมัครพริตตี้สปา การันตีต่อวัน 2,700บ.!!!! รายได้: 40,000 - 300,000+ ต่อเดือน',
    'โทร 098-8953625 บางใหญ่',
    'โทร 098-535-2150 ( บางปลา )',
    'เปิดทุกวัน 10.00 - 22.00 น.',
    'มัดจำ 300 บาท',
  ]) assert.deepEqual(extractRates(text), [], text);
});

const post = (messageId, date, text, extra = {}) => ({ channel: '@a', messageId, date, text, ...extra });

test('one business is one vote however often it posts', () => {
  const loud = Array.from({ length: 250 }, (_, i) => post(i, '2026-10-01T03:00:00Z', 'นวด 1 ชม 200 บาท โทร 0811111111'));
  const quiet = post(999, '2026-10-01T03:00:00Z', 'นวด 1 ชม 600 บาท โทร 0822222222');
  const stats = priceStats([], [...loud, quiet]);
  assert.equal(stats.businesses, 2);
  assert.equal(stats.statingAPrice, 2);
  assert.equal(stats.hourly, null, 'two businesses are too few for a published median');
  assert.equal(stats.hourlyKnown, 2);
});

test('albums collapse, and hours are Bangkok hours', () => {
  const stats = postingStats([
    post(1, '2026-10-01T02:10:00Z', '', { groupId: '7' }),
    post(2, '2026-10-01T02:10:01Z', 'ร้านนวดเปิดแล้ววันนี้คิวว่างหลายท่านเชิญค่ะ 0811111111', { groupId: '7' }),
    post(3, '2026-10-01T18:00:00Z', 'ร้านนวดเปิดแล้ววันนี้คิวว่างหลายท่านเชิญค่ะ 0811111111', { channel: '@b' }),
  ]);
  assert.equal(stats.posts, 2);
  assert.equal(stats.byHour[9], 1);
  assert.equal(stats.byHour[1], 1);
  assert.equal(stats.repetition.repeatShare, 50);
  assert.equal(stats.repetition.crossPostedShare, 100);
  assert.equal(stats.businesses.identified, 1);
});

test('the window is anchored to the newest post, so old data keeps its own dates', () => {
  const stats = postingStats([post(1, '2026-01-01T00:00:00Z', 'x'), post(2, '2026-10-01T00:00:00Z', 'y')]);
  assert.equal(stats.posts, 1);
  assert.equal(stats.to, '2026-10-01T00:00:00.000Z');
});

test('opening hours, including past midnight and 24ชม', () => {
  const stats = directoryStats([
    { id: 1, hours: '10:00-22:00', postedAt: '2026-10-01T00:00:00Z', phone: '1' },
    { id: 2, hours: '11.00 - 02.00', postedAt: '2026-10-01T00:00:00Z' },
    { id: 3, hours: '24ชม', postedAt: '2026-08-01T00:00:00Z' },
    { id: 4, hours: null },
  ]);
  assert.equal(stats.hours.stated, 3);
  assert.equal(stats.hours.openByHour[21], 3);
  assert.equal(stats.hours.openByHour[22], 2);
  assert.equal(stats.hours.openByHour[1], 2);
  assert.equal(stats.hours.openByHour[3], 1);
  assert.equal(stats.hours.pastMidnight, 1);
  assert.equal(stats.hours.allDay, 1);
  assert.equal(stats.activeLast7Days, 2);
});

test('fingerprints ignore dates and emoji; phones normalise', () => {
  const a = textFingerprint('🌹ร้านกุหลาบ นวดเพื่อสุขภาพ อัพเดทน้องวันนี้ 6/4/2569');
  assert.equal(a, textFingerprint('ร้านกุหลาบ นวดเพื่อสุขภาพ 🌹 อัพเดทน้องวันนี้ 11/10/69'));
  assert.equal(phoneInText('โทร 098-5693062'), phoneInText('+66 98 569 3062'));
});

test('nothing personal leaves the module', () => {
  const out = JSON.stringify(computeMarketStats({
    listings: [{ id: 1, name: 'น้องแพร', phone: '0811111111', hours: '10:00-22:00' }],
    posts: [post(1, '2026-10-01T00:00:00Z', 'น้องแพร โทร 0811111111 @pare99')],
    source: 'test', generatedAt: 'x',
  }));
  assert.doesNotMatch(out, /แพร|0811111111|811111111|pare99/);
});

// data/ is gitignored, so a clean checkout has this file only if it was
// force-added. Without it /insights is empty and the publisher cannot reset it.
test('the published figures ship with the repository', () => {
  const tracked = execFileSync('git', ['ls-files', 'public/data/market.json'], { encoding: 'utf8' }).trim();
  assert.equal(tracked, 'public/data/market.json');
  const market = JSON.parse(readFileSync('public/data/market.json', 'utf8'));
  assert.ok(market.posting.posts > 0 && market.posting.from <= market.posting.to);
  assert.ok(market.directory.venues > 0);
});
