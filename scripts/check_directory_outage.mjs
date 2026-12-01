import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const site = new URL(process.argv[2] || 'http://127.0.0.1:4187/');
const evidence = process.argv[3];
if (evidence) await mkdir(evidence, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of [390, 1024, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      reducedMotion: 'reduce',
    });
    let fail = true;
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== site.origin) return route.abort();
      if (url.pathname === '/data.json' && fail) return route.fulfill({ status: 503 });
      return route.continue();
    });
    await page.goto(site.href, { waitUntil: 'domcontentloaded' });
    const inventory = page.locator('#live-listings');
    const panel = inventory.locator('.grid-state-card');
    const status = panel.getByRole('status');
    const retry = panel.getByRole('button');
    const rows = inventory.locator('.ledger-head');
    await status.waitFor();
    assert.equal(await rows.count(), 0, 'An unavailable directory must not show listing rows.');
    assert.equal(await inventory.locator('.filter-refresh').count(), 0);
    await retry.scrollIntoViewIfNeeded();
    if (evidence) await page.screenshot({ path: resolve(evidence, `outage-${width}.png`) });
    const geometry = await panel.evaluate((el) => {
      const status = el.querySelector('[role="status"]').getBoundingClientRect();
      const button = el.querySelector('button').getBoundingClientRect();
      return {
        panelHeight: Math.round(el.getBoundingClientRect().height),
        gap: Math.round(button.top - status.bottom),
        buttonHeight: Math.round(button.height),
        pageOverflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.ok(geometry.panelHeight <= 152 && geometry.gap <= 24, JSON.stringify(geometry));
    assert.ok(geometry.buttonHeight >= 44 && geometry.pageOverflow === 0, JSON.stringify(geometry));

    fail = false;
    await retry.focus();
    await page.keyboard.press('Enter');
    await rows.waitFor({ state: 'attached' });
    await inventory.locator('.section-meta').getByText('Verified snapshot').waitFor();
    fail = true;
    await inventory.locator('.filter-refresh').click();
    await inventory.locator('.section-meta').getByText('Cached snapshot').waitFor();
    assert.equal(await rows.count(), 1, 'Refreshing should keep the most recent successful snapshot.');
    console.log(width, geometry);
    await page.close();
  }
} finally {
  await browser.close();
}
