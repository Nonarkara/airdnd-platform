import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageBanner from './PageBanner';
import './HeroSection.css';

function HeroSection({ t, metrics, intakeSummary, language }) {
  const heroText = t?.hero || {};
  const labels = heroText.statLabels || {};
  const [archive, setArchive] = useState(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    // The market file counts the live archive. A snapshot build has no archive
    // to count, so it falls back to the last full count.
    Promise.all([get('/data/market.json'), get('/insights.json')]).then(([market, insights]) => {
      if (cancelled) return;
      setArchive(market?.archive || (insights?.corpus
        ? { messages: insights.corpus.messagesTotal, photos: insights.corpus.photosArchived }
        : null));
    });
    return () => { cancelled = true; };
  }, []);

  const newest = metrics?.latestTimestamp ? new Date(metrics.latestTimestamp) : null;
  const locale = { th: 'th-TH', zh: 'zh-CN', ko: 'ko-KR' }[language] || 'en-GB';
  const newestLabel = newest?.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
  const quietDays = newest ? Math.floor((now - newest.getTime()) / 86_400_000) : 0;
  const stats = [
    ['venues', metrics?.total],
    ['provinces', metrics?.cityCount],
    ['channels', intakeSummary?.channelCount || metrics?.sourceChannelCount],
    ['messages', archive?.messages],
    ['photos', archive?.photos],
  ].filter(([, value]) => value > 0);

  return (
    <PageBanner
      image="/heroes/directory.jpg"
      tone="light"
      ariaLabelledBy="masthead-title"
      className="masthead"
    >
      <div className="masthead__row">
        <div className="masthead__copy">
          <h1 id="masthead-title" className="masthead__title">
            sabai<span className="masthead__dot">·</span>sabai
          </h1>
          <p className="masthead__sub">
            {heroText.subtitle
              || ''}
          </p>
          {quietDays > 3 && (
            <p className="masthead__provenance" role="status">
              {(heroText.quiet || 'No new posts since {date}. This is the last directory received.').replace('{date}', newestLabel)}
            </p>
          )}
          <div className="masthead__cta-row">
            <Link to="/places" className="masthead__cta">
              <span>{heroText.photosCta || 'Browse the full photo archive'}</span>
              <span className="masthead__cta-arrow">→</span>
            </Link>
          </div>
        </div>
        <dl className="masthead__stats" aria-label={heroText.panelLabel || 'Inventory snapshot'}>
          {stats.map(([id, value]) => (
            <div key={id}>
              <dt>{labels[id]}</dt>
              <dd className="mono">{Number(value).toLocaleString()}</dd>
            </div>
          ))}
          {newestLabel && (
            <div>
              <dt>{labels.newest || 'Newest post'}</dt>
              <dd className="mono masthead__sync">{newestLabel}</dd>
            </div>
          )}
        </dl>
      </div>
    </PageBanner>
  );
}

export default HeroSection;
