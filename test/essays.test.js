import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ESSAYS, essayImage, essayPath, SITE, withMeta } from '../src/essays/index.js';

const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('every essay has a body, a share picture and its own link preview', () => {
  assert.equal(new Set(ESSAYS.map((e) => e.slug)).size, ESSAYS.length);
  for (const essay of ESSAYS) {
    assert.ok(fs.existsSync(new URL(`../src/essays/${essay.slug}.jsx`, import.meta.url)), essay.slug);
    assert.ok(fs.existsSync(new URL(`../public${essayImage(essay)}`, import.meta.url)), `${essay.slug} picture`);
    const html = withMeta(index, essay);
    assert.ok(html.includes(`property="og:url" content="${SITE}${essayPath(essay)}"`));
    assert.ok(html.includes(`property="og:image" content="${SITE}${essayImage(essay)}"`));
    assert.ok(html.includes(`property="og:title" content="${essay.title}"`));
    assert.equal(html.includes('massage shops on a map"'), false);
  }
});
