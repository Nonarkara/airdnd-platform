#!/usr/bin/env node
/*
 * ops_watch.mjs — the M3's alarm. Called by publish_snapshot.sh at the end of
 * every run that gets past its rate limit, with the run's outcome.
 *
 *   node scripts/ops_watch.mjs --event ok|unchanged|fail|replaced [--detail "<what failed>"]
 *   node scripts/ops_watch.mjs --event unchanged --test   (sends a test message)
 *
 * It must work when the rest of the install is broken (Oct 2026: node_modules
 * went missing and the publisher failed silently for 11 days), so it imports
 * nothing outside Node itself: .env is parsed by hand, Telegram is plain fetch.
 *
 * Five alarms, each sent once when it starts, repeated every 6 h while it
 * lasts, and cleared with one "recovered" message:
 *   publish_failing — 3+ runs in a row failed
 *   content_stale   — newest listing in public/data.json older than STALE_HOURS
 *   intake_silent   — the intake log has not been written for INTAKE_SILENT_MIN
 *   site_replaced   — someone deployed another build over the published one
 *   intake_behind   — update_intake.sh has failed for over an hour
 * Every alarm is also appended to $STATE_DIR/alerts.log, sent or not.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const HOUR = 3_600_000;
export const RULES = {
  failStreak: 3,
  staleHours: Number(process.env.STALE_HOURS || 12),
  intakeSilentMin: Number(process.env.INTAKE_SILENT_MIN || 15),
  repeatHours: 6,
};

// Pure: given the previous state, this run's facts and the time, return the
// next state and the messages to send. Unit-tested; no I/O.
export function evaluate(prev, facts, now, rules = RULES) {
  const state = { failStreak: 0, alarms: {}, ...prev, alarms: { ...(prev?.alarms || {}) } };
  if (facts.event === 'replaced') {
    state.replacedAt = now;
  } else if (facts.event === 'fail') {
    state.failStreak += 1;
    state.lastError = facts.detail || 'unknown step';
  } else {
    state.failStreak = 0;
    if (facts.event === 'ok') state.lastSuccessAt = now;
  }

  const active = {};
  if (state.failStreak >= rules.failStreak) {
    active.publish_failing = `Publisher has failed ${state.failStreak} runs in a row: ${state.lastError}. The site is not updating.`;
  }
  if (Number.isFinite(facts.latestMs) && now - facts.latestMs > rules.staleHours * HOUR) {
    const h = Math.floor((now - facts.latestMs) / HOUR);
    active.content_stale = `Newest listing is ${h}h old. Intake or extraction may be stuck.`;
  }
  if (Number.isFinite(facts.intakeLogMs) && now - facts.intakeLogMs > rules.intakeSilentMin * 60_000) {
    const m = Math.floor((now - facts.intakeLogMs) / 60_000);
    active.intake_silent = `Intake has written nothing for ${m} min. The intake job is down.`;
  }

  if (Number.isFinite(facts.intakeBehindMs) && now - facts.intakeBehindMs > HOUR) {
    active.intake_behind = `The intake is still running old code: ${facts.intakeBehindWhy || 'its update keeps failing'}.`;
  }

  // Dec 2026: an unpushed build was deployed by hand over the published one and
  // stayed up for days while every other check was green.
  if (state.replacedAt && now - state.replacedAt < HOUR) {
    active.site_replaced = 'The live site was not the build of main. Something else deployed over it. Main has been published again; push the other work or it stays offline.';
  }

  const messages = [];
  for (const [key, text] of Object.entries(active)) {
    const a = state.alarms[key];
    if (!a) {
      state.alarms[key] = { since: now, lastSent: now };
      messages.push(`⚠ ${text}`);
    } else if (now - a.lastSent >= rules.repeatHours * HOUR) {
      state.alarms[key] = { ...a, lastSent: now };
      messages.push(`⚠ still: ${text}`);
    }
  }
  for (const key of Object.keys(state.alarms)) {
    if (!active[key]) {
      const mins = Math.round((now - state.alarms[key].since) / 60_000);
      messages.push(`✓ recovered: ${key.replace('_', ' ')} (lasted ${mins} min)`);
      delete state.alarms[key];
    }
  }
  return { state, messages };
}

// "KEY=value" lines only; quotes stripped. Never logs a value.
export function readEnvFile(file) {
  const out = {};
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of text.split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

function newestListingMs(dataFile) {
  try {
    const rows = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    const times = rows.map((r) => Date.parse(r.postedAt || r.updatedAt || '')).filter(Number.isFinite);
    return times.length ? Math.max(...times) : NaN;
  } catch {
    return NaN;
  }
}

function mtimeMs(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return NaN; }
}

const readText = (file) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return ''; } };

async function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const stateDir = process.env.AIRDND_STATE_DIR || '/Volumes/Data/AirDnD/state';
  const stateFile = path.join(stateDir, 'ops_watch.json');
  const intakeLog = process.env.INTAKE_LOG || path.join(os.homedir(), 'Library/Logs/airdnd-intake.log');
  const behind = path.join(stateDir, 'intake_behind'); // written by update_intake.sh
  const envFiles = [
    process.env.AIRDND_ENV_FILE,
    path.join(root, '.env'),
    '/Volumes/Data/AirDnD/intake/airdnd-platform/.env',
  ].filter(Boolean);
  const env = Object.assign({}, ...envFiles.reverse().map(readEnvFile), process.env);

  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { /* first run */ }
  const now = Date.now();
  const { state, messages } = evaluate(prev, {
    event: arg('event') || 'ok',
    detail: arg('detail'),
    latestMs: newestListingMs(path.join(root, 'public', 'data.json')),
    intakeLogMs: mtimeMs(intakeLog),
    intakeBehindMs: mtimeMs(behind),
    intakeBehindWhy: readText(behind),
  }, now);
  if (process.argv.includes('--test')) messages.push('test: alarms from this Mac reach this chat');

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
  if (!messages.length) return;

  const stamp = new Date(now).toISOString();
  fs.appendFileSync(path.join(stateDir, 'alerts.log'), messages.map((m) => `[${stamp}] ${m}\n`).join(''));
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = env.TELEGRAM_NOTIFY_CHAT_ID;
  if (!token || !chat) {
    console.log('ops_watch: no TELEGRAM_BOT_TOKEN / TELEGRAM_NOTIFY_CHAT_ID found; alert written to alerts.log only');
    return;
  }
  const text = `Sabai · ${os.hostname()}\n${messages.join('\n')}`;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.log(`ops_watch: Telegram answered ${res.status}`);
  } catch (error) {
    console.log(`ops_watch: could not reach Telegram (${error.message})`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.log(`ops_watch: ${error.message}`); });
}
