import { useEffect, useState } from 'react';
import { useText } from '../lib/useSite';

/** The phone's own share sheet where there is one, the link on the clipboard where not. */
function useShare(url, title, ask) {
  const [copied, setCopied] = useState(null); // the address last copied
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setCopied(url); }
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt(ask, url);
    }
  };
  useEffect(() => {
    if (!copied) return undefined;
    const back = setTimeout(() => setCopied(null), 3000); // then the button says what it does again
    return () => clearTimeout(back);
  }, [copied]);
  return [share, copied === url];
}

/** A quiet link, where a row of buttons has no room for one more. */
export function ShareButton({ url, title }) {
  const { text } = useText();
  const [share, copied] = useShare(url, title, text.essays.share);
  return <button type="button" className="link shop__share" onClick={share}><span aria-live="polite">{copied ? text.essays.copied : text.essays.share}</span></button>;
}

export default function Share({ url, title }) {
  const { text } = useText();
  const [share, copied] = useShare(url, title, text.essays.share);
  const to = encodeURIComponent(url);
  return (
    <p className="essay__share">
      <button type="button" className="act act--first" onClick={share}>{text.essays.share}</button>
      <a className="act" href={`https://social-plugins.line.me/lineit/share?url=${to}`} target="_blank" rel="noreferrer">LINE</a>
      <a className="act" href={`https://www.facebook.com/sharer/sharer.php?u=${to}`} target="_blank" rel="noreferrer">Facebook</a>
      <a className="act" href={`https://twitter.com/intent/tweet?url=${to}&text=${encodeURIComponent(title)}`} target="_blank" rel="noreferrer">X</a>
      <span role="status">{copied ? text.essays.copied : ''}</span>
    </p>
  );
}
