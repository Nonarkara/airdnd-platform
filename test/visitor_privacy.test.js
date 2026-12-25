import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = join(dir, entry.name);
  return entry.isDirectory() ? sources(file) : /\.jsx?$/.test(entry.name) ? [file] : [];
});

// Firebase throws at import on a build without its key. Dec 2026: App.jsx
// imported it, so every public page would have rendered blank.
test('only admin code imports Firebase', () => {
  const allowed = /src\/(lib\/firebase\.js|components\/Login\.jsx|components\/admin\/.*)$/;
  const offenders = sources('src').filter((file) => /from ['"][^'"]*firebase/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders.filter((file) => !allowed.test(file)), []);
});

test('public pages read only published files, and tell nobody who is reading', () => {
  for (const file of sources('src').filter((name) => !/admin|Login|firebase|supabase/.test(name))) {
    const code = readFileSync(file, 'utf8');
    for (const [, url] of code.matchAll(/fetch\(\s*['"`]([^'"`]+)/g)) assert.match(url, /^\//, `${file} fetches ${url}`);
    assert.doesNotMatch(code, /sendBeacon|ipapi|ipinfo|geolocation-db/, file);
  }
});
