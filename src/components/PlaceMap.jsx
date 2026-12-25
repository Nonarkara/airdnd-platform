import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OVERLAYS, addBasemap } from '../lib/mapLayers';
import { useSite, useText } from '../lib/useSite';

const BANGKOK = [13.78, 100.58];
const NAMES_FROM_ZOOM = 13;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The middle of the crowd: the shops near Bangkok when there are any, else all of them. */
function boundsOf(venues) {
  const points = venues.filter((venue) => venue.place).map((venue) => venue.place.coords);
  const near = points.filter(([lat, lng]) => Math.abs(lat - BANGKOK[0]) < 0.35 && Math.abs(lng - BANGKOK[1]) < 0.35);
  const use = near.length >= 5 ? near : points;
  return use.length ? L.latLngBounds(use) : null;
}

export default function PlaceMap({ venues, selected, here, theme, onSelect }) {
  const { text } = useText();
  const { shops } = useSite();
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const pins = useRef(null);
  const select = useRef(onSelect);
  const [satellite, setSatellite] = useState(false);
  const [layers, setLayers] = useState([]);
  const [failed, setFailed] = useState(null);
  const signature = venues.map((venue) => venue.id).join();
  const fitted = useRef(null);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    const instance = L.map(box.current, { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 19 }).setView(BANGKOK, 11);
    instance.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    pins.current = L.layerGroup().addTo(instance);
    const names = () => box.current?.classList.toggle('has-names', instance.getZoom() >= NAMES_FROM_ZOOM);
    instance.on('zoomend', names);
    const resize = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    resize.observe(box.current);
    setMap(instance);
    return () => { resize.disconnect(); instance.remove(); setMap(null); };
  }, []);

  useEffect(() => (map ? addBasemap(map, { dark: theme === 'dark', satellite }) : undefined), [map, theme, satellite]);

  useEffect(() => {
    if (!map) return;
    pins.current.clearLayers();
    const drawn = selected && !venues.includes(selected) && !venues.some((venue) => venue.id === selected.id) ? [...venues, selected] : venues;
    for (const venue of drawn) {
      if (!venue.place) continue;
      const on = venue.id === selected?.id;
      const name = venue.name || text.noName;
      const above = on && map.getSize().x < 600; // no room beside the pin on a phone
      if (on && !venue.place.exact) L.circle(venue.place.coords, { radius: Math.max(venue.place.radiusKm, 0.6) * 1000, className: 'zone', interactive: false }).addTo(pins.current);
      const state = venue.place.exact ? venue.hours.state : 'area';
      L.marker(venue.place.coords, {
        icon: L.divIcon({ className: `pin pin--${state}${on ? ' is-on' : ''}`, iconSize: on ? [26, 26] : [16, 16] }),
        title: name, alt: name, keyboard: true, zIndexOffset: on ? 1000 : venue.hours.state === 'open' ? 100 : 0,
      })
        .bindTooltip(name, { permanent: true, direction: above ? 'top' : 'right', offset: above ? [0, -14] : [on ? 14 : 9, 0], className: on ? 'name is-on' : 'name' })
        .on('click', () => select.current(on ? null : venue.id))
        .addTo(pins.current);
    }
    if (here) L.marker(here, { icon: L.divIcon({ className: 'here', iconSize: [18, 18] }), interactive: false }).addTo(pins.current);
  }, [map, venues, selected, here, text]);

  // Move only for a reason: a shop was opened, the search changed, or the reader asked "near me".
  const target = selected ? `shop ${selected.id}` : here ? `here ${here}` : `list ${signature}`;
  useEffect(() => {
    if (!map || !shops || fitted.current === target) return;
    const first = fitted.current === null;
    fitted.current = target;
    const animate = !first && !still();
    if (selected?.place) map.setView(selected.place.coords, selected.place.exact ? 16 : 13, { animate });
    else if (selected) return;
    else if (here) map.setView(here, 13, { animate });
    else {
      const bounds = boundsOf(venues);
      if (bounds) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15, animate });
      else fitted.current = null;
    }
  }, [map, target, selected, here, venues, shops]);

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
      </p>
    </div>
  );
}
