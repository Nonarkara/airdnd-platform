import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { formatDistance } from '../lib/mapAvailability';
import { formatLineUrl, formatMapsUrl, formatTelDisplay, formatTelLink } from '../lib/normalization';
import { areaOptions, inArea, matchesSearch, sortVenues, toVenue } from '../lib/venueMap';
import { OVERLAYS, addBasemap } from '../lib/mapLayers';
import './VenueMap.css';

/**
 * The map page: one list, one set of pins.
 *
 * The list and the map are two views of the same rows. Choosing a venue in
 * either selects it in both, and its details open in the list, so there is
 * one place to read and nothing floats over the map. Context layers start off.
 */

const BANGKOK = [13.7563, 100.5018];

function venueIcon(venue, selected) {
  const classes = ['vpin', venue.place.exact ? 'vpin--exact' : 'vpin--area'];
  if (venue.hours.state === 'closed') classes.push('is-closed');
  if (selected) classes.push('is-selected');
  // The hit area is larger than the mark, so a pin can be tapped with a thumb.
  return L.divIcon({ className: 'vpin-hit', html: `<span class="${classes.join(' ')}"></span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
}

const clusterIcon = (cluster) => L.divIcon({
  className: 'vcluster-hit', html: `<span class="vcluster">${cluster.getChildCount()}</span>`, iconSize: [40, 40], iconAnchor: [20, 20],
});

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export default function VenueMap({ listings, isLoading, onOpenListing, language = 'en', theme = 'light', t }) {
  const text = t.map;
  const mapNode = useRef(null);
  const mapRef = useRef(null);
  const clusterRef = useRef(null);
  const markersRef = useRef(new Map());
  const overlaysRef = useRef(new Map());
  const listRef = useRef(null);
  const fittedKey = useRef(null);
  const movedFor = useRef(null);

  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [me, setMe] = useState(null);
  const [locate, setLocate] = useState('idle');
  const [layersOpen, setLayersOpen] = useState(false);
  const [active, setActive] = useState({});
  const [layerError, setLayerError] = useState(null);
  const [satellite, setSatellite] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const venues = useMemo(
    () => listings.map((listing) => toVenue(listing, { now, language, from: me })).map((venue) => ({ ...venue, name: venue.name || text.unnamed })),
    [listings, now, language, me, text],
  );
  const areas = useMemo(() => areaOptions(venues), [venues]);
  const shown = useMemo(
    () => sortVenues(venues.filter((venue) => inArea(venue, area) && (!openOnly || venue.hours.state === 'open') && matchesSearch(venue, deferredQuery))),
    [venues, area, openOnly, deferredQuery],
  );
  const placedCount = shown.filter((venue) => venue.place).length;

  // One map for the life of the page.
  useEffect(() => {
    const map = L.map(mapNode.current, { center: BANGKOK, zoom: 10, minZoom: 5, maxZoom: 18, zoomControl: false });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const cluster = L.markerClusterGroup({ maxClusterRadius: 38, showCoverageOnHover: false, iconCreateFunction: clusterIcon });
    cluster.addTo(map);
    mapRef.current = map;
    clusterRef.current = cluster;
    const resize = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resize.observe(mapNode.current);
    const overlays = overlaysRef.current;
    return () => {
      resize.disconnect();
      overlays.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => addBasemap(mapRef.current, { dark: theme === 'dark', satellite }), [theme, satellite]);

  // Pins follow the filtered list.
  useEffect(() => {
    const cluster = clusterRef.current;
    const markers = new Map();
    for (const venue of shown) {
      if (!venue.place) continue;
      const marker = L.marker(venue.place.coords, { icon: venueIcon(venue, false), title: venue.name, alt: venue.name, keyboard: false });
      marker.on('click', () => setSelectedId(venue.id));
      markers.set(venue.id, { marker, venue });
    }
    cluster.clearLayers();
    cluster.addLayers([...markers.values()].map(({ marker }) => marker));
    markersRef.current = markers;
  }, [shown]);

  // Frame the results when the question changes, not when the clock ticks.
  useEffect(() => {
    const key = `${area}|${openOnly}|${deferredQuery}|${Boolean(me)}|${listings.length > 0}`;
    if (fittedKey.current === key) return;
    fittedKey.current = key;
    const points = shown.filter((venue) => venue.place).map((venue) => venue.place.coords);
    if (!points.length) return;
    if (me) {
      mapRef.current.fitBounds(L.latLngBounds([me, ...points.slice(0, 8)]).pad(0.15), { maxZoom: 14 });
      return;
    }
    // With no filter, frame Greater Bangkok: one shop in Chiang Mai should not
    // shrink the other sixty to a dot.
    const unfiltered = !area && !openOnly && !deferredQuery;
    const near = unfiltered ? points.filter(([lat, lng]) => Math.abs(lat - BANGKOK[0]) < 0.35 && Math.abs(lng - BANGKOK[1]) < 0.35) : points;
    mapRef.current.fitBounds(L.latLngBounds(near.length ? near : points).pad(0.08), { maxZoom: 14 });
  }, [shown, area, openOnly, deferredQuery, me, listings.length]);

  // Selection: lift the pin out of its cluster so it is always visible. The
  // view moves only when the selection does, never because a minute passed.
  useEffect(() => {
    const moved = movedFor.current !== selectedId;
    movedFor.current = selectedId;
    if (moved && selectedId) {
      listRef.current?.querySelector(`[data-venue="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    const entry = markersRef.current.get(selectedId);
    if (!entry) return undefined;
    const { marker, venue } = entry;
    const map = mapRef.current;
    const cluster = clusterRef.current;
    cluster.removeLayer(marker);
    marker.setIcon(venueIcon(venue, true)).setZIndexOffset(1000).addTo(map);
    const circle = venue.place.exact || !venue.place.radiusKm ? null : L.circle(venue.place.coords, {
      radius: venue.place.radiusKm * 1000, className: 'varea', interactive: false,
    }).addTo(map);
    if (moved && (map.getZoom() < 13 || !map.getBounds().pad(-0.1).contains(venue.place.coords))) {
      map.setView(venue.place.coords, Math.max(map.getZoom(), venue.place.exact ? 15 : 13));
    }
    return () => {
      circle?.remove();
      marker.remove();
      marker.setIcon(venueIcon(venue, false)).setZIndexOffset(0);
      cluster.addLayer(marker);
    };
  }, [selectedId, shown]);

  // "You are here" with the 1 km a person might walk.
  useEffect(() => {
    if (!me) return undefined;
    const group = L.layerGroup([
      L.circle(me, { radius: 1000, className: 'vme-ring', interactive: false }),
      L.circleMarker(me, { radius: 7, className: 'vme', interactive: false }),
    ]).addTo(mapRef.current);
    return () => group.remove();
  }, [me]);

  const findMe = () => {
    if (me) {
      setMe(null);
      setLocate('idle');
      return;
    }
    if (!navigator.geolocation) {
      setLocate('error');
      return;
    }
    setLocate('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setMe([coords.latitude, coords.longitude]); setLocate('idle'); },
      () => setLocate('error'),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  };

  const toggleLayer = async (overlay) => {
    const turnOn = !active[overlay.id];
    setActive((current) => ({ ...current, [overlay.id]: turnOn }));
    setLayerError(null);
    const layers = overlaysRef.current;
    if (!turnOn) {
      layers.get(overlay.id)?.remove();
      return;
    }
    const fail = () => {
      layers.get(overlay.id)?.remove();
      layers.delete(overlay.id);
      setActive((current) => ({ ...current, [overlay.id]: false }));
      setLayerError(overlay.id);
    };
    try {
      if (!layers.has(overlay.id)) layers.set(overlay.id, await overlay.load({ listings, text, onError: fail }));
      if (mapRef.current) layers.get(overlay.id)?.addTo(mapRef.current);
    } catch {
      fail();
    }
  };

  const clear = () => { setQuery(''); setArea(''); setOpenOnly(false); };
  const filtered = Boolean(query || area || openOnly);

  const hoursLine = ({ hours }) => {
    if (hours.state === 'unknown') return text.hoursUnknown;
    if (hours.allDay) return text.allDay;
    return fill(hours.state === 'open' ? text.openUntil : text.closedUntil, { time: hours.at });
  };
  const lastPost = (venue) => (venue.postedAt
    ? fill(text.lastPost, { date: new Date(venue.postedAt).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }) })
    : null);

  return (
    <div className="vmap">
      <section className="vmap__side" aria-label={text.listLabel}>
        <div className="vmap__controls">
          <h1>{text.title}</h1>
          <input
            type="search" className="vmap__search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={text.search} aria-label={text.search}
          />
          <div className="vmap__filters">
            <select value={area} onChange={(event) => setArea(event.target.value)} aria-label={text.area}>
              <option value="">{text.allAreas}</option>
              {areas.map(({ province, count, districts }) => (
                <optgroup key={province} label={province}>
                  <option value={province}>{`${fill(text.allOf, { area: province })} (${count})`}</option>
                  {districts.map(({ district, count: n }) => <option key={district} value={`${province}|${district}`}>{`${district} (${n})`}</option>)}
                </optgroup>
              ))}
            </select>
            <button type="button" aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>{text.openNow}</button>
            <button type="button" aria-pressed={Boolean(me)} onClick={findMe} disabled={locate === 'busy'}>{locate === 'busy' ? text.locating : text.nearMe}</button>
          </div>
          {locate === 'error' && <p className="vmap__note" role="alert">{text.locateError}</p>}
          <p className="vmap__count" role="status">
            {isLoading ? text.loading : fill(text.count, { total: shown.length, placed: placedCount })}
            {filtered && <button type="button" className="vmap__clear" onClick={clear}>{text.clear}</button>}
          </p>
        </div>

        <ul className="vmap__list" ref={listRef}>
          {shown.map((venue) => {
            const selected = venue.id === selectedId;
            const { listing } = venue;
            const tel = formatTelLink(listing.phone);
            const line = formatLineUrl(listing.lineUrl);
            const maps = formatMapsUrl(listing.mapsUrl, listing.latitude, listing.longitude, {
              precision: listing.geoPrecision, name: listing.name, location: listing.location,
            });
            return (
              <li key={venue.id} data-venue={venue.id} className={selected ? 'is-selected' : undefined}>
                <button type="button" className="vmap__row" aria-expanded={selected} onClick={() => setSelectedId(selected ? null : venue.id)}>
                  <span className="vmap__name">{venue.name}</span>
                  {venue.distance != null && <span className="vmap__distance">{venue.place.exact ? '' : '~'}{formatDistance(venue.distance)}</span>}
                  <span className="vmap__area">{venue.area || text.noArea}</span>
                  <span className={`vmap__hours is-${venue.hours.state}`}>{hoursLine(venue)}</span>
                </button>
                {selected && (
                  <div className="vmap__detail">
                    {listing.location && <p>{listing.location}</p>}
                    {!venue.place && <p className="vmap__note">{text.notPlaced}</p>}
                    {venue.place && !venue.place.exact && <p className="vmap__note">{text.areaOnly}</p>}
                    <div className="vmap__actions">
                      {tel && <a className="is-primary" href={tel}>{text.call} {formatTelDisplay(listing.phone)}</a>}
                      {line && <a href={line} target="_blank" rel="noreferrer">LINE</a>}
                      {maps && <a href={maps} target="_blank" rel="noreferrer">{text.directions}</a>}
                      <button type="button" onClick={() => onOpenListing(listing)}>{text.photos}</button>
                    </div>
                    {venue.postedAt > 0 && <p className="vmap__posted">{lastPost(venue)}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!isLoading && shown.length === 0 && <p className="vmap__empty">{text.none} <button type="button" className="vmap__clear" onClick={clear}>{text.clear}</button></p>}
      </section>

      <div className="vmap__stage">
        <div ref={mapNode} className="vmap__canvas" role="application" aria-label={text.mapLabel} />
        <div className="vmap__layers">
          <button type="button" aria-expanded={layersOpen} onClick={() => setLayersOpen(!layersOpen)}>{text.layers}</button>
          {layersOpen && (
            <div className="vmap__panel">
              <label><input type="checkbox" checked={satellite} onChange={() => setSatellite(!satellite)} />{text.satellite}</label>
              {OVERLAYS.map((overlay) => (
                <label key={overlay.id}>
                  <input type="checkbox" checked={Boolean(active[overlay.id])} onChange={() => toggleLayer(overlay)} />
                  <span>{text.overlays[overlay.id]}{active[overlay.id] && <small>{text.overlayNotes[overlay.id]}</small>}</span>
                </label>
              ))}
              {layerError && <p role="status">{fill(text.layerError, { layer: text.overlays[layerError] })}</p>}
            </div>
          )}
        </div>
        <p className="vmap__key">
          <span><i className="vpin vpin--exact" />{text.keyExact}</span>
          <span><i className="vpin vpin--area" />{text.keyArea}</span>
          <span><i className="vpin vpin--exact is-closed" />{text.keyClosed}</span>
        </p>
      </div>
    </div>
  );
}
