import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OVERLAYS, addBasemap } from '../lib/mapLayers';
import { groupPins } from '../lib/pinGroups';
import { fill } from '../text/site';
import { NEAR_KM } from '../lib/venueMap';
import { useSite, useText } from '../lib/useSite';

const BANGKOK = [13.78, 100.58];
const NAMES_FROM_ZOOM = 14;
const GROUP_BELOW_ZOOM = 15;
const APART = 34; // px: closer than this, two pins cannot be told apart or tapped
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The middle of the crowd: the shops near Bangkok when there are any, else all of them. */
function boundsOf(venues) {
  const points = venues.filter((venue) => venue.place).map((venue) => venue.place.coords);
  const near = points.filter(([lat, lng]) => Math.abs(lat - BANGKOK[0]) < 0.35 && Math.abs(lng - BANGKOK[1]) < 0.35);
  const use = near.length >= 5 ? near : points;
  return use.length ? L.latLngBounds(use) : null;
}

export default function PlaceMap({ venues, selected, here, asked, finding, onLocate, theme, onSelect }) {
  const { text } = useText();
  const { shops } = useSite();
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const pins = useRef(null);
  const select = useRef(onSelect);
  const [satellite, setSatellite] = useState(false);
  const [layers, setLayers] = useState([]);
  const [failed, setFailed] = useState(null);
  const signature = venues.map((venue) => venue.id).sort().join(); // the order changes as shops open and close
  const fitted = useRef(null);
  const before = useRef(null); // the view to come back to after a shop
  const [zoom, setZoom] = useState(11);
  const [drawn, setDrawn] = useState(true); // false while "List only" hides the map
  const answered = useRef(null); // the last Near me press the map has moved for
  const [corner, setCorner] = useState(null); // where the Near me button sits, above the zoom

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    const instance = L.map(box.current, { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 19 }).setView(BANGKOK, 11);
    instance.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    const near = L.control({ position: 'bottomright' });
    near.onAdd = () => { const slot = L.DomUtil.create('div'); L.DomEvent.disableClickPropagation(slot); setCorner(slot); return slot; };
    near.addTo(instance);
    pins.current = L.layerGroup().addTo(instance);
    instance.on('zoomend', () => { box.current?.classList.toggle('has-names', instance.getZoom() >= NAMES_FROM_ZOOM); setZoom(instance.getZoom()); });
    const resize = new ResizeObserver(() => { instance.invalidateSize({ pan: false }); setDrawn(Boolean(box.current?.clientWidth)); });
    resize.observe(box.current);
    setMap(instance);
    return () => { resize.disconnect(); instance.remove(); setMap(null); };
  }, []);

  useEffect(() => (map ? addBasemap(map, { dark: theme === 'dark', satellite }) : undefined), [map, theme, satellite]);

  useEffect(() => {
    if (!map) return;
    pins.current.clearLayers();
    // The list beside the map is the keyboard's way to every shop, so pins are no tab stops.
    const pin = (venue, on) => {
      const name = venue.name || text.noName;
      const above = on && map.getSize().x < 600; // no room beside the pin on a phone
      if (on && !venue.place.exact) L.circle(venue.place.coords, { radius: Math.max(venue.place.radiusKm, 0.6) * 1000, className: 'zone', interactive: false }).addTo(pins.current);
      const state = venue.place.exact ? venue.hours.state : 'area';
      L.marker(venue.place.coords, {
        icon: L.divIcon({ className: `pin pin--${state}${on ? ' is-on' : ''}`, iconSize: on ? [26, 26] : [16, 16] }),
        title: name, alt: name, keyboard: false, zIndexOffset: on ? 1000 : venue.hours.state === 'open' ? 100 : 0,
      })
        .bindTooltip(name, { permanent: true, direction: above ? 'top' : 'right', offset: above ? [0, -14] : [on ? 14 : 9, 0], className: on ? 'name is-on' : 'name' })
        .on('click', () => select.current(on ? null : venue.id))
        .addTo(pins.current);
    };
    const others = venues.filter((venue) => venue.place && venue.id !== selected?.id)
      .map((venue) => ({ venue, ...map.project(venue.place.coords, zoom) }));
    for (const { members } of groupPins(others, zoom < GROUP_BELOW_ZOOM ? APART : 0)) {
      if (members.length === 1) { pin(members[0].venue, false); continue; }
      const open = members.some(({ venue }) => venue.hours.state === 'open');
      const label = fill(text.group, { n: members.length });
      L.marker(members[0].venue.place.coords, {
        icon: L.divIcon({ className: `group${open ? ' group--open' : ''}`, html: String(members.length), iconSize: [32, 32] }),
        title: label, alt: label, keyboard: false, zIndexOffset: 200,
      }).on('click', () => {
        const bounds = L.latLngBounds(members.map(({ venue }) => venue.place.coords));
        map.setView(bounds.getCenter(), Math.min(17, Math.max(map.getBoundsZoom(bounds, false, L.point(40, 40)), map.getZoom() + 2)), { animate: !still() });
      }).addTo(pins.current);
    }
    if (selected?.place) pin(selected, true);
    if (here) L.marker(here, { icon: L.divIcon({ className: 'here', iconSize: [18, 18] }), interactive: false, keyboard: false }).addTo(pins.current);
  }, [map, venues, selected, here, text, zoom]);

  // Move only for a reason: a shop was opened, the search changed, or the reader asked "near me".
  const target = selected ? `shop ${selected.id}` : `${here ? `here ${asked}` : 'list'} ${signature}`;
  useEffect(() => {
    if (!map || !shops || !drawn || fitted.current === target) return; // a hidden map has no size to fit
    const last = fitted.current;
    fitted.current = target;
    const animate = last !== null && !still();
    const fromShop = last?.startsWith('shop ');
    if (selected) {
      if (last && !fromShop) before.current = [map.getCenter(), map.getZoom()];
      if (selected.place) map.setView(selected.place.coords, selected.place.exact ? Math.max(16, map.getZoom()) : 13, { animate });
      return;
    }
    const pressed = Boolean(here) && answered.current !== asked;
    if (here) answered.current = asked;
    if (fromShop && before.current && !pressed) { map.setView(...before.current, { animate }); return; }
    // Near me: the reader and the five nearest shops. Far from any shop, the reader on the press, then the shops.
    const nearest = here ? venues.filter((venue) => venue.distance != null && venue.distance <= NEAR_KM).slice(0, 5) : [];
    if (pressed && !nearest.length) { map.setView(here, 11, { animate }); return; }
    const bounds = nearest.length ? L.latLngBounds([here, ...nearest.map((venue) => venue.place.coords)]) : boundsOf(venues);
    if (bounds) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate });
    else fitted.current = null;
  }, [map, target, selected, here, asked, venues, shops, drawn]);

  const wanted = layers.join();
  useEffect(() => {
    if (!map) return undefined;
    let live = true;
    const added = [];
    for (const id of wanted.split(',').filter(Boolean)) {
      const onError = () => { if (live) { setFailed(id); setLayers((now) => now.filter((entry) => entry !== id)); } };
      OVERLAYS.find((overlay) => overlay.id === id).load({ listings: shops || [], text: { hivCases: text.overlay.hiv }, onError })
        .then((layer) => { if (live) { layer.addTo(map); added.push(layer); } }, onError);
    }
    return () => { live = false; added.forEach((layer) => layer.remove()); };
  }, [map, wanted, shops, text]);

  return (
    <div className="map">
      <div ref={box} className="map__canvas" role="region" aria-label={text.map} />
      {corner && createPortal(
        <button type="button" className="locate" onClick={onLocate} aria-disabled={finding}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="10" cy="10" r="1.6" fill="currentColor" /><path d="M10 1v4M10 15v4M1 10h4M15 10h4" stroke="currentColor" strokeWidth="1.8" /></svg>
          {finding ? text.finding : text.nearMe}
        </button>, corner,
      )}
      <p className="sr" role="status">{finding ? text.finding : ''}</p>
      <details className="layers">
        <summary>{text.layers}</summary>
        <fieldset>
          <legend className="sr">{text.layers}</legend>
          <label><input type="checkbox" checked={satellite} onChange={() => setSatellite(!satellite)} />{text.satellite}</label>
          {OVERLAYS.map(({ id }) => (
            <label key={id}><input type="checkbox" checked={layers.includes(id)} onChange={() => { setFailed(null); setLayers((now) => (now.includes(id) ? now.filter((entry) => entry !== id) : [...now, id])); }} />{text.overlay[id]}</label>
          ))}
          {failed && <p role="status">{text.layerFailed}</p>}
        </fieldset>
      </details>
      <p className="key" aria-label={text.mapLegend}>
        <span><i className="dot dot--open" />{text.legendOpen}</span>
        <span><i className="dot dot--closed" />{text.legendShut}</span>
        <span><i className="dot dot--area" />{text.legendArea}</span>
        <span className="key__group"><i className="group">8</i>{text.legendGroup}</span>
      </p>
    </div>
  );
}
