// What the last photo filing runs said, so a fault can be read from the live site
// instead of from the Studio. No paths, addresses or long numbers leave the machine.
import fs from 'node:fs';

const LINE = /^(\[photo-library\] |(?:[A-Za-z]*Error|error):)/;

export function photoFilingNotes(log) {
  return String(log).split('\n').filter((line) => LINE.test(line)).slice(-4).map((line) => line
    .replace(/\S+@\S+/g, '(email)')
    .replace(/(?:\/[^\s'",:/]+){2,}\/?/g, '(path)')
    .replace(/[0-9a-f]{16,}|\d{9,}/g, '(number)')
    .slice(0, 200));
}

export function readPhotoFilingNotes(file) {
  try { return photoFilingNotes(fs.readFileSync(file, 'utf8').slice(-20_000)); } catch { return []; }
}
