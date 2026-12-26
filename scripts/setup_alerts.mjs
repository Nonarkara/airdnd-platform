#!/usr/bin/env node
/**
 * Point the publisher's failure alerts at the owner's Telegram. Run on the Studio.
 *
 * Never prints a token or a chat id. With no token on this Mac, it asks for one
 * from @BotFather and hides it as it is pasted. A new chat is the one that sends
 * the bot the four digits shown here, so a stranger is never chosen. Writes to
 * the release folder's .env, which ops_watch.mjs reads.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { Writable } from 'stream';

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

async function call(token, method, body, { soft } = {}) {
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
  if (soft && (res.status === 400 || res.status === 403)) return null; // this bot cannot write there yet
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

// Appended to the release folder's .env; nothing else on this Mac reads the line.
function save(key, value) {
  const text = read(siteEnv);
  const kept = text.replace(new RegExp(`${line(key).source}\\n?`, 'gm'), '');
  fs.writeFileSync(siteEnv, `${kept && !kept.endsWith('\n') ? `${kept}\n` : kept}${key}=${value}\n`, { mode: 0o600 });
}

function askHidden(question) {
  process.stdout.write(question);
  const nowhere = new Writable({ write: (chunk, encoding, done) => done() });
  const input = readline.createInterface({ input: process.stdin, output: nowhere, terminal: Boolean(process.stdin.isTTY) });
  return new Promise((done) => {
    input.on('close', () => done(''));
    input.question('', (answer) => { done(answer.trim()); input.close(); });
  });
}

let token = find('TELEGRAM_BOT_TOKEN');
if (!token) {
  console.log(`There is no Telegram bot on this Mac yet. To make one:
  1. In Telegram, open @BotFather and send /newbot
  2. Give it any name, then a username ending in "bot"
  3. Copy the token it sends back
`);
  token = await askHidden('Paste the token here, then press Return (it stays hidden): ');
  console.log('');
  if (!/^\d+:[\w-]+$/.test(token)) stop('That does not look like a bot token. Nothing was saved. Run this again.');
  await call(token, 'getMe'); // saved only once Telegram accepts it
  save('TELEGRAM_BOT_TOKEN', token);
}

const hello = (to) => call(token, 'sendMessage', { chat_id: to, text: 'Sabai: failed updates will be reported here.' }, { soft: true });
let chat = find('TELEGRAM_NOTIFY_CHAT_ID');
if (!chat || !(await hello(chat))) {
  const bot = await call(token, 'getMe');
  const code = String(Math.floor(1000 + Math.random() * 9000));
  console.log(`\nIn Telegram, open @${bot.username}, press Start, and send it this number:\n\n    ${code}\n\nWaiting up to three minutes...`);
  const until = Date.now() + WAIT_MS;
  let found = '';
  while (!found && Date.now() < until) {
    const updates = await call(token, 'getUpdates');
    const mine = updates.find((u) => u.message?.chat?.type === 'private' && u.message.text?.trim() === code);
    if (mine) found = String(mine.message.chat.id);
    else await new Promise((done) => setTimeout(done, EVERY_MS));
  }
  if (!found) stop('The number did not arrive. No alerts set up. Run this again for a new one.');
  save('TELEGRAM_NOTIFY_CHAT_ID', found);
  if (find('TELEGRAM_NOTIFY_CHAT_ID') !== found) stop('An older chat setting on this Mac would be used instead. Tell Claude: old chat.');
  chat = found;
  if (!(await hello(chat))) stop('Telegram would not deliver the test message. Tell Claude: test failed.');
}

console.log('Done. A test message is in your Telegram. Failed updates will be reported there.');
