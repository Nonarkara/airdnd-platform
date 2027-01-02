import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAMP = path.join(ROOT, 'scripts/otop/stamp.mjs');

// The stamp is what lets the verifier answer "is the live site current?"
// instead of "does the live site match my folder?". A stamp that lies about
// its commit would make that answer wrong in the same quiet way, so the
// fields are checked against git rather than against the file's own shape.
test('stamp: records the commit the build came from', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'otop-stamp-'));
  try {
    execFileSync(process.execPath, [STAMP, '--dir', dir], { cwd: ROOT, encoding: 'utf8' });
    const stamp = JSON.parse(readFileSync(path.join(dir, 'build.json'), 'utf8'));

    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(stamp.sha, head, 'the stamp must carry the commit HEAD actually points at');
    assert.equal(stamp.shortSha, head.slice(0, 7));
    assert.equal(typeof stamp.branch, 'string');
    assert.ok(!Number.isNaN(Date.parse(stamp.builtAt)), 'builtAt must be a date');

    // dirty and dirtyPaths have to agree: a stamp that says clean while
    // listing paths, or dirty while listing none, is unreadable.
    assert.equal(typeof stamp.dirty, 'boolean');
    assert.equal(stamp.dirty, stamp.dirtyPaths.length > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Loud failure, not a silent no-op: a stamp written into the wrong place, or
// not written at all, would leave the verifier comparing against nothing.
test('stamp: refuses to stamp a directory that was never built', () => {
  const missing = path.join(tmpdir(), 'otop-stamp-does-not-exist-' + process.pid);
  assert.throws(
    () => execFileSync(process.execPath, [STAMP, '--dir', missing], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' }),
    (err) => {
      assert.equal(err.status, 1);
      assert.match(err.stderr, /FAIL/);
      return true;
    },
  );
});
