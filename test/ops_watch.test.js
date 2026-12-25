import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluate, readEnvFile } from '../scripts/ops_watch.mjs';

const H = 3_600_000;
const rules = { failStreak: 3, staleHours: 12, intakeSilentMin: 15, repeatHours: 6 };
const fresh = { latestMs: 0, intakeLogMs: 0 };
const run = (state, facts, now) => evaluate(state, { ...fresh, latestMs: now, intakeLogMs: now, ...facts }, now, rules);

test('two failures stay quiet, the third alerts once with the failing step', () => {
  let s = {};
  let out;
  for (let i = 0; i < 2; i += 1) { out = run(s, { event: 'fail', detail: 'build failed' }, 1000 + i); s = out.state; }
  assert.deepEqual(out.messages, []);
  out = run(s, { event: 'fail', detail: 'build failed' }, 2000);
  assert.equal(out.messages.length, 1);
  assert.match(out.messages[0], /3 runs in a row: build failed/);
  out = run(out.state, { event: 'fail', detail: 'build failed' }, 3000);
  assert.deepEqual(out.messages, [], 'no repeat inside the 6h window');
});

test('an intake left on old code is reported after an hour, with the reason', () => {
  const now = 100 * H;
  assert.deepEqual(run({}, { event: 'ok', intakeBehindMs: now - H / 2, intakeBehindWhy: 'npm ci failed' }, now).messages, []);
  assert.match(run({}, { event: 'ok', intakeBehindMs: now - 2 * H, intakeBehindWhy: 'npm ci failed' }, now).messages[0], /old code: npm ci failed/);
});

test('a lasting alarm repeats after 6h and clears with one recovery message', () => {
  let { state } = run({}, { event: 'fail' }, 0);
  ({ state } = run(state, { event: 'fail' }, 1));
  let out = run(state, { event: 'fail' }, 2);
  out = run(out.state, { event: 'fail' }, 6 * H + 2);
  assert.match(out.messages[0], /^⚠ still:/);
  out = run(out.state, { event: 'ok' }, 6 * H + 3);
  assert.equal(out.messages.length, 1);
  assert.match(out.messages[0], /recovered: publish failing/);
  assert.deepEqual(out.state.alarms, {});
  assert.equal(out.state.failStreak, 0);
});

test('stale content and a silent intake log are separate alarms', () => {
  const now = 100 * H;
  const out = evaluate({}, { event: 'unchanged', latestMs: now - 13 * H, intakeLogMs: now - 20 * 60_000 }, now, rules);
  assert.equal(out.messages.length, 2);
  assert.ok(out.messages.some((m) => /13h old/.test(m)));
  assert.ok(out.messages.some((m) => /nothing for 20 min/.test(m)));
});

test('unknown facts (no data.json, no log) never raise an alarm', () => {
  const out = evaluate({}, { event: 'unchanged', latestMs: NaN, intakeLogMs: NaN }, 5 * H, rules);
  assert.deepEqual(out.messages, []);
});

test('reads KEY=value lines, strips quotes, ignores the rest', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'opsw-')), '.env');
  fs.writeFileSync(f, '# c\nTELEGRAM_BOT_TOKEN="abc"\nTELEGRAM_NOTIFY_CHAT_ID=42\nbad line\n');
  assert.deepEqual(readEnvFile(f), { TELEGRAM_BOT_TOKEN: 'abc', TELEGRAM_NOTIFY_CHAT_ID: '42' });
  assert.deepEqual(readEnvFile(f + '.missing'), {});
});

test('the watchdog imports nothing outside Node, so a broken install cannot silence it', () => {
  const src = fs.readFileSync(new URL('../scripts/ops_watch.mjs', import.meta.url), 'utf8');
  const imports = [...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports.filter((m) => !['fs', 'os', 'path', 'url'].includes(m)), []);
});

test('a site deployed over by another build raises its own alarm and clears after an hour', () => {
  let out = run({}, { event: 'replaced' }, 10 * H);
  assert.match(out.messages[0], /Something else deployed over it/);
  out = run(out.state, { event: 'ok' }, 10 * H + 60_000);
  assert.deepEqual(out.messages, []);
  out = run(out.state, { event: 'unchanged' }, 12 * H);
  assert.match(out.messages[0], /recovered: site replaced/);
});
