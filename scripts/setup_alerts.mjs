#!/usr/bin/env node
/**
 * Point the publisher's failure alerts at the owner's Telegram. Run on the Studio.
 *
 * Never prints a token or a chat id. The chat is the one that sends the bot the
 * four digits shown here, so a stranger who messages the bot is never chosen.
 * Writes one line to the release folder's .env, which ops_watch.mjs reads.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const ROOT = process.env.AIRDND_ROOT || '/Volumes/Data/AirDnD';
const SITE = path.join(ROOT, 'deploy/release-20261225/site');
const API = process.env.TELEGRAM_API || 'https://api.telegram.org';
const WAIT_MS = Number(process.env.WAIT_MS || 180_000);
const EVERY_MS = Number(process.env.EVERY_MS || 3_000);

const stop = (why) => { console.log(why); process.exit(1); };

function intakeDir() {
  if (process.env.AIRDND_INTAKE_DIR) return process.env.AIRDND_INTAKE_DIR;
  try {
    return execFileSync('plutil', ['-extract', 'EnvironmentVariables.AIRDND_INTAKE_DIR', 'raw', '-o', '-',
      path.join(os.homedir(), 'Library/LaunchAgents/org.nonarkara.airdnd-intake.plist')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };
const line = (key) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(.*?)[ \\t\\r]*$`, 'm');
const valueIn = (file, key) => line(key).exec(read(file))?.[1].replace(/^(['"])(.*)\1$/, '$2');

async function call(token, method, body) {
  let res;
  try {
    res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    stop('Could not reach Telegram. Check the internet connection and run this again.');
  }
  const json = await res.json().catch(() => ({}));
  if (json.ok) return json.result;
  if (res.status === 401) stop('Telegram refused the bot token. Tell Claude: the token is not valid.');
  if (res.status === 409) stop('Another program is reading this bot\'s messages. Tell Claude: error 409.');
  return stop(`Telegram answered ${res.status} to ${method}. Tell Claude.`);
}

if (!fs.existsSync(SITE)) stop(`No release folder at ${SITE} (this is not the Studio). Nothing was changed.`);

// The same files ops_watch reads, strongest first.
const intake = intakeDir();
const siteEnv = path.join(SITE, '.env');
const files = [intake && path.join(intake, '.env'), siteEnv, path.join(ROOT, 'intake/airdnd-platform/.env')].filter(Boolean);
const find = (key) => { for (const file of files) { const value = valueIn(file, key); if (value) return value; } return ''; };

// An empty line in a stronger file would hide a value set in a weaker one.
for (const file of files) {
  for (const key of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_NOTIFY_CHAT_ID']) {
    if (valueIn(file, key) === '') fs.writeFileSync(file, read(file).replace(new RegExp(`${line(key).source}\\n?`, 'gm'), ''));
  }
}

const token = find('TELEGRAM_BOT_TOKEN');
if (!token) stop('No Telegram bot token was found on this Mac. No alerts set up. Tell Claude: no token.');

let chat = find('TELEGRAM_NOTIFY_CHAT_ID');
if (!chat) {
  const bot = await call(token, 'getMe');
  const code = String(Math.floor(1000 + Math.random() * 9000));
  console.log(`\nIn Telegram, open @${bot.username} and send it this number:\n\n    ${code}\n\nWaiting up to three minutes...`);
  const until = Date.now() + WAIT_MS;
  while (!chat && Date.now() < until) {
    const updates = await call(token, 'getUpdates');
    const mine = updates.find((u) => u.message?.chat?.type === 'private' && u.message.text?.trim() === code);
    if (mine) chat = String(mine.message.chat.id);
    else await new Promise((done) => setTimeout(done, EVERY_MS));
  }
  if (!chat) stop('The number did not arrive. No alerts set up. Run this again for a new one.');

  const text = read(siteEnv);
  fs.appendFileSync(siteEnv, `${text && !text.endsWith('\n') ? '\n' : ''}TELEGRAM_NOTIFY_CHAT_ID=${chat}\n`, { mode: 0o600 });
}

await call(token, 'sendMessage', { chat_id: chat, text: 'Sabai: failed updates will be reported here.' });
console.log('Done. A test message is in your Telegram. Failed updates will be reported there.');
