// Runs scripts/install_auto_publish.sh in a throwaway home, with stand-ins for
// the macOS tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SCRIPT = path.resolve('scripts/install_auto_publish.sh');

function setup({ release = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-'));
  const at = (...parts) => path.join(dir, ...parts);
  const write = (name, text, mode) => { fs.mkdirSync(path.dirname(at(name)), { recursive: true }); fs.writeFileSync(at(name), text, { mode }); };
  const tool = (name, body) => write(`bin/${name}`, `#!/bin/bash\n${body}\n`, 0o755);
  tool('launchctl', `echo "$@" >> ${at('launchctl.log')}`);
  tool('plutil', `echo ${at('intake')}`);
  tool('pmset', 'echo " sleep 0"');
  write('root/media-build/.wrangler/cache/wrangler-account.json', '{"account":{"id":"acc123"}}');
  write('intake/.env', 'TELEGRAM_BOT_TOKEN=secret-token\nTELEGRAM_NOTIFY_CHAT_ID=42\n');
  if (release) write('root/deploy/release-20261225/site/scripts/publish_snapshot.sh', `echo "ran read-only=$PGOPTIONS account=$CLOUDFLARE_ACCOUNT_ID"; exit 3\n`);
  const run = () => spawnSync('bash', [SCRIPT], { encoding: 'utf8', env: { PATH: `${at('bin')}:${process.env.PATH}`, HOME: at('home'), AIRDND_ROOT: at('root'), NODE_BIN: process.execPath } });
  const plist = () => fs.readFileSync(at('home/Library/LaunchAgents/org.nonarkara.airdnd-release.plist'), 'utf8');
  return { at, run, plist };
}

test('the job publishes with a read-only database and leaves other jobs alone', () => {
  const t = setup();
  const result = t.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /every 10 minutes/);
  assert.match(result.stdout, /Failure alerts: to your Telegram/);
  assert.doesNotMatch(result.stdout + t.plist(), /secret-token/);
  assert.ok(t.plist().includes(`<key>INTAKE_LOG</key><string>${t.at('intake/runtime/logs/intake.log')}</string>`));
  const calls = fs.readFileSync(t.at('launchctl.log'), 'utf8');
  assert.doesNotMatch(calls, /airdnd-(intake|publish)/);
  assert.match(calls, /^bootstrap /m);

  // Run what the job would run.
  const code = t.plist().match(/<string>-e<\/string>\s*<string>(.*)<\/string>/)[1];
  const env = Object.fromEntries([...t.plist().matchAll(/<key>([A-Z_]+)<\/key><string>([^<]*)<\/string>/g)].map((m) => [m[1], m[2]]));
  const job = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', env: { ...env, PATH: process.env.PATH } });
  assert.equal(job.stdout.trim(), 'ran read-only=-c default_transaction_read_only=on account=acc123');
  assert.equal(job.status, 3);
});

test('on a Mac without the release folder nothing is changed', () => {
  const t = setup({ release: false });
  const result = t.run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Nothing was changed/);
  assert.equal(fs.existsSync(t.at('home')), false);
});
