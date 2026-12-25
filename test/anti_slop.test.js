// Keeps the design from sliding back. Cheap: reads the source, opens no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { siteText } from '../src/text/site.js';
import { insightsText } from '../src/text/findings.js';
import { healthText } from '../src/text/health.js';
import { aboutText } from '../src/text/about.js';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = ['src/index.css', 'src/styles/doc.css'].map(read).join('\n');
const screens = ['src/pages', 'src/components'].flatMap((dir) => fs.readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith('.jsx')).map((f) => `${dir}/${f}`));

test('no emoji stand in for icons', () => {
  for (const file of screens) assert.deepEqual(read(file).match(/\p{Emoji_Presentation}/gu) || [], [], file);
});

test('no gradients, no rounded boxes, no ruled lines between rows', () => {
  assert.doesNotMatch(css, /gradient\(/);
  for (const [, value] of css.matchAll(/border-radius:\s*([^;]+);/g)) assert.match(value, /^(0|50%)$/, 'only pins and dots are round');
  assert.doesNotMatch(css, /border-(top|bottom)(-width)?:\s*1px/);
  assert.doesNotMatch(css, /\b(dashed|dotted)\b/);
});

test('type comes in few sizes, none under 12 px', () => {
  const sizes = new Set([...css.matchAll(/font(?:-size)?:[^;]*?(\d+)px/g)].map(([, px]) => Number(px)));
  assert.ok(Math.min(...sizes) >= 12, [...sizes].join(' '));
  assert.ok(sizes.size <= 8, [...sizes].join(' '));
});

test('running text keeps to the measure: 50 to 70 characters a line', () => {
  for (const rule of [/\.figure__say \{[^}]*var\(--measure\)/, /\.figure__basis \{[^}]*var\(--measure\)/, /\.doc p, \.doc li \{[^}]*var\(--measure\)/]) assert.match(css, rule);
  const [, em] = css.match(/\[lang\|='en'\] \{ --measure: (\d+)em/);
  assert.ok(em >= 25 && em <= 31, `${em}em`);
});

const shape = (value) => (typeof value === 'string' ? (value.match(/\{\w+\}/g) || []).sort().join() : Array.isArray(value) ? value.map(shape) : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, shape(v)]).sort()));

test('Thai and Chinese say everything the English says, with the same numbers', () => {
  for (const [name, texts] of Object.entries({ siteText, insightsText, healthText, aboutText })) {
    for (const language of ['th', 'zh']) assert.deepEqual(Object.keys(texts[language]).sort(), Object.keys(texts.en).sort(), `${name}.${language}`);
    for (const language of ['th', 'zh']) for (const key of Object.keys(texts.en)) assert.deepEqual(shape(texts[language][key]), shape(texts.en[key]), `${name}.${language}.${key}`);
  }
});
