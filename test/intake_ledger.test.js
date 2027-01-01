import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, toCsv } from '../scripts/lib/intake_ledger.js';

const row = (day, kind, messages, fresh, repeats, wordless, channel = '@a') => ({ day, channel, kind, messages, fresh, repeats, wordless });

test('the summary covers the last 30 days, by kind, and adds up', () => {
  const out = summarize([
    row('2026-11-01', 'listing', 99, 99, 0, 0),
    row('2026-12-10', 'unknown', 5, 0, 0, 5),
    row('2026-12-31', 'listing', 20, 2, 18, 0),
    row('2026-12-31', 'listing', 10, 1, 9, 0, '@b'),
  ]);
  assert.deepEqual([out.from, out.to, out.messages, out.fresh, out.repeats, out.wordless], ['2026-12-10', '2026-12-31', 35, 3, 27, 5]);
  assert.deepEqual(out.kinds.map((k) => [k.kind, k.messages]), [['listing', 30], ['unknown', 5]]);
  assert.equal(summarize([]), null);
});

test('the ledger file quotes a channel name that holds a comma', () => {
  assert.match(toCsv([row('2026-12-31', 'listing', 1, 1, 0, 0, 'Spa, "best"')]), /2026-12-31,"Spa, ""best""",listing,1,1,0,0/);
});
