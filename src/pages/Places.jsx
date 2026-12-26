import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import Desk from '../components/Desk';
import PhotoView from '../components/PhotoView';
import PlaceMap from '../components/PlaceMap';
import { fill, hoursText } from '../text/site';
import { useSite, useText } from '../lib/useSite';
import { areaOptions, inArea, matchesSearch, NEAR_KM, sortVenues } from '../lib/venueMap';
import { usePhoto } from '../lib/usePhoto';
import { phonesOf } from '../lib/shops';
import { distanceKm } from '../lib/mapAvailability';
import { ShareButton } from '../components/Share';
import { SITE } from '../essays';

/** Where the advert says the shop is, when that is more than the name of the city. */
const hintOf = (listing) => (/^(?:[\w\s.]+, )?(?:Thailand|Bangkok|Nonthaburi)$/i.test(listing.location || '') && !/\d/.test(listing.location) ? null : listing.location || null);
const nice = (phone) => phone.replace(/^(0\d)(\d{3})(\d{4})$/, '$1 $2 $3').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');

function Row({ venue }) {
  const { text, num, ago } = useText();
  const where = venue.distance != null ? `${venue.distance < 10 ? venue.distance.toFixed(1) : num(Math.round(venue.distance))} km` : null;
  return (
    <li>
      <Link className="row" to={`/place/${venue.id}`} data-shop={venue.id}>
        <span className={`dot dot--${venue.hours.state}`} aria-hidden="true" />
        <b>{venue.name || text.noName}</b>
        <span className="row__meta">{[where, !venue.quiet && hoursText(venue.hours, text), venue.quiet && fill(text.lastAdvert, { when: ago(venue.postedAt) }), venue.place ? venue.area : `${venue.province}, ${text.noAddress}`].filter(Boolean).join(' · ')}</span>
      </Link>
    </li>
  );
}

