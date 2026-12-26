import { useState } from 'react';
import { useText } from '../lib/useSite';

/** The phone's own share sheet where there is one, the link on the clipboard where not. */
export default function Share({ url, title }) {
  const { text } = useText();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt(text.essays.share, url);
    }
  };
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
