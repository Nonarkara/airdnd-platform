import { useEffect, useRef } from 'react';
import { fill } from '../text/site';
import { useText } from '../lib/useSite';

/** One photo filling the stage. Arrow keys turn, Escape closes, wherever the focus is. */
export default function PhotoView({ venue, index, onIndex, onClose }) {
  const { text } = useText();
  const n = venue.photos.length;
  const step = (by) => onIndex((index + by + n) % n);
  const label = fill(text.photoOf, { i: index + 1, n, name: venue.name || text.noName });

  const close = useRef(null);
  const keys = useRef(null);
  useEffect(() => {
    keys.current = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || /^(?:INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight' && n > 1) step(1);
      if (event.key === 'ArrowLeft' && n > 1) step(-1);
    };
  });
  useEffect(() => {
    // The thumbnail that opened the photo gets the focus back when it closes.
    const from = document.activeElement;
    close.current.focus();
    const onKey = (event) => keys.current(event);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);

  return (
    <div className="photo" role="group" aria-label={label}>
      <img src={venue.photos[index]} alt={label} />
      <p className="photo__bar">
        {n > 1 && <button type="button" onClick={() => step(-1)}>{text.previous}</button>}
        <span>{index + 1} / {n}</span>
        {n > 1 && <button type="button" onClick={() => step(1)}>{text.next}</button>}
        <button type="button" ref={close} onClick={onClose}>{text.close}</button>
      </p>
    </div>
  );
}
