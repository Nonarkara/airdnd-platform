import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyPublishedSnapshot } from '../scripts/verify_published_snapshot.js';

test('release verification detects an old feed or a missing browser entry', async (t) => {
  const dist = await mkdtemp(join(tmpdir(), 'sabai-release-'));
  t.after(() => rm(dist, { recursive: true, force: true }));
  await mkdir(join(dist, 'assets'));
  await mkdir(join(dist, 'data'));
  const files = {
    '/index.html': '<script type="module" crossorigin src="/assets/index-test.js"></script>',
    '/assets/index-test.js': 'export const revision = "new";',
    '/data.json': '[{"id":1}]',
    '/feed.json': '[{"id":2}]',
    '/feed_meta.json': '{"cards":1}',
    '/data/place_photos_index.json': '{"venues":[]}',
  };
  await Promise.all(Object.entries(files).map(([path, body]) => writeFile(join(dist, path), body)));

  const remote = { ...files };
  const fetchAsset = async ({ pathname, searchParams }) => {
    assert.match(searchParams.get('verify'), /^[a-f0-9]{64}$/);
    const path = pathname === '/' ? '/index.html' : pathname;
    return path in remote ? new Response(remote[path]) : new Response('', { status: 404 });
  };
  const verify = () => verifyPublishedSnapshot(dist, 'https://sabai.invalid/', fetchAsset);
  assert.equal(await verify(), 6);

  remote['/feed.json'] = '[{"id":1}]';
  delete remote['/assets/index-test.js'];
  await assert.rejects(verify(), (error) => (
    error.message.includes('/feed.json differs') && error.message.includes('/assets/index-test.js returned HTTP 404')
  ));
});