function Shop({ venue, market, onPhoto, photo, heading, problem }) {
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
    [text.hours, venue.quiet ? listing.hours || text.noHours
      : `${hoursText(venue.hours, text)}${listing.hours && venue.hours.state !== 'unknown' && !venue.hours.allDay ? ` (${listing.hours.replace(/\s*น\.?$/, '')})` : ''}`],
    [text.address, address || (!venue.place && hintOf(listing)) || venue.area || null],
    [text.phone, phones.map(nice).join(', ') || null],
    [text.price, listing.priceValue ? `฿${listing.priceValue}` : text.askPrice],
    [text.adverts, activity ? fill(text.week, { posts: activity.posts, when: ago(activity.last) }) : latest && fill(text.latest, { when: ago(latest) })],
    [text.since, listing.createdAt ? day(listing.createdAt) : null],
  ].filter(([, value]) => value);
  const place = exact ? text.exact : venue.place ? fill(text.area, { area: venue.area }) : text.nowhere;

  return (
    <article className="shop" key={venue.id}>
      <div className="shop__top">
        <Link className="back" to="/">{text.back}</Link>
        <ShareButton url={`${SITE}/place/${venue.id}`} title={venue.name || text.noName} />
      </div>
      <h1 ref={heading} tabIndex={-1}>{venue.name || text.noName}</h1>
      {listing.nameEn && <p className="shop__alt">{listing.nameEn}</p>}
      {venue.quiet && <p className="note">{text.quietNote}</p>}
      {problem && <p className="note" role="status">{text[problem]}</p>}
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

export default function Places({ theme, find, setFind }) {
  const { venues, market, error, loaded, newest } = useSite();
  const { text, num, ago } = useText();
  const id = useMatch('/place/:id')?.params.id;
  const { state } = useLocation();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null); // why the last Near me gave nothing
  const [finding, setFinding] = useState(false);
  const { query, openOnly, area, here, asked, listOnly } = find;
  const change = (part) => { setProblem(null); setFind((now) => ({ ...now, ...part })); };

  const areas = useMemo(() => areaOptions(venues), [venues]);
  const shown = useMemo(() => sortVenues(venues
    .map((venue) => (here ? { ...venue, distance: venue.place ? distanceKm(here, venue.place.coords) : null } : venue))
    .filter((venue) => (!openOnly || venue.hours.state === 'open') && inArea(venue, area) && matchesSearch(venue, query))),
  [venues, here, openOnly, area, query]);
  const selected = id ? venues.find((venue) => venue.id === id || venue.listing.aliasIds?.some((alias) => String(alias) === id)) : null;
  const filtered = openOnly || area || query;
  const pinned = shown.filter((venue) => venue.place).length;
  // How far the nearest shop of all is, whatever the search says.
  const nearestKm = here ? Math.min(...venues.filter((venue) => venue.place).map((venue) => distanceKm(here, venue.place.coords))) : Infinity;
  const quiet = shown.filter((venue) => venue.quiet).length;
  const [photo, openPhoto] = usePhoto(selected?.photos.length || 0);

  // Opening a shop moves the reader to its name; coming back, to the row they left.
  const search = useRef(null);
  const list = useRef(null);
  const heading = useRef(null);
  const scrolled = useRef(0);
  const was = useRef(undefined);
  const shopId = selected?.id || null;
  useLayoutEffect(() => {
    if (!loaded) return;
    const last = was.current;
    was.current = shopId;
    if (last === undefined || last === shopId) return;
    if (shopId) {
      heading.current?.closest('.rail').scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
      return;
    }
    if (list.current) list.current.scrollTop = scrolled.current;
    const row = list.current?.querySelector(`[data-shop="${last}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }, [shopId, loaded]);

  // Asking again, after the map has been moved, brings it back to the reader.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const locate = () => {
    if (finding) return;
    setProblem(null);
    if (!navigator.geolocation) { setProblem('nearDenied'); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!alive.current) return;
        setFinding(false);
        if (id) navigate('/'); // only once there is somewhere to show
        change({ here: [coords.latitude, coords.longitude], asked: Date.now() });
      },
      (error) => { if (alive.current) { setFinding(false); setProblem(error.code === 1 ? 'nearDenied' : 'nearFailed'); } },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 },
    );
  };
  const forget = (event) => {
    const desk = event.currentTarget.closest('.desk');
    change({ here: null });
    (desk?.querySelector('.locate') || search.current)?.focus();
  };
  const reset = () => { change({ query: '', openOnly: false, area: '' }); search.current?.focus(); };

  const notes = [
    problem && text[problem],
    Number.isFinite(nearestKm) && nearestKm > NEAR_KM && fill(text.nothingNear, { km: num(NEAR_KM), nearest: num(Math.round(nearestKm)) }),
    id && loaded && !selected && text.notFound,
    !id && state?.lost && text.lost,
  ].filter(Boolean);

  const index = (
    <>
      <h1 className="sr">{text.map}</h1>
      <form className="find" role="search" onSubmit={(event) => event.preventDefault()}>
        <input ref={search} type="search" value={query} onChange={(event) => change({ query: event.target.value })} placeholder={text.search} aria-label={text.search} />
        <div className="find__more">
          <button type="button" aria-pressed={openOnly} onClick={() => change({ openOnly: !openOnly })}>{text.openNow}</button>
          {/* The map's button comes after the whole list in the tab order, so the keyboard gets one here too. */}
          <button type="button" className={listOnly ? undefined : 'on-focus'} aria-disabled={finding} onClick={locate}>{finding ? text.finding : text.nearMe}</button>
          <select value={area} onChange={(event) => change({ area: event.target.value })} aria-label={text.allAreas}>
            <option value="">{text.allAreas}</option>
            {areas.map(({ province, count, districts }) => [
              <option key={province} value={province}>{`${province} (${count})`}</option>,
              ...districts.map(({ district, count: n }) => <option key={`${province}|${district}`} value={`${province}|${district}`}>{`\u2003${district} (${n})`}</option>),
            ])}
          </select>
        </div>
      </form>
      {notes.map((note) => <p key={note} className="note note--pad" role="status">{note}</p>)}
      {error ? <p className="note note--pad" role="alert">{text.failed} <button type="button" className="link" onClick={() => window.location.reload()}>{text.reload}</button></p>
        : !loaded ? <p className="note note--pad">{text.loading}</p> : (
          <div className={here ? 'count count--near' : 'count'}>
            <p aria-live="polite">
              <b>{shown.length === 1 ? text.oneShop : fill(text.shops, { n: num(shown.length) })}</b>{' '}
              {pinned < shown.length && <span>{fill(text.onMap, { n: num(pinned) })}</span>}
            </p>
            {here ? <span className="count__near"><span>{text.nearOn}</span> <button type="button" className="link" onClick={forget}>{text.nearStop}</button></span>
              : newest && !filtered && <span className="count__new">{fill(text.updated, { when: ago(newest) })}</span>}
            <button type="button" className="count__fold link" onClick={() => change({ listOnly: !listOnly })}>{listOnly ? text.showMap : text.listOnly}</button>
          </div>
        )}
      {shown.length > 0
        ? <ul className="list" ref={list} onScroll={(event) => { scrolled.current = event.currentTarget.scrollTop; }}>{shown.map((venue, i) => (
          <Fragment key={venue.id}>
            {venue.quiet && !shown[i - 1]?.quiet && <li className="list__head">{fill(text.quietHead, { n: num(quiet) })}</li>}
            <Row venue={venue} />
          </Fragment>
        ))}</ul>
        : loaded && !error && <p className="note note--pad">{text.none} <button type="button" className="link" onClick={reset}>{text.reset}</button></p>}
    </>
  );

  return (
    <Desk label={selected ? selected.name || text.noName : fill(text.shops, { n: shown.length })} listOnly={listOnly && !selected}
      rail={selected ? <Shop key={selected.id} venue={selected} market={market} photo={photo} onPhoto={openPhoto} heading={heading} problem={problem} /> : index}>
      <PlaceMap venues={shown} selected={selected} here={here} asked={asked} finding={finding} onLocate={locate} theme={theme} onSelect={(shop) => navigate(shop ? `/place/${shop}` : '/')} />
      {selected && photo != null && <PhotoView key={selected.id} venue={selected} index={photo} onIndex={openPhoto} onClose={() => openPhoto(null)} />}
    </Desk>
  );
}
