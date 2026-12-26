import test from 'node:test';
import assert from 'node:assert/strict';
import { areaOptions, shopName, hoursNow, inArea, matchesSearch, placeOf, sortVenues, toVenue } from '../src/lib/venueMap.js';

const NOW = Date.parse('2026-10-11T08:00:00Z'); // 15:00 in Bangkok
const listing = (extra) => ({ id: 1, name: 'เทพี นวดเพื่อสุขภาพ', phone: '086-423-6324', latitude: 13.8, longitude: 100.3, geoPrecision: 'exact', ...extra });

test('only a confirmed or area-level position is drawn', () => {
  assert.equal(placeOf(listing()).exact, true);
  assert.equal(placeOf(listing({ geoPrecision: 'district', geoRadiusKm: 4 })).exact, false);
  assert.equal(placeOf(listing({ geoPrecision: 'province' })), null);
  assert.equal(placeOf(listing({ latitude: 34.6, longitude: 135.5 })), null);
  assert.equal(placeOf(listing({ latitude: null })), null);
});

test('hours say when the state next changes', () => {
  assert.deepEqual(hoursNow('10:00-22:00', NOW), { state: 'open', allDay: false, at: '22:00' });
  assert.deepEqual(hoursNow('16.00 - 02.00', NOW), { state: 'closed', allDay: false, at: '16:00' });
  assert.deepEqual(hoursNow('10:00-24:00', NOW), { state: 'open', allDay: false, at: '00:00' });
  assert.deepEqual(hoursNow('24ชม', NOW), { state: 'open', allDay: true, at: null });
  assert.equal(hoursNow(null, NOW).state, 'unknown');
});

test('search takes a phone number, a district in either language, or several words', () => {
  const venue = toVenue(listing({ geoUnit: { district: { en: 'Phutthamonthon', th: 'พุทธมณฑล' }, province: { en: 'Nakhon Pathom' } } }), { now: NOW });
  for (const query of ['0864236324', '086-423', 'phuttha', 'พุทธมณฑล', 'เทพี nakhon', '']) assert.equal(matchesSearch(venue, query), true, query);
  assert.equal(matchesSearch(venue, 'silom'), false);
});

test('open first without a position, nearest first with one', () => {
  const venues = [listing({ id: 'shut', hours: '16:00-22:00' }), listing({ id: 'open', hours: '10:00-22:00', latitude: 14.8 })];
  assert.deepEqual(sortVenues(venues.map((l) => toVenue(l, { now: NOW }))).map((v) => v.id), ['open', 'shut']);
  assert.deepEqual(sortVenues(venues.map((l) => toVenue(l, { now: NOW, from: [13.8, 100.3] }))).map((v) => v.id), ['shut', 'open']);
});

test('area picker counts provinces and districts', () => {
  const venues = ['Bang Na', 'Bang Na', 'Silom'].map((en, id) => toVenue(listing({ id, geoUnit: { district: { en }, province: { en: 'Bangkok' } } })));
  const [bangkok] = areaOptions(venues);
  assert.equal(bangkok.count, 3);
  assert.deepEqual(bangkok.districts[0], { district: 'Bang Na', count: 2 });
  assert.equal(venues.filter((v) => inArea(v, 'Bangkok|Bang Na')).length, 2);
});

test('a heading is not a name; the shop behind it is found or left blank', () => {
  assert.equal(shopName({ name: '#หมอนวดแนะนำ', description: '🪷ร้านเรือนเจ้าคุณ นวดเพื่อสุขภาพ ☎️โทร0628808774' }), 'ร้านเรือนเจ้าคุณ นวดเพื่อสุขภาพ');
  assert.equal(shopName({ name: 'คุณได้รับคำเชิญให้เข้าร่วม "นวดตามบ้าน"', description: 'Open chat group for home massage services.' }), null);
  assert.equal(shopName({ name: 'Unnamed venue', description: '' }), null);
  assert.equal(shopName({ name: 'Tanyaluck Spa' }), 'Tanyaluck Spa');
});

test('a shop silent for over 60 days is listed last and never shown as open', () => {
  const day = 86_400_000;
  const at = (id, age, extra = {}) => toVenue(listing({ id, hours: '24 ชม.', postedAt: new Date(NOW - age * day).toISOString(), updatedAt: null, ...extra }), { now: NOW, from: [13.8, 100.3] });
  const fresh = at('fresh', 59, { latitude: 14.6, longitude: 100.9 });
  const silent = at('silent', 61);
  assert.equal(fresh.hours.state, 'open');
  assert.equal(silent.hours.state, 'quiet');
  assert.deepEqual(sortVenues([silent, fresh]).map((venue) => venue.id), ['fresh', 'silent']);
});

