import { fill } from '../text/site';
import { useText } from '../lib/useSite';

/** One photo filling the stage. Arrow keys turn, Escape closes. */
export default function PhotoView({ venue, index, onIndex, onClose }) {
  const { text } = useText();
  const n = venue.photos.length;
  const step = (by) => onIndex((index + by + n) % n);
  const label = fill(text.photoOf, { i: index + 1, n, name: venue.name || text.noName });
  return (
    <div className="photo" role="dialog" aria-label={label} onKeyDown={(event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    }}>
      <img src={venue.photos[index]} alt={label} />
      <p className="photo__bar">
        {n > 1 && <button type="button" onClick={() => step(-1)}>{text.previous}</button>}
        <span>{index + 1} / {n}</span>
        {n > 1 && <button type="button" onClick={() => step(1)}>{text.next}</button>}
        <button type="button" autoFocus onClick={onClose}>{text.close}</button>
      </p>
    </div>
  );
}
