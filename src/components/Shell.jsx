import { NavLink } from 'react-router-dom';
import { LANGUAGES } from '../text/site';
import { useText } from '../lib/useSite';

const PAGES = [['places', '/'], ['photos', '/photos'], ['findings', '/insights'], ['health', '/health'], ['about', '/about']];

export default function Shell({ theme, setTheme, path, children }) {
  const { text, language, setLanguage } = useText();
  const dark = theme === 'dark';
  return (
    <div className="shell">
      <a className="skip" href="#content">{text.skip}</a>
      <header className="bar">
        <NavLink to="/" className="wordmark" translate="no">
          <span>sabai sabai<sup>™</sup></span>
          <span className="wordmark__since"><i> : </i>established 2026</span>
        </NavLink>
        <nav className="nav">
          {PAGES.map(([key, to]) => {
            const on = key === 'places' ? path === '/' || path.startsWith('/place/') : path.startsWith(to);
            return <NavLink key={key} to={to} className={on ? 'is-on' : undefined} aria-current={on ? 'page' : undefined}>{text.nav[key]}</NavLink>;
          })}
        </nav>
        <div className="bar__end">
          <select aria-label={text.language} value={language} onChange={(event) => setLanguage(event.target.value)}>
            {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <button type="button" className="theme" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? text.light : text.dark} title={dark ? text.light : text.dark}>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" /></svg>
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}
