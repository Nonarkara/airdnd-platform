#!/usr/bin/env node
/**
 * STAMP THE BUILD.
 *
 * The problem
 * -----------
 * `verify-live.sh` compared the live bundle with the bundle in `dist-otop`,
 * and that check passed for three weeks while the site served a build from
 * 12 December. A local directory can be as stale as the site. "The live site
 * matches my folder" is not the question; "is the live site current?" is.
 *
 * The fix
 * -------
 * Every build writes `build.json` into the directory it built, carrying the
 * commit it came from and whether the working tree had changes the commit
 * does not contain. The verifier reads it from the live site and compares it
 * with `main`. A site with no stamp was deployed by a build that did not
 * record where it came from, and that is a failure, not a pass.
 *
 *   node scripts/otop/stamp.mjs [--dir dist-otop]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const i = argv.indexOf('--dir');
const DIST = path.resolve(i === -1 ? 'dist-otop' : argv[i + 1] || 'dist-otop');

// Everything a build of this site can read. A change to any of it that is not
// in the commit means the deployed bytes cannot be reproduced from the
// repository, so the stamp says so rather than quietly claiming a commit.
const SOURCE_PATHS = [
  'otop',
  'scripts/otop',
  'scripts/otop-prerender.mjs',
  'scripts/otop-og.mjs',
  'scripts/otop-msh-audit.mjs',
  'scripts/otop-routes-check.mjs',
  'vite.otop.config.js',
  'package.json',
  'package-lock.json',
];

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

if (!fs.existsSync(DIST)) {
  console.error(`\nFAIL — no build at ${DIST}. Build it first:\n  npm run otop:site\n`);
  process.exit(1);
}

let sha;
let branch;
let dirtyPaths;
try {
  sha = git(['rev-parse', 'HEAD']);
  branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  const porcelain = git(['status', '--porcelain', '--', ...SOURCE_PATHS]);
  dirtyPaths = porcelain ? porcelain.split('\n').map((l) => l.slice(3).trim()) : [];
} catch (err) {
  console.error(`\nFAIL — the stamp needs a git repository: ${err.message}\n`);
  process.exit(1);
}

const stamp = {
  sha,
  shortSha: sha.slice(0, 7),
  branch,
  dirty: dirtyPaths.length > 0,
  dirtyPaths,
  builtAt: new Date().toISOString(),
};

fs.writeFileSync(path.join(DIST, 'build.json'), JSON.stringify(stamp, null, 2) + '\n');
console.log(
  `stamped ${path.relative(process.cwd(), path.join(DIST, 'build.json'))} · ${stamp.shortSha} · ` +
  (stamp.dirty ? `DIRTY (${dirtyPaths.length} path${dirtyPaths.length === 1 ? '' : 's'})` : 'clean'),
);
