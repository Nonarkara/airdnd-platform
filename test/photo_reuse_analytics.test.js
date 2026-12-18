import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizePhotoAudit } from '../scripts/build_photo_reuse_analytics.mjs';

const date = { auditDate: '2026-12-18' };
const item = (id, extra = {}) => ({ sha256: id.repeat(64), bytes: 42,
  exportOccurrenceCount: 1, duplicateExportCopies: 0, verifiedPostAppearances: null,
  verifiedChannelCount: null, ...extra });

test('export duplication and verified post reuse remain independent', () => {
  const a = summarizePhotoAudit([
    item('a', { exportOccurrenceCount: 3, duplicateExportCopies: 2, privatePath: 'synthetic-fixture' }),
    item('b', { verifiedPostAppearances: 4, verifiedChannelCount: 2 }),
    item('c', { verifiedPostAppearances: 1, verifiedChannelCount: 1 }),
  ], date);
  assert.equal(a.exactImages, 3);
  assert.equal(a.exportOccurrences, 5);
  assert.equal(a.extraExportCopies, 2);
  assert.equal(a.duplicateLogicalBytes, 84);
  assert.equal(a.imagesWithVerifiedHistory, 2);
  assert.equal(a.imagesReposted, 1);
  assert.equal(a.imagesAcrossChannels, 1);
  assert.equal(a.verifiedPostAppearances, 5);
  assert.doesNotMatch(JSON.stringify(a), /private|a{64}/);
});

test('missing evidence is not turned into a verified count; corrupt receipts fail closed', () => {
  const a = summarizePhotoAudit([item('a')], date);
  assert.equal(a.imagesWithVerifiedHistory, 0);
  assert.throws(() => summarizePhotoAudit([item('a'), item('a')], date), /duplicate/);
  assert.throws(() => summarizePhotoAudit([item('a', { duplicateExportCopies: 1 })], date), /Invalid/);
  assert.throws(() => summarizePhotoAudit([item('a', { verifiedChannelCount: 1 })], date), /Invalid/);
  assert.throws(() => summarizePhotoAudit([], date), /Empty/);
});

test('checked-in published snapshot reconciles and contains aggregate fields only', () => {
  const a = JSON.parse(readFileSync(new URL('../src/lib/photoReuseAudit.json', import.meta.url), 'utf8'));
  const keys = Object.keys(summarizePhotoAudit([item('a')], date)).sort();
  assert.deepEqual(Object.keys(a).sort(), keys);
  assert.equal(a.exportOccurrences - a.exactImages, a.extraExportCopies);
  assert.ok(a.imagesAcrossChannels <= a.imagesReposted);
  assert.ok(a.imagesReposted <= a.imagesWithVerifiedHistory);
  assert.ok(a.imagesWithVerifiedHistory <= a.exactImages);
});
