import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Desk from '../components/Desk';
import PhotoView from '../components/PhotoView';
import PlaceMap from '../components/PlaceMap';
import { fill, hoursText } from '../text/site';
import { useSite, useText } from '../lib/useSite';
import { areaOptions, inArea, matchesSearch, sortVenues } from '../lib/venueMap';
import { phonesOf } from '../lib/shops';
import { distanceKm } from '../lib/mapAvailability';

const nice = (phone) => phone.replace(/^(0\d)(\d{3})(\d{4})$/, '$1 $2 $3').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');

function Row({ venue, active }) {
  const { text, num } = useText();
  const where = venue.distance != null ? `${venue.distance < 10 ? venue.distance.toFixed(1) : num(Math.round(venue.distance))} km` : null;
  return (
    <li>
      <Link className={`row${active ? ' is-on' : ''}`} to={`/place/${venue.id}`}>
        <span className={`dot dot--${venue.hours.state}`} aria-hidden="true" />
        <b>{venue.name || text.noName}</b>
        <span className="row__meta">{[venue.place ? venue.area : `${venue.province}, ${text.noAddress}`, hoursText(venue.hours, text), where].filter(Boolean).join(' · ')}</span>
      </Link>
    </li>
  );
}

function Shop({ venue, market, onPhoto, photo }) {
  const { text, language, day, ago } = useText();
  const { listing } = venue;
  const phones = phonesOf(listing.phone);
  const activity = market?.shops?.[listing.id];
  const address = language === 'th' ? listing.address || listing.addressEn : listing.addressEn || listing.address;
  const exact = venue.place?.exact;
  const directions = exact
    ? `https://www.google.com/maps/dir/?api=1&destination=${venue.place.coords.join(',')}`
    : listing.mapsUrl || null;
  const latest = listing.postedAt || listing.updatedAt;
  const facts = [
    [text.hours, `${hoursText(venue.hours, text)}${listing.hours && venue.hours.state !== 'unknown' && !venue.hours.allDay ? ` (${listing.hours.replace(/\s*น\.?$/, '')})` : ''}`],
    [text.address, address || venue.area || null],
    [text.phone, phones.map(nice).join(', ') || null],
    [text.price, listing.priceValue ? `฿${listing.priceValue}` : text.askPrice],
    [text.adverts, activity ? fill(text.week, { posts: activity.posts, when: ago(activity.last) }) : latest && fill(text.latest, { when: ago(latest) })],
    [text.since, listing.createdAt ? day(listing.createdAt) : null],
  ].filter(([, value]) => value);
  const place = exact ? text.exact : venue.place ? fill(text.area, { area: venue.area }) : text.nowhere;

  return (
    <article className="shop" key={venue.id}>
      <Link className="back" to="/">{text.back}</Link>
      <h1>{venue.name || text.noName}</h1>
      {listing.nameEn && <p className="shop__alt">{listing.nameEn}</p>}
      <p className="shop__acts">
        {phones[0] && <a className="act act--first" href={`tel:${phones[0]}`}>{text.call}</a>}
        {listing.lineUrl && <a className="act" href={listing.lineUrl} target="_blank" rel="noreferrer nofollow">{text.line}</a>}
        {directions && <a className="act" href={directions} target="_blank" rel="noreferrer">{text.directions}</a>}
        {listing.telegramUrl && <a className="act" href={listing.telegramUrl} target="_blank" rel="noreferrer nofollow">{text.telegram}</a>}
      </p>
      <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p className="note">{place}</p>
      {venue.photos.length > 0 ? (
        <ul className="thumbs">
          {venue.photos.map((url, i) => (
            <li key={url}>
              <button type="button" className={photo === i ? 'is-on' : undefined} onClick={() => onPhoto(photo === i ? null : i)} aria-label={fill(text.photoOf, { i: i + 1, n: venue.photos.length, name: venue.name || text.noName })}>
                <img src={url} alt="" loading="lazy" onError={(event) => { event.currentTarget.closest('li').hidden = true; }} />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="note">{listing.isSafeImage === false ? text.photosHidden : text.noPhotos}</p>}
    </article>
  );
}

export default function Places({ theme }) {
  const { venues, market, error, loaded, newest } = useSite();
  const { text, num, ago } = useText();
  const { id } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [area, setArea] = useState('');
  const [here, setHere] = useState(null);
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState({ shop: null, index: null });
  const search = useRef(null);

  const areas = useMemo(() => areaOptions(venues), [venues]);
  const shown = useMemo(() => sortVenues(venues
    .map((venue) => (here ? { ...venue, distance: venue.place ? distanceKm(here, venue.place.coords) : null } : venue))
    .filter((venue) => (!openOnly || venue.hours.state === 'open') && inArea(venue, area) && matchesSearch(venue, query))),
  [venues, here, openOnly, area, query]);
  const selected = id ? venues.find((venue) => venue.id === id || venue.listing.aliasIds?.some((alias) => String(alias) === id)) : null;
  const filtered = openOnly || area || query;
  const photoIndex = photo.shop === selected?.id ? photo.index : null;

  const locate = () => {
    if (here) { setHere(null); return; }
    setMessage('');
    if (!navigator.geolocation) { setMessage(text.nearDenied); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setHere([coords.latitude, coords.longitude]),
      () => setMessage(text.nearDenied), { timeout: 10_000 },
    );
  };
  const reset = () => { setQuery(''); setOpenOnly(false); setArea(''); search.current?.focus(); };

  const list = (
    <>
      <form className="find" role="search" onSubmit={(event) => event.preventDefault()}>
        <input ref={search} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} aria-label={text.search} />
        <div className="find__more">
          <button type="button" aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>{text.openNow}</button>
          <button type="button" aria-pressed={Boolean(here)} onClick={locate}>{text.nearMe}</button>
          <select value={area} onChange={(event) => setArea(event.target.value)} aria-label={text.allAreas}>
            <option value="">{text.allAreas}</option>
            {areas.map(({ province, count, districts }) => [
              <option key={province} value={province}>{`${province} (${count})`}</option>,
              ...districts.map(({ district, count: n }) => <option key={`${province}|${district}`} value={`${province}|${district}`}>{`\u2003${district} (${n})`}</option>),
            ])}
          </select>
        </div>
      </form>
      <p className="count" aria-live="polite">
        <b>{message || (shown.length === 1 ? text.oneShop : fill(text.shops, { n: num(shown.length) }))}</b>
        {newest && !filtered && <span>{fill(text.updated, { when: ago(newest) })}</span>}
      </p>
      {id && loaded && !selected && <p className="note note--pad">{text.notFound}</p>}
      <ul className="list">{shown.map((venue) => <Row key={venue.id} venue={venue} />)}</ul>
      {loaded && !error && shown.length === 0 && <p className="note note--pad">{text.none} <button type="button" className="link" onClick={reset}>{text.reset}</button></p>}
      {error && <p className="note note--pad" role="alert">{text.failed} <button type="button" className="link" onClick={() => window.location.reload()}>{text.reload}</button></p>}
      {!loaded && !error && <p className="note note--pad">{text.loading}</p>}
    </>
  );

  return (
    <Desk label={selected ? selected.name || text.noName : fill(text.shops, { n: shown.length })}
      rail={selected
        ? <Shop key={selected.id} venue={selected} market={market} photo={photoIndex} onPhoto={(index) => setPhoto({ shop: selected.id, index })} />
        : list}>
      <PlaceMap venues={shown} selected={selected} here={here} theme={theme} onSelect={(shop) => navigate(shop ? `/place/${shop}` : '/')} />
      {selected && photoIndex != null && <PhotoView venue={selected} index={photoIndex} onIndex={(index) => setPhoto({ shop: selected.id, index })} onClose={() => setPhoto({ shop: null, index: null })} />}
    </Desk>
  );
}
