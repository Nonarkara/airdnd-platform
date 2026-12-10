/**
 * The ban-list tells, measured on rendered pages rather than grepped from
 * source. Source counts lie in both directions: a rule can exist and never
 * match, and a style can arrive from a token three files away.
 *
 * Per route and viewport it counts what a reader actually sees:
 *   sizes     distinct computed font sizes on visible text (cap: 8)
 *   caps      visible text runs set in text-transform: uppercase
 *   italic    visible text runs set in italic
 *   rails     boxes with a coloured left edge >= 2px ("colour down one side")
 *   eyebrows  .eyebrow / kicker labels above a heading
 *   dots      status dots
 *   narrow    a sentence (>30 chars) squeezed into a box under 120px wide
 *
 *   node scripts/msh/tells.mjs <base> [--json out.json] [--max] [--only find,atlas]
 * --max exits non-zero if caps, italic, rails, eyebrows, dots or narrow are
 * above zero, or sizes above 8.
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
import { ROUTES } from '../otop/routes.mjs';

const BASE = (process.argv[2] || 'http://localhost:4401').replace(/\/+$/, '');
const jsonAt = process.argv.indexOf('--json');
const OUT = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const STRICT = process.argv.includes('--max');
const onlyAt = process.argv.indexOf('--only');
const ONLY = onlyAt > 0 ? process.argv[onlyAt + 1].split(',') : null;
const VIEWPORTS = [{ width: 390, height: 844 }, { width: 1440, height: 900 }];

function measure() {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.left > -1000;
  };
  // Leaflet's own controls carry their own type and frame; they are the map's
  // instrument, not the page's design, and are judged with the map.
  const ours = (el) => !el.closest('.leaflet-container');
  const textEls = [...document.querySelectorAll('body *')].filter(ours).filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0) && visible(el));
  const sizes = new Set(), caps = [], italic = [], narrow = [];
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    sizes.add(cs.fontSize);
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (cs.textTransform === 'uppercase' && /[a-z]/i.test(own) && own !== own.toUpperCase()) caps.push(own.slice(0, 30));
    if (cs.fontStyle === 'italic') italic.push(own.slice(0, 30));
    const w = el.getBoundingClientRect().width;
    if (own.length > 30 && w < 120 && cs.display !== 'inline') narrow.push(`${Math.round(w)}px: ${own.slice(0, 30)}`);
  }
  // A rail is colour down ONE side: a thick left edge with no matching right
  // edge. A box ruled on all four sides is a frame, not a rail.
  const rails = [...document.querySelectorAll('body *')].filter(ours).filter((el) => {
    if (!visible(el)) return false;
    const cs = getComputedStyle(el);
    return parseFloat(cs.borderLeftWidth) >= 2 && cs.borderLeftStyle !== 'none' && parseFloat(cs.borderRightWidth) < 1;
  }).length + [...document.querySelectorAll('.t-rail')].filter(visible).length;
  return {
    sizes: sizes.size,
    caps: caps.length, capsSample: caps.slice(0, 4),
    italic: italic.length,
    rails,
    eyebrows: [...document.querySelectorAll('.eyebrow, .chapter-kicker')].filter(visible).length,
    dots: [...document.querySelectorAll('.dot')].filter(visible).length,
    narrow: narrow.length, narrowSample: narrow.slice(0, 3),
    screens: +(document.scrollingElement.scrollHeight / innerHeight).toFixed(1),
  };
}

const browser = await chromium.launch();
const rows = [];
for (const route of ROUTES.filter((r) => !ONLY || ONLY.includes(r.name))) {
  const path = route.name === 'province' ? '/province/46/' : route.path;
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: vp });
    // A page that did not load is not a clean page. Chrome's own error page
    // carries no capitals and no rails, so an unreachable server used to
    // score zero on every count; it is recorded as unrendered and fails.
    let loadError = null;
    await page.goto(`${BASE}${path}${route.query ? (path.includes('?') ? '&' : '?') + route.query : ''}`, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => { loadError = e.message.split('\n')[0]; });
    // Measure the page the reader gets, not the shell before the data lands.
    // The first version of this counter waited 800ms and reported 7 sizes on
    // a page that renders 23: it was reading the loading state. Wait for the
    // h1, then for the document height to stop moving.
    await page.waitForSelector('main h1', { timeout: 20000 }).catch(() => {});
    let last = -1;
    for (let i = 0; i < 30; i++) {
      const h = await page.evaluate(() => document.scrollingElement.scrollHeight);
      const loading = await page.evaluate(() => /Loading|กำลังโหลด/.test(document.querySelector('main')?.innerText ?? ''));
      if (h === last && !loading) break;
      last = h;
      await page.waitForTimeout(500);
    }
    const rendered = !loadError && await page.$('main h1') !== null;
    const m = rendered ? await page.evaluate(measure)
      : { sizes: 0, caps: 0, capsSample: [], italic: 0, rails: 0, eyebrows: 0, dots: 0, narrow: 0, narrowSample: [], screens: 0 };
    rows.push({ route: route.name, w: vp.width, rendered, loadError, ...m });
    await page.close();
  }
}
await browser.close();

const pad = (s, n) => String(s).padEnd(n);
console.log(pad('route', 12) + pad('w', 6) + pad('sizes', 7) + pad('caps', 6) + pad('ital', 6) + pad('rails', 7) + pad('brow', 6) + pad('dots', 6) + pad('narrow', 8) + 'screens');
for (const r of rows) console.log(pad(r.route, 12) + pad(r.w, 6) + pad(r.sizes, 7) + pad(r.caps, 6) + pad(r.italic, 6) + pad(r.rails, 7) + pad(r.eyebrows, 6) + pad(r.dots, 6) + pad(r.narrow, 8) + r.screens);
const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
console.log(`\ntotal  caps ${sum('caps')} · italic ${sum('italic')} · rails ${sum('rails')} · eyebrows ${sum('eyebrows')} · dots ${sum('dots')} · narrow ${sum('narrow')} · max sizes ${Math.max(...rows.map((r) => r.sizes))}`);
if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 2));
if (STRICT) {
  const bad = rows.filter((r) => !r.rendered || r.caps || r.italic || r.rails || r.eyebrows || r.dots || r.narrow || r.sizes > 8);
  if (bad.length) { console.error(`\n${bad.length} route-viewports carry a banned tell`); for (const b of bad.slice(0, 8)) console.error(' ', b.route, b.w, b.rendered ? JSON.stringify({ caps: b.capsSample, narrow: b.narrowSample }) : `DID NOT RENDER: ${b.loadError ?? 'no main h1'}`); process.exit(1); }
  console.log('\nno banned tell on any route');
}
