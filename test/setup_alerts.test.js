import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const script = new URL('../scripts/setup_alerts.mjs', import.meta.url).pathname;

// A stand-in Telegram: a stranger writes first, then the owner sends the number.
async function run({ intakeEnv, siteEnv = '' }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'alerts-'));
  const site = path.join(root, 'deploy/release-20261225/site');
  const intake = path.join(root, 'intake-now');
  fs.mkdirSync(site, { recursive: true });
  fs.mkdirSync(intake);
  fs.writeFileSync(path.join(intake, '.env'), intakeEnv);
  if (siteEnv) fs.writeFileSync(path.join(site, '.env'), siteEnv);

  let out = '';
  const sent = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (part) => { body += part; });
    req.on('end', () => {
      const code = /\n {4}(\d{4})\n/.exec(out)?.[1];
      let result = true;
      if (req.url.endsWith('/getMe')) result = { username: 'test_bot' };
      if (req.url.endsWith('/getUpdates')) {
        result = [{ message: { chat: { id: 111, type: 'private' }, text: 'hello' } }];
        if (code) result.push({ message: { chat: { id: 222, type: 'private' }, text: code } });
      }
      if (req.url.endsWith('/sendMessage')) sent.push(JSON.parse(body));
      res.end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));

  const child = spawn(process.execPath, [script], {
    env: { PATH: process.env.PATH, AIRDND_ROOT: root, AIRDND_INTAKE_DIR: intake, TELEGRAM_API: `http://127.0.0.1:${server.address().port}`, EVERY_MS: '20', WAIT_MS: '3000' },
  });
  child.stdout.on('data', (part) => { out += part; });
  const status = await new Promise((done) => child.on('close', done));
  server.close();
  const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };
  const result = { status, out, sent, intakeEnv: read(path.join(intake, '.env')), siteEnv: read(path.join(site, '.env')) };
  fs.rmSync(root, { recursive: true, force: true });
  return result;
}

test('alerts go to the chat that sends the number, and no secret is printed', async () => {
  const r = await run({ intakeEnv: 'TELEGRAM_BOT_TOKEN=12345:secret\nTELEGRAM_NOTIFY_CHAT_ID=\nOTHER=1\n' });
  assert.equal(r.status, 0, r.out);
  assert.equal(r.siteEnv, 'TELEGRAM_NOTIFY_CHAT_ID=222\n');
  assert.equal(r.intakeEnv, 'TELEGRAM_BOT_TOKEN=12345:secret\nOTHER=1\n'); // the empty line would have hidden it
  assert.equal(r.sent[0].chat_id, '222');
  assert.doesNotMatch(r.out, /secret|222/);
});

test('a chat already set is only tested', async () => {
  const intakeEnv = 'TELEGRAM_BOT_TOKEN=12345:secret\nTELEGRAM_NOTIFY_CHAT_ID=333\n';
  const r = await run({ intakeEnv });
  assert.equal(r.status, 0, r.out);
  assert.equal(r.intakeEnv, intakeEnv);
  assert.equal(r.siteEnv, '');
  assert.equal(r.sent[0].chat_id, '333');
});

test('no token sets nothing up', async () => {
  const r = await run({ intakeEnv: 'OTHER=1\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /no token/);
  assert.equal(r.siteEnv, '');
});
