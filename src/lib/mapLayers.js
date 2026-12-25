import L from 'leaflet';
import { buildHealthMatrix, loadFormalization, loadProvinceHiv } from './health';

// Basemaps and optional layers for the map page. None of them needs a key.

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const ESRI_CREDIT = 'Map &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, OpenStreetMap';
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const esri = (service, options) => L.tileLayer(`${ESRI}/${service}/MapServer/tile/{z}/{y}/{x}`, { attribution: ESRI_CREDIT, maxZoom: 19, ...options });
// OpenStreetMap: every soi, with its name in Thai, which is what finding a door takes.
const streets = () => [L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: OSM_CREDIT, maxZoom: 19, className: 'street' })];
const spare = () => [esri('World_Street_Map', { className: 'street' })];
const night = () => [esri('Canvas/World_Dark_Gray_Base', { maxNativeZoom: 16 }), esri('Canvas/World_Dark_Gray_Reference', { maxNativeZoom: 16 })];
const aerial = () => [esri('World_Imagery', { attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' }), esri('Reference/World_Transportation', { attribution: '' })];

/** Adds the ground and returns its cleanup. If a tile server stops answering, another takes over. */
export function addBasemap(map, { dark, satellite }) {
  const first = satellite ? aerial() : dark ? night() : streets();
  let group = L.layerGroup(first).addTo(map);
  let failures = 0;
  first[0].on('tileerror', () => {
    failures += 1;
    if (failures !== 6) return;
    group.remove();
    group = L.layerGroup(satellite || dark ? streets() : spare()).addTo(map);
  });
  return () => group.remove();
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dot = (coords, className, html, radius = 4) => L.circleMarker(coords, { radius, className, renderer: L.svg() }).bindPopup(html);

function tiles(url, options, onError) {
  let failures = 0;
  return L.tileLayer(url, options).on('tileerror', () => {
    failures += 1;
    if (failures === 4) onError();
  });
}

async function loadLongdo() {
  const response = await fetch('/data/longdo_pois.json');
  if (!response.ok) throw new Error(`longdo ${response.status}`);
  const { pois } = await response.json();
  // 1,480 points draw on one canvas; as separate elements they stall a phone.
  const renderer = L.canvas();
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--shut').trim();
  return L.layerGroup(pois.map((poi) => L.circleMarker([poi.latitude, poi.longitude], {
    renderer, radius: 3, weight: 0, fillColor: ink, fillOpacity: 0.7,
  }).bindPopup(`<strong>${escapeHtml(poi.nameTh || poi.name)}</strong><br>${escapeHtml(poi.addressTh || poi.location || '')}`
    + `${poi.phone ? `<br><a href="tel:${escapeHtml(poi.phone)}">${escapeHtml(poi.phone)}</a>` : ''}`)),
  { attribution: 'Places &copy; <a href="https://map.longdo.com">Longdo Map</a>, CC BY-SA 4.0' });
}

async function loadHiv({ listings, text }) {
  const [hiv, formalization] = await Promise.all([loadProvinceHiv(), loadFormalization().catch(() => null)]);
  const rows = buildHealthMatrix(hiv, listings, formalization).provinces.filter((row) => row.lat != null && row.lng != null);
  const max = Math.max(...rows.map((row) => row.newCases2566 || 0), 1);
  return L.layerGroup(rows.map((row) => dot([row.lat, row.lng], 'vhiv',
    `<strong>${escapeHtml(row.name)}</strong><br>${escapeHtml(text.hivCases)}: ${(row.newCases2566 || 0).toLocaleString()}`,
    5 + Math.sqrt((row.newCases2566 || 0) / max) * 26)));
}

// The satellite product is published about three days late.
const rainDate = () => new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);

export const OVERLAYS = [
  { id: 'longdo', load: loadLongdo },
  {
    id: 'air',
    load: async ({ onError }) => tiles('https://tiles.aqicn.org/tiles/usepa-aqi/{z}/{x}/{y}.png?token=demo', {
      attribution: 'Air quality &copy; <a href="https://aqicn.org">aqicn.org</a>', maxZoom: 18, opacity: 0.8,
    }, onError),
  },
  {
    id: 'rain',
    load: async ({ onError }) => tiles(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${rainDate()}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`, {
      attribution: 'Rain &copy; NASA GPM IMERG', maxNativeZoom: 6, maxZoom: 18, opacity: 0.6,
    }, onError),
  },
  { id: 'hiv', load: loadHiv },
];
