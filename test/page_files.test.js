import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { MOVED, PAGE_FILES } from '../src/lib/routes.js';

test('every page in the menu and every old address gets a file of its own', () => {
  const app = fs.readFileSync('src/App.jsx', 'utf8');
  const pages = [...app.matchAll(/path="(\/[a-z]+)\/:id\?"/g)].map((match) => match[1]);
  assert.ok(pages.length >= 4);
  for (const page of [...pages, ...Object.keys(MOVED)]) assert.ok(PAGE_FILES.includes(page), page);
  assert.match(fs.readFileSync('vite.config.js', 'utf8'), /pageFiles\(\)\]/);
});
