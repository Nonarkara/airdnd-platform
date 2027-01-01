import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import config from '../vite.config.js';

test('the build copies public/ but only the photos a listing names', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'build-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (file, text = 'x') => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  put('public/data.json', JSON.stringify([{ imageUrl: '/images/a/used.jpg', allPhotoUrls: ['/images/../../secret', 'https://elsewhere/x.jpg'] }]));
  put('public/geo/index.json');
  put('public/images/a/used.jpg');
  put('public/images/a/unused.jpg');
  put('public/images/mockups/m.jpg');
  put('public/photos/p.jpg');
  put('secret');

  assert.equal(config.build.copyPublicDir, false);
  const plugin = config.plugins.flat().find((p) => p?.name === 'copy-public-without-archives');
  plugin.configResolved({ root, publicDir: path.join(root, 'public'), build: { outDir: 'dist' } });
  plugin.closeBundle();

  const built = fs.readdirSync(path.join(root, 'dist'), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile()).map((e) => path.relative(path.join(root, 'dist'), path.join(e.parentPath, e.name))).sort();
  assert.deepEqual(built, ['data.json', 'geo/index.json', 'images/a/used.jpg', 'images/mockups/m.jpg']);
});
