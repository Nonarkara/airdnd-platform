// What came through the channels, counted. Nothing is removed from the archive:
// this records how much of it was new, how much repeated and how much had no
// words, so what the site leaves out is still on the record. Counts only.
import fs from 'node:fs';
import path from 'node:path';

const DAYS = 30;

// A text is "new" the first time its letters (Latin, Thai, Chinese) are seen,
// anywhere in the archive; emoji, digits, spacing and punctuation do not count.
const SQL = `
  WITH keyed AS (
    SELECT id, message_date, coalesce(channel_name, channel_id) AS channel, message_type AS kind,
           nullif(regexp_replace(lower(coalesce(message_text, '')), '[^a-zก-๙一-鿿]+', '', 'g'), '') AS key
    FROM channel_messages WHERE message_date IS NOT NULL
  ), ranked AS (
    SELECT *, CASE WHEN key IS NOT NULL THEN row_number() OVER (PARTITION BY md5(key) ORDER BY message_date, id) END AS nth
    FROM keyed
  )
  SELECT to_char(message_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day, channel, kind,
         count(*)::int AS messages,
         count(*) FILTER (WHERE nth = 1)::int AS fresh,
         count(*) FILTER (WHERE nth > 1)::int AS repeats,
         count(*) FILTER (WHERE key IS NULL)::int AS wordless
  FROM ranked GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`;

const FIELDS = ['messages', 'fresh', 'repeats', 'wordless'];
const csvCell = (value) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));

/** The last 30 days by kind, for the site. */
export function summarize(rows, days = DAYS) {
  if (!rows.length) return null;
  const last = rows.reduce((max, row) => (row.day > max ? row.day : max), rows[0].day);
  const from = new Date(Date.parse(last) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const kinds = new Map();
  const total = Object.fromEntries(FIELDS.map((field) => [field, 0]));
  for (const row of rows.filter((r) => r.day >= from)) {
    if (!kinds.has(row.kind)) kinds.set(row.kind, { kind: row.kind, ...Object.fromEntries(FIELDS.map((field) => [field, 0])) });
    for (const field of FIELDS) { kinds.get(row.kind)[field] += row[field]; total[field] += row[field]; }
  }
  return { from: rows.find((row) => row.day >= from).day, to: last, ...total, kinds: [...kinds.values()].sort((a, b) => b.messages - a.messages) };
}

export function toCsv(rows) {
  const head = ['day', 'channel', 'kind', ...FIELDS];
  return `${[head, ...rows.map((row) => head.map((field) => row[field]))].map((cells) => cells.map(csvCell).join(',')).join('\n')}\n`;
}

/** Counts the archive, writes the full ledger to `file`, returns the summary. */
export async function intakeLedger(db, file) {
  const { rows } = await db.pool.query(SQL);
  if (file && rows.length) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, toCsv(rows));
    fs.renameSync(`${file}.tmp`, file);
  }
  return summarize(rows);
}
