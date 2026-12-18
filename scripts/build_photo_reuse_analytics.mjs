import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export function summarizePhotoAudit(rows, { auditDate } = {}) {
  if (typeof auditDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(auditDate)
      || !Number.isFinite(Date.parse(auditDate)) || new Date(auditDate).toISOString().slice(0, 10) !== auditDate) {
    throw new Error('Expected an ISO audit date');
  }
  const result = {
    schemaVersion: 1, auditDate, basis: 'sha256', exportOccurrences: 0,
    exactImages: 0, extraExportCopies: 0, duplicateLogicalBytes: 0,
    imagesWithVerifiedHistory: 0, imagesReposted: 0, imagesAcrossChannels: 0, verifiedPostAppearances: 0,
  };
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const seen = new Set();
  for (const row of rows) {
    const { sha256, bytes, exportOccurrenceCount: n, duplicateExportCopies: extra,
      verifiedPostAppearances: appearances, verifiedChannelCount: channels } = row;
    if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) || seen.has(sha256)
        || !count(bytes) || bytes < 1 || !count(n) || n < 1 || extra !== n - 1
        || (appearances === null ? channels !== null : (!count(appearances) || !count(channels) || channels > appearances))) {
      throw new Error('Invalid or duplicate exact-photo audit row');
    }
    seen.add(sha256);
    result.exactImages++;
    result.exportOccurrences += n;
    result.extraExportCopies += extra;
    result.duplicateLogicalBytes += extra * bytes;
    if (appearances !== null) {
      result.imagesWithVerifiedHistory++;
      result.verifiedPostAppearances += appearances;
      if (appearances > 1) result.imagesReposted++;
      if (channels > 1) result.imagesAcrossChannels++;
    }
  }
  if (!result.exactImages || !Object.values(result).filter(v => typeof v === 'number').every(count)) {
    throw new Error('Empty or out-of-range exact-photo audit');
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [catalog, date, output] = process.argv.slice(2);
  if (!catalog || !date || !output) {
    throw new Error('Usage: node scripts/build_photo_reuse_analytics.mjs PRIVATE_CATALOG YYYY-MM-DD OUTPUT');
  }
  const lines = createInterface({ input: createReadStream(catalog), crlfDelay: Infinity });
  const rows = [];
  for await (const line of lines) if (line.trim()) rows.push(JSON.parse(line));
  const aggregate = summarizePhotoAudit(rows, { auditDate: date });
  // Allowlisted aggregate fields only. No image paths, source IDs, or hashes.
  writeFileSync(output, JSON.stringify(aggregate, null, 2) + '\n');
}
