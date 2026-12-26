#!/usr/bin/env node
/**
 * Make the Studio's running intake keep each new message's extra details.
 *
 * The Studio runs its own checkout, so this adds one field to the file it
 * really uses, restarts it and watches. Unless new messages arrive cleanly, it
 * puts the old file back. Run with the path of a folder holding main's
 * scripts/lib/message_extras.js:
 *   node add_message_details.mjs <path to that checkout>
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PSQL = process.env.PSQL || '/opt/homebrew/opt/postgresql@17/bin/psql';
const LAUNCHCTL = process.env.LAUNCHCTL || 'launchctl';
const WAIT_MS = Number(process.env.WAIT_MS || 360_000);
const EVERY_MS = Number(process.env.EVERY_MS || 5_000);
const source = process.argv[2] || process.cwd();
const stop = (why) => { console.log(why); process.exit(1); };
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function fromPlist(key) {
  try {
    return run('plutil', ['-extract', `EnvironmentVariables.${key}`, 'raw', '-o', '-',
      path.join(os.homedir(), 'Library/LaunchAgents/org.nonarkara.airdnd-intake.plist')]);
  } catch {
    return '';
  }
}

const intake = process.env.AIRDND_INTAKE_DIR || fromPlist('AIRDND_INTAKE_DIR');
if (!intake) stop('No intake job on this Mac (this is not the Studio). Nothing was changed.');
const database = process.env.DATABASE_URL || fromPlist('DATABASE_URL') || 'postgresql://localhost:5432/airdnd';
const pipeline = path.join(intake, 'scripts/listing_pipeline.js');
const extras = path.join(intake, 'scripts/lib/message_extras.js');
const log = path.join(intake, 'runtime/logs/intake.log');
const backup = `${pipeline}.before-details`;

const before = fs.readFileSync(pipeline, 'utf8');
if (before.includes('message_extras.js')) stop('The intake already keeps message details. Nothing was changed.');
const anchor = /^([ \t]*)linked_companion_id: companionIdMap\.get\(msgId\) \|\| null,[ \t]*$/gm;
if ([...before.matchAll(anchor)].length !== 1) stop('The intake code differs from what this expects. Nothing was changed. Tell Claude: code differs.');
const sql = (query) => run(PSQL, [database, '-tAc', query]);
let column;
try {
  column = sql("select count(*) from information_schema.columns where table_name='channel_messages' and column_name='raw_json'");
} catch {
  stop('Could not ask the database. Nothing was changed. Tell Claude: no database.');
}
if (column !== '1') stop('The database has no place for the details. Nothing was changed. Tell Claude: no column.');

const restart = () => run(LAUNCHCTL, ['kickstart', '-k', `gui/${process.getuid()}/org.nonarkara.airdnd-intake`]);
const putBack = () => {
  fs.copyFileSync(backup, pipeline);
  fs.rmSync(extras, { force: true });
  restart();
};

fs.copyFileSync(pipeline, backup);
fs.copyFileSync(path.join(source, 'scripts/lib/message_extras.js'), extras);
fs.writeFileSync(pipeline, `import { messageExtras } from './lib/message_extras.js';\n${before.replace(anchor, (line, indent) => `${line}\n${indent}raw_json: messageExtras(msg),`)}`);
try {
  run(process.execPath, ['--check', pipeline]);
} catch {
  fs.copyFileSync(backup, pipeline);
  fs.rmSync(extras, { force: true });
  stop('The changed file did not pass its check. It was put back. Tell Claude: check failed.');
}

const from = fs.existsSync(log) ? fs.statSync(log).size : 0;
const since = Math.floor(Date.now() / 1000);
try {
  restart();
} catch {
  try { putBack(); } catch { /* the old file is back; launchctl is what failed */ }
  stop('The intake could not be restarted, so the old file is back. Tell Claude: restart failed.');
}
console.log('Restarted the intake. Watching for new messages (up to six minutes)...');

const until = Date.now() + WAIT_MS;
let arrived = 0;
while (Date.now() < until && !arrived) {
  await new Promise((done) => setTimeout(done, EVERY_MS));
  const fresh = fs.existsSync(log) ? fs.readFileSync(log).subarray(from).toString('utf8') : '';
  if (/Message archive failed|SyntaxError|ERR_MODULE_NOT_FOUND/.test(fresh)) break;
  try { arrived = Number(sql(`select count(*) from channel_messages where created_at > to_timestamp(${since})`)); } catch { break; }
}
if (!arrived) {
  putBack();
  stop('No new message was stored cleanly, so the old intake is back. Tell Claude: rolled back.');
}
console.log(`Done. ${arrived} new message(s) stored. Details are kept from now on.`);
