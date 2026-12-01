import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const digest = (body) => createHash('sha256').update(body).digest('hex');

export async function verifyPublishedSnapshot(buildDir, siteUrl, fetchAsset = fetch) {
  const html = await readFile(resolve(buildDir, 'index.html'));
  const entry = html.toString().match(/<script\s+type="module"[^>]*\ssrc="(\/assets\/[^"]+\.js)"/)?.[1];
  if (!entry) throw new Error('Built index has no Vite entry script.');

  const paths = ['/index.html', '/data.json', '/feed.json', '/feed_meta.json', '/data/place_photos_index.json', entry];
  const checked = await Promise.allSettled(paths.map(async (path) => {
    const expected = path === '/index.html' ? html : await readFile(resolve(buildDir, '.' + path));
    const url = new URL(path === '/index.html' ? '/' : path, siteUrl);
    url.searchParams.set('verify', digest(expected));
    const response = await fetchAsset(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    const actual = Buffer.from(await response.arrayBuffer());
    if (digest(actual) !== digest(expected)) throw new Error(`${path} differs from the built file`);
  }));

  const failures = checked.filter((result) => result.status === 'rejected').map((result) => result.reason.message);
  if (failures.length) throw new Error(failures.join('\n'));
  return paths.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const count = await verifyPublishedSnapshot(process.argv[2], process.argv[3]);
    console.log(`Verified ${count} published files against the build.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
