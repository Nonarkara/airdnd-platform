import test from 'node:test';
import assert from 'node:assert/strict';
import { photoFilingNotes } from '../scripts/lib/photo_log.js';

test('the published filing notes keep the message and drop paths, addresses and ids', () => {
  const notes = photoFilingNotes([
    'file:///Volumes/Data/AirDnD/site/scripts/x.js:1',
    '[photo-library] skipped row 5: EPERM: operation not permitted, link \'/Volumes/Data/AirDnD/photos/a/5300000001234.jpg\'',
    'error: column "mime_type" does not exist',
    "    at /Users/someone/x.js:3",
    'Node.js v22.0.0',
    '[photo-library] posted 221878 times, ask someone@example.com 0812345678',
  ].join('\n'));
  assert.equal(notes.length, 3);
  assert.equal(notes[1], 'error: column "mime_type" does not exist');
  assert.match(notes[0], /EPERM: operation not permitted, link '\(path\)'/);
  assert.doesNotMatch(notes.join(' '), /Volumes|Users|5300000001234|@|0812345678/);
});
