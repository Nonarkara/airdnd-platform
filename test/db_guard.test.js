import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const guard = new URL('../scripts/db_guard.sh', import.meta.url).pathname;

// Fake pg_isready and ps: the database is down while the lock exists, and
// `owner` is what the process number in the lock now belongs to.
function station({ owner, port = '5432', commands = '' }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbg-'));
  const bin = path.join(root, 'bin');
  const data = path.join(root, 'data');
  fs.mkdirSync(bin); fs.mkdirSync(data);
  const lock = path.join(data, 'postmaster.pid');
  fs.writeFileSync(lock, `4242\n${data}\n1700000000\n${port}\n`);
  fs.writeFileSync(path.join(root, '.s.PGSQL.5432.lock'), `4242\n${data}\n`);
  const tool = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  tool('pg_isready', `[ -f '${lock}' ] && exit 2; exit 0`);
  tool('ps', `case "$1" in -p) echo '${owner}' ;; *) printf '%s\\n' '${commands.replace('DATA', data)}' ;; esac`);
  const run = (...args) => spawnSync('bash', [guard, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, DB_GUARD_DATA_DIRS: data, DB_GUARD_SOCKET_DIR: root, DB_GUARD_AGENTS: root, DB_GUARD_WAIT: '1', DATABASE_URL: 'postgresql://localhost:5432/airdnd' },
  });
  return { root, data, lock, run };
}

test('a lock whose process number now belongs to something else is set aside', () => {
  const s = station({ owner: '/usr/libexec/somethingd' });
  const out = s.run();
  assert.equal(out.status, 0, out.stdout);
  assert.equal(fs.existsSync(s.lock), false);
  assert.equal(fs.readdirSync(s.data).filter((f) => f.startsWith('postmaster.pid.stale-')).length, 1, 'renamed, not deleted');
  assert.equal(fs.existsSync(path.join(s.root, '.s.PGSQL.5432.lock')), false);
});

test('a running PostgreSQL is never touched', () => {
  for (const s of [
    station({ owner: '/opt/homebrew/opt/postgresql@17/bin/postgres' }),
    station({ owner: 'other', commands: '/opt/homebrew/bin/postgres -D DATA' }),
  ]) {
    assert.equal(s.run().status, 1);
    assert.equal(fs.existsSync(s.lock), true);
  }
});

test("another instance's lock, on another port, is left alone", () => {
  const s = station({ owner: 'other', port: '5433' });
  assert.equal(s.run().status, 1);
  assert.equal(fs.existsSync(s.lock), true);
});

test('--where names the data folder it watches and changes nothing', () => {
  const s = station({ owner: 'other' });
  const out = s.run('--where');
  assert.equal(out.status, 0);
  assert.match(out.stdout, new RegExp(`port 5432: ${s.data}`));
  assert.equal(fs.existsSync(s.lock), true);
});
