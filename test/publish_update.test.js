import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = readFileSync(new URL('../scripts/publish_snapshot.sh', import.meta.url), 'utf8');
const step = script.slice(script.indexOf('cd "$REPO"'), script.indexOf('\n', script.indexOf('after=$(git rev-parse HEAD)')));

test('files the publisher rewrote never block its update, even where some do not exist yet', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'publish-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main');
  const deploy = join(root, 'deploy');
  const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' }).trim();
  const write = (dir, text) => ['data.json', 'data/place_photos/a shop.json'].forEach((file) => writeFileSync(join(dir, 'public', file), text));
  mkdirSync(join(main, 'public/data/place_photos'), { recursive: true });
  git(main, 'init', '-q', '-b', 'main');
  write(main, 'one');
  git(main, 'add', '-A'); git(main, 'commit', '-qm', 'one');
  execFileSync('git', ['clone', '-q', main, deploy]);
  git(deploy, 'checkout', '-q', '--detach');
  write(deploy, 'rewritten by the job');
  write(main, 'two');
  git(main, 'commit', '-qam', 'two');
  execFileSync('bash', ['-c', `log() { :; }; fail() { exit 9; }\n${step}`], { env: { ...process.env, REPO: deploy } });
  assert.equal(git(deploy, 'rev-parse', 'HEAD'), git(main, 'rev-parse', 'HEAD'));
  assert.equal(git(deploy, 'status', '--porcelain'), '');
});

test('photo filing may write; every other publisher step keeps the job read-only', () => {
  const unset = script.split('\n').filter((line) => line.includes('env -u PGOPTIONS'));
  assert.equal(unset.length, 1);
  assert.match(unset[0], /^env -u PGOPTIONS node scripts\/build_photo_library\.js /);
});

test('a lock is taken over only when its publisher is gone', () => {
  assert.match(script, /-mmin \+30 [^\n]*&& ! holder_alive/);
  assert.match(script, /echo \$\$ > "\$LOCK\/pid"/);
});
