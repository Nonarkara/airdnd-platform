import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPins } from '../src/lib/pinGroups.js';
import { matchesSearch } from '../src/lib/venueMap.js';

test('pins that would touch become one group, and none is lost', () => {
  const pins = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 200, y: 0 }];
  const groups = groupPins(pins, 34);
  assert.deepEqual(groups.map((group) => group.members.length), [2, 1]);
  assert.equal(groupPins(pins, 0).length, 3);
});

test('a district is found however its name is spelled', () => {
  const venue = { listing: { name: 'Nicha Spa', location: 'Lat Phrao, Bangkok', phone: '0968645696' }, units: [], district: 'Lat Phrao', province: 'Bangkok' };
  for (const query of ['Lat Phrao', 'lat prao', 'ladprao', '096-864-5696']) assert.ok(matchesSearch(venue, query), query);
  for (const query of ['Sathon', 'zzzz']) assert.ok(!matchesSearch(venue, query), query);
});
