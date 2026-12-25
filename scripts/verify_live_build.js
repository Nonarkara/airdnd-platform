#!/usr/bin/env node
/**
 * Is the site people see the one the publisher deployed?
 *
 *   verify_live_build.js --record <dist> <file>   remember which build went out
 *   verify_live_build.js <site url> <file>        exit 1 if the live site serves another
 *
 * Compares the entry script, whose name contains a hash of the code. A site
 * that cannot be reached exits 0: that is a network problem, not a replacement.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const entryOf = (html) => html.match(/<script\s+type="module"[^>]*\ssrc="(\/assets\/[^"]+\.js)"/)?.[1] || null;

export async function liveBuildIsOurs(siteUrl, expected, fetchPage = fetch) {
  if (!expected) return true; // nothing recorded yet
  let response;
  try {
    response = await fetchPage(`${siteUrl}/?check=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
  } catch { return true; }
  if (!response.ok) return true;
  return entryOf(await response.text()) === expected;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === '--record') {
    fs.writeFileSync(args[2], entryOf(fs.readFileSync(path.join(args[1], 'index.html'), 'utf8')) || '');
  } else {
    const expected = fs.existsSync(args[1]) ? fs.readFileSync(args[1], 'utf8').trim() : '';
    if (!(await liveBuildIsOurs(args[0], expected))) {
      console.error(`live entry script is not ${expected}`);
      process.exitCode = 1;
    }
  }
}
