import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = join(dir, entry.name);
  return entry.isDirectory() ? sources(file) : /\.jsx?$/.test(entry.name) ? [file] : [];
});

// Firebase threw at import on a build without its key, and in Dec 2026 App.jsx
// imported it, so every public page would have rendered blank. In Jan 2027 the
// /admin route and the Firebase client were removed outright: the browser has
// no database to talk to, so nothing in `src` may reach for one.
test('no source file imports Firebase', () => {
  const offenders = sources('src').filter((file) => /from ['"][^'"]*firebase/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});

test('public pages read only published files, and tell nobody who is reading', () => {
  for (const file of sources('src')) {
    const code = readFileSync(file, 'utf8');
    for (const [, url] of code.matchAll(/fetch\(\s*['"`]([^'"`]+)/g)) assert.match(url, /^\//, `${file} fetches ${url}`);
    assert.doesNotMatch(code, /sendBeacon|ipapi|ipinfo|geolocation-db/, file);
  }
});
