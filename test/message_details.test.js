import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { messageExtras } from '../scripts/lib/message_extras.js';

const repo = new URL('..', import.meta.url).pathname;

test('keeps the details of a message and never a person', () => {
  const extras = messageExtras({
    message: '#spa see https://maps.app.goo.gl/x',
    views: 12,
    fwdFrom: { fromId: { userId: 999 }, fromName: 'Somebody', date: 0 },
    entities: [{ className: 'MessageEntityHashtag', offset: 0, length: 4 }, { className: 'MessageEntityUrl', offset: 9, length: 25 }],
    media: { document: { mimeType: 'video/mp4', size: 2048, attributes: [{ w: 640, h: 360, duration: 8 }] } },
  });
  assert.deepEqual(extras, { views: 12, forwarded: {}, links: ['https://maps.app.goo.gl/x'], hashtags: ['#spa'], file: { mime: 'video/mp4', bytes: 2048, width: 640, height: 360, seconds: 8 } });
  assert.equal(messageExtras({ message: 'hello' }), null);
});

// A pretend Studio: an intake without the field, a psql and a launchctl.
async function patch({ arrives, code, patched = false }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'details-'));
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.mkdirSync(path.join(root, 'runtime/logs'), { recursive: true });
  const old = code ?? fs.readFileSync(path.join(repo, 'scripts/listing_pipeline.js'), 'utf8')
    .replace("import { messageExtras } from './lib/message_extras.js';\n", '')
    .replace('      raw_json: messageExtras(msg),\n', '');
  const file = path.join(root, 'scripts/listing_pipeline.js');
  fs.writeFileSync(file, old);
  fs.writeFileSync(path.join(root, 'runtime/logs/intake.log'), '');
  fs.writeFileSync(path.join(root, 'scripts/telegram_scraper.js'), 'commitHighWaterMark(); await archiveChannelMessages(x);');
  if (patched) {
    // As a run cut off half way leaves it.
    fs.writeFileSync(`${file}.before-details`, old);
    fs.writeFileSync(file, `import './lib/message_extras.js';\n${old}`);
  }
  fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
  const tool = (name, body) => { const at = path.join(root, name); fs.writeFileSync(at, `#!/bin/sh\n${body}\n`, { mode: 0o755 }); return at; };
  const env = {
    PATH: process.env.PATH, AIRDND_INTAKE_DIR: root, DATABASE_URL: 'x', EVERY_MS: '20', WAIT_MS: '400',
    PSQL: tool('psql', `case "$3" in *information_schema*) echo 1;; *"raw_json is not null"*) echo ${arrives};; *) echo 99;; esac`),
    LAUNCHCTL: tool('launchctl', 'exit 0'),
  };
  let out = '';
  const child = spawn(process.execPath, [path.join(repo, 'scripts/add_message_details.mjs'), repo], { env });
  child.stdout.on('data', (part) => { out += part; });
  const status = await new Promise((done) => child.on('close', done));
  const result = { status, out, old, now: fs.readFileSync(file, 'utf8'), added: fs.existsSync(path.join(root, 'scripts/lib/message_extras.js')) };
  fs.rmSync(root, { recursive: true, force: true });
  return result;
}

test('adds the field when new messages arrive', async () => {
  const r = await patch({ arrives: 3 });
  assert.equal(r.status, 0, r.out);
  assert.match(r.now, /raw_json: messageExtras\(msg\),/);
  assert.ok(r.added);
});

test('puts the old intake back when nothing arrives with details', async () => {
  const r = await patch({ arrives: 0 });
  assert.equal(r.status, 1);
  assert.equal(r.now, r.old);
  assert.equal(r.added, false);
});

test('leaves code it does not recognise alone', async () => {
  const r = await patch({ arrives: 3, code: 'export const x = 1;\n' });
  assert.equal(r.status, 1);
  assert.match(r.out, /code differs/);
  assert.equal(r.now, r.old);
});

test('a run that was cut off is undone on the next one', async () => {
  const r = await patch({ arrives: 0, patched: true });
  assert.equal(r.status, 1);
  assert.match(r.out, /did not finish/);
  assert.equal(r.now, r.old);
});
