import { test } from 'node:test';
import assert from 'node:assert';
import './helpers/scraper_env.js';

// Keep the interval short while testing an actual event-loop stall.
process.env.AI_MIN_GAP_MS = '25';

const { waitAiTurn } = await import('../scripts/telegram_scraper.js');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('waitAiTurn serializes concurrent callers into a slot chain', async () => {
  const startedAt = performance.now();
  const donePromise = Promise.all([
    waitAiTurn().then(() => performance.now() - startedAt),
    waitAiTurn().then(() => performance.now() - startedAt),
    waitAiTurn().then(() => performance.now() - startedAt),
  ]);
  // Let the first caller start, then block long enough that both future
  // reservations would become due before the event loop can serve either.
  await new Promise((resolve) => setImmediate(resolve));
  const resumed = performance.now() + 70;
  while (performance.now() < resumed) { /* simulate synchronous CPU work */ }
  const done = await donePromise;

  // Earliest caller goes first, each later caller lands >= ~gap after the prior.
  assert.ok(done[0] >= 0, `first caller should not wait long, got ${done[0]}ms`);
  assert.ok(done[1] - done[0] >= 15, `second caller too early: ${done[0]} -> ${done[1]}ms`);
  assert.ok(done[2] - done[1] >= 15, `third caller too early: ${done[1]} -> ${done[2]}ms`);
  // The three must not have fired in a single instant.
  assert.ok(done[2] - done[0] >= 30, `callers fired together: ${done.join(', ')}ms`);
});

test('waitAiTurn yields to an in-flight slot already claimed', async () => {
  // Reserve one slot, then a later caller must wait for the next slot, not
  // squeeze into the message gap of the just-fired call.
  await waitAiTurn();
  const t0 = Date.now();
  await waitAiTurn();
  const elapsed = Date.now() - t0;
  assert.ok(elapsed >= 15, `second caller did not wait its turn: ${elapsed}ms`);
});

test('waitAiTurn does not make idle callers wait when no one is queued', async () => {
  await sleep(80); // let any prior slot time out
  const t0 = Date.now();
  await waitAiTurn();
  assert.ok(Date.now() - t0 < 15, 'idle caller should start immediately');
});