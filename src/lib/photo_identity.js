// Which picture a photo address shows. The same photo is posted many times and
// was saved under a new file name each time; Telegram's own photo id, or the
// library's content hash, tells the copies apart from the originals.
export function pictureKey(url) {
  const text = String(url || '');
  return text.match(/\/library\/[0-9a-f]{2}\/([0-9a-f]{64})/)?.[1]
    || text.match(/_photo(\d{6,})\.\w+(?:$|\?)/)?.[1]
    || text;
}

/** The same list with each picture once, first address kept. */
export function uniquePhotos(urls) {
  const seen = new Set();
  return (Array.isArray(urls) ? urls : []).filter((url) => {
    const key = pictureKey(url);
    if (!url || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
