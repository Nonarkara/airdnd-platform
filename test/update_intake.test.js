// Runs scripts/update_intake.sh against throwaway checkouts, with stand-ins for
// npm and launchctl.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const SCRIPT = path.resolve('scripts/update_intake.sh');

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'intake-'));
  const at = (...parts) => path.join(root, ...parts);
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim();
  const write = (dir, files) => Object.entries(files).forEach(([name, text]) => { fs.mkdirSync(path.dirname(at(dir, name)), { recursive: true }); fs.writeFileSync(at(dir, name), text); });
  const release = (files) => { write('main', files); git(at('main'), 'add', '-A'); git(at('main'), 'commit', '-qm', 'x'); return git(at('main'), 'rev-parse', 'HEAD'); };
  fs.mkdirSync(at('bin'));
  const tool = (name, body) => fs.writeFileSync(at('bin', name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
  tool('npm', 'mkdir -p node_modules/dotenv; cp package-lock.json node_modules/from');
  const launchctl = (job) => tool('launchctl', `if [ "$1" = print ]; then echo '${job}'; else echo restart >> ${at('restarts')}; fi`);
  launchctl('node scripts/telegram_scraper.js --watch');
  fs.mkdirSync(at('main'));
  git(at('main'), 'init', '-qb', 'main');
  release({ 'package.json': '{"name":"t"}', 'package-lock.json': 'one', 'scripts/telegram_scraper.js': '1;', 'public/data.json': '[]' });
  execFileSync('git', ['clone', '-q', at('main'), at('intake')]);
  return {
    at, release, tool, launchctl, write,
    head: () => git(at('intake'), 'rev-parse', 'HEAD'),
    restarts: () => (fs.existsSync(at('restarts')) ? fs.readFileSync(at('restarts'), 'utf8').trim().split('\n').length : 0),
    run: () => spawnSync('bash', [SCRIPT], { encoding: 'utf8', env: { ...process.env, PATH: `${at('bin')}:${process.env.PATH}`, AIRDND_INTAKE_DIR: at('intake'), AIRDND_STATE_DIR: at('state') } }),
  };
}

test('the snapshot the intake rewrites does not block its update', () => {
  const t = setup();
  t.write('intake', { 'public/data.json': '[1]' });
  const next = t.release({ 'scripts/telegram_scraper.js': '2;', 'public/data.json': '[2]', 'package-lock.json': 'two' });
  const done = t.run();
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(t.head(), next);
  assert.equal(fs.readFileSync(t.at('intake/node_modules/from'), 'utf8'), 'two');
  assert.equal(t.restarts(), 1);
  assert.equal(t.run().status, 0);
  assert.equal(t.restarts(), 1, 'no restart when nothing changed');
  t.release({ 'README.md': 'words' });
  assert.equal(t.run().status, 0);
  assert.equal(t.restarts(), 1, 'nor for a change the intake does not run');
});

test('a failed install leaves the intake exactly as it was, and is tried again', () => {
  const t = setup();
  assert.equal(t.run().status, 0);
  const before = t.head();
  t.release({ 'package-lock.json': 'two', 'scripts/telegram_scraper.js': '2;' });
  t.tool('npm', 'mkdir -p node_modules; exit 1');
  assert.equal(t.run().status, 1);
  assert.equal(t.head(), before);
  assert.equal(fs.readFileSync(t.at('intake/node_modules/from'), 'utf8'), 'one', 'its packages are untouched');
  assert.match(fs.readFileSync(t.at('state/intake_behind'), 'utf8'), /npm ci failed/);
  t.tool('npm', 'mkdir -p node_modules/dotenv; cp package-lock.json node_modules/from');
  assert.equal(t.run().status, 0);
  assert.equal(fs.existsSync(t.at('state/intake_behind')), false);
});

test('a failed restart is not forgotten; local code edits are never discarded', () => {
  const t = setup();
  t.tool('launchctl', 'exit 1');
  assert.equal(t.run().status, 1);
  t.launchctl('node scripts/telegram_scraper.js --watch');
  assert.equal(t.run().status, 0);
  assert.equal(t.restarts(), 1);
  t.write('intake', { 'scripts/telegram_scraper.js': 'mine;' });
  t.release({ 'scripts/telegram_scraper.js': '3;' });
  assert.equal(t.run().status, 1);
  assert.equal(fs.readFileSync(t.at('intake/scripts/telegram_scraper.js'), 'utf8'), 'mine;');
});

test('an intake that runs from another setup is never updated or restarted', () => {
  const t = setup();
  t.launchctl('node /elsewhere/run-intake.mjs');
  const before = t.head();
  t.release({ 'scripts/telegram_scraper.js': '2;' });
  const result = t.run();
  assert.equal(result.status, 0);
  assert.equal(t.head(), before);
  assert.equal(t.restarts(), 0);
});
