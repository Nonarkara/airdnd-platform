import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const storage = new Map();
globalThis.sessionStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

test('saving a listing works without a network, and can be undone', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('saving must stay in the browser'));
  const { isListingSaved, saveListing, unsaveListing } = await import('../src/lib/tracker.js');
  assert.equal(isListingSaved(606), false);
  saveListing(606);
  assert.equal(isListingSaved('606'), true);
  assert.deepEqual(JSON.parse(storage.get('sabai_saves')), ['606']);
  unsaveListing(606);
  assert.equal(isListingSaved(606), false);
});

// Firebase throws at import on a build without its key. Dec 2026: App.jsx
// imported it, so every public page would have rendered blank.
test('only admin code imports Firebase', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.jsx?$/.test(entry.name) && /from ['"][^'"]*firebase/.test(readFileSync(file, 'utf8'))) offenders.push(file);
    }
  };
  walk('src');
  const allowed = /src\/(lib\/firebase\.js|components\/Login\.jsx|components\/admin\/.*)$/;
  assert.deepEqual(offenders.filter((file) => !allowed.test(file)), []);
});

test('public code never contacts a third-party IP lookup', () => {
  assert.doesNotMatch(readFileSync('src/lib/tracker.js', 'utf8'), /fetch\(|https?:\/\//);
});
