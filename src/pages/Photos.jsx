import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Desk from '../components/Desk';
import PhotoView from '../components/PhotoView';
import { fill } from '../text/site';
import { useSite, useText } from '../lib/useSite';
import { usePhoto } from '../lib/usePhoto';
import { uniquePhotos } from '../lib/photo_identity';

const GAP = 8;
const intoView = (row) => row?.scrollIntoView({ block: 'nearest' });

/** As many whole tiles as fit the space, so a sheet is always full and never scrolls. */
function useSheet(count) {
  const box = useRef(null);
  const [size, setSize] = useState({ columns: 4, rows: 2 });
  useEffect(() => {
    const measure = () => {
      if (!box.current) return;
      const { clientWidth: w, clientHeight: h } = box.current;
      const ideal = w < 600 ? 116 : 190;
      const columns = Math.max(2, Math.round(w / ideal));
      const tile = (w - GAP * (columns - 1)) / columns;
      setSize({ columns, rows: Math.max(1, Math.round((h + GAP) / (tile * 1.25 + GAP))) });
    };
    const watcher = new ResizeObserver(measure);
    watcher.observe(box.current);
    measure();
    return () => watcher.disconnect();
  }, []);
  // A short set gets fewer, larger tiles instead of a half-empty sheet.
  let { columns, rows } = size;
  while (rows > 1 && count <= columns * (rows - 1) && count <= (columns - 1) * rows) { rows -= 1; columns = Math.max(1, Math.ceil(columns * (rows / (rows + 1)))); }
  return { box, columns, rows };
}

export default function Photos() {
  const { venues, loaded, error } = useSite();
  const { text, num } = useText();
  const { id } = useParams();
  const navigate = useNavigate();
  const [page, setPage] = useState({ of: null, n: 0 });

  const withPhotos = useMemo(() => venues.filter((venue) => venue.photos.length).sort((a, b) => b.postedAt - a.postedAt), [venues]);
  const total = uniquePhotos(withPhotos.flatMap((venue) => venue.photos)).length; // branches share some
  const shop = withPhotos.find((venue) => venue.id === id);
  const tiles = shop
    ? shop.photos.map((url, index) => ({ key: url, url, index, name: shop.name || text.noName }))
    : withPhotos.map((venue) => ({ key: venue.id, url: venue.photos[0], name: venue.name || text.noName, to: `/photos/${venue.id}` }));

  const { box, columns, rows } = useSheet(tiles.length);
  const per = columns * rows;
  const pages = Math.max(1, Math.ceil(tiles.length / per));
  const key = shop?.id || 'all';
  const n = page.of === key ? Math.min(page.n, pages - 1) : 0;
  const turn = (by) => setPage({ of: key, n: n + by });
  const [viewing, view] = usePhoto(shop?.photos.length || 0);
  const asked = id && loaded && !shop && venues.find((venue) => venue.id === id);

  return (
    <Desk label={text.nav.photos}
      rail={(
        <>
          {loaded && <p className="count count--top"><b>{fill(text.photoCount, { n: num(total) })}</b><span>{text.photoNote}</span></p>}
          {error && <p className="note note--pad" role="alert">{text.failed} <button type="button" className="link" onClick={() => window.location.reload()}>{text.reload}</button></p>}
          {id && loaded && !shop && <p className="note note--pad" role="status">{!asked ? text.notFound : asked.listing.isSafeImage === false ? text.photosHidden : text.noPhotos}</p>}
          <ul className="list">
            <li><Link className={`row row--plain${shop ? '' : ' is-on'}`} to="/photos"><b>{text.allPhotos}</b><span className="row__meta">{fill(text.shops, { n: num(withPhotos.length) })}</span></Link></li>
            {withPhotos.map((venue) => (
              <li key={venue.id} ref={venue.id === id ? intoView : undefined}>
                <Link className={`row row--plain${venue.id === id ? ' is-on' : ''}`} to={`/photos/${venue.id}`}>
                  <b>{venue.name || text.noName}</b>
                  <span className="row__meta">{venue.photos.length === 1 ? text.onePhoto : fill(text.photoCount, { n: venue.photos.length })}{venue.area && ` · ${venue.area}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}>
      <div className="sheet">
        <div className="sheet__head">
          <h1>{shop ? <Link to={`/place/${shop.id}`} title={text.seeShop}>{shop.name || text.noName}</Link> : text.allPhotos}</h1>
          {pages > 1 && (
            <p className="pager">
              <button type="button" disabled={n === 0} onClick={() => turn(-1)} aria-label={text.previous} className="turn turn--back" />
              <span aria-label={fill(text.page, { i: n + 1, n: pages })}>{n + 1} / {pages}</span>
              <button type="button" disabled={n === pages - 1} onClick={() => turn(1)} aria-label={text.next} className="turn" />
            </p>
          )}
        </div>
        <ul ref={box} className="tiles" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
          {tiles.slice(n * per, (n + 1) * per).map((tile) => (
            <li key={tile.key}>
              <button type="button" onClick={() => (tile.to ? navigate(tile.to) : view(tile.index))}
                aria-label={tile.to ? tile.name : fill(text.photoOf, { i: tile.index + 1, n: shop.photos.length, name: tile.name })}>
                <img src={tile.url} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
                {tile.to && <span>{tile.name}</span>}
              </button>
            </li>
          ))}
          {!loaded && !error && <li className="note">{text.loading}</li>}
        </ul>
        {viewing != null && <PhotoView key={shop.id} venue={shop} index={viewing} onIndex={view} onClose={() => view(null)} />}
      </div>
    </Desk>
  );
}
