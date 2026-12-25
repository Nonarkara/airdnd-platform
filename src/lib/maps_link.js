// What a shop's own Google Maps link says about where it is. Pure: the network
// lives in scripts/resolve_map_links.js.
//
// A short link redirects to a long one. Some long ones carry the point
// (!3d…!4d…). The rest carry the place id, and Google's embed page for that id
// states the point next to the id. Nothing else on a Google page is trusted:
// the first resolver read the page's default viewport and put dozens of shops
// on the same spot (13.9522, 100.565).

const inThailand = (lat, lng) => lat > 5 && lat < 21 && lng > 97 && lng < 106;
const point = (lat, lng) => (inThailand(Number(lat), Number(lng)) ? [Number(lat), Number(lng)] : null);

function decode(value) {
  try { return decodeURIComponent(value); } catch { return String(value || ''); }
}

/** { point, cid } from a long Google Maps URL. Either may be null. */
export function readMapsUrl(url) {
  const text = decode(url);
  const marker = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)
    || text.match(/[?&](?:q|query|destination)=(-?\d+\.\d{3,}),\s*\+?(-?\d+\.\d{3,})/);
  const pair = text.match(/0x[0-9a-f]+:(0x[0-9a-f]+)/i);
  const cid = pair ? BigInt(pair[1]).toString() : text.match(/[?&]cid=(\d+)/)?.[1] || null;
  return { point: marker ? point(marker[1], marker[2]) : null, cid };
}

export const embedUrl = (cid, language = 'en') => `https://maps.google.com/maps?cid=${cid}&output=embed&hl=${language}`;

const JSON_STRING = '"((?:[^"\\\\]|\\\\.)*)"';
const unquote = (value) => { try { return JSON.parse(`"${value}"`); } catch { return value; } };

/**
 * The place an embed page describes: { name, address, phone, point }.
 * Null unless the page repeats the id that was asked for.
 */
export function readEmbedPage(html, cid) {
  const text = String(html || '');
  const match = text.match(new RegExp(
    `\\["0x[0-9a-f]+:0x[0-9a-f]+",${JSON_STRING},\\[(-?\\d+\\.?\\d*),(-?\\d+\\.?\\d*)\\],"${cid}"\\],${JSON_STRING}`,
  ));
  const at = match && point(match[2], match[3]);
  if (!at) return null;
  const name = unquote(match[4]).trim();
  const label = unquote(match[1]).trim();
  const phone = text.match(/"tel:(\+?\d{8,15})"/)?.[1] || null;
  return { name, address: label.startsWith(name) ? label.slice(name.length).trim() || null : label, phone, point: at };
}

/** One cache key per link: tracking parameters change with every share. */
export const linkKey = (url) => (/(?:goo\.gl|g\.co)\//.test(url) ? url.replace(/[?#].*$/, '') : url).replace(/…+$/, '');
