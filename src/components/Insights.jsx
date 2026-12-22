import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import photoAudit from '../lib/photoReuseAudit.json';
import { insightsText } from './insightsText';
import PageBanner from './PageBanner';
import './Insights.css';

const LOCALES = { en: 'en-GB', th: 'th-TH', zh: 'zh-CN', ko: 'en-GB' };
const HOUR_ORDER = Array.from({ length: 24 }, (_, i) => (i + 6) % 24); // the day starts at six, so the night reads in one piece
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;

function Finding({ title, basis, children, chart }) {
  return (
    <section className="finding">
      <div className="finding__text">
        <h2>{title}</h2>
        {children}
        <p className="finding__basis">{basis}</p>
      </div>
      <div className="finding__chart">{chart}</div>
    </section>
  );
}

/** One row per item: label, bar, number. The number is the value; the bar only compares. */
function Bars({ rows, max = Math.max(...rows.map((row) => row.value), 1), format }) {
  return (
    <dl className="bars">
      {rows.map((row) => (
        <div key={row.label} className={row.mark ? 'is-marked' : undefined}>
          <dt>{row.label}</dt>
          <dd><i style={{ width: `${(100 * row.value) / max}%` }} /><span>{format(row.value)}</span></dd>
        </div>
      ))}
    </dl>
  );
}

function Columns({ label, columns, tick, mark }) {
  const max = Math.max(...columns.map((column) => column.value), 1);
  const labelled = mark || columns.reduce((best, column) => (column.value > best.value ? column : best), columns[0]);
  return (
    <div className="columns" role="img" aria-label={`${label}: ${columns.map((c) => `${c.label} ${c.value}`).join(', ')}`}>
      {columns.map((column, i) => (
        <div key={column.label} className={mark?.key === column.key ? 'is-marked' : undefined} title={`${column.label}: ${column.value}`}>
          <i style={{ height: `${(100 * column.value) / max}%` }} />
          {column.key === labelled.key && (
            <span className="columns__value" style={{ bottom: `${(100 * column.value) / max}%` }}>{mark ? `${mark.label} ${column.value}` : column.value}</span>
          )}
          <span className="columns__tick">{tick(column, i)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Insights() {
  const { language } = useLanguage();
  const text = insightsText[language] || insightsText.en;
  const [data, setData] = useState(null);
  const [names, setNames] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${url} ${r.status}`))));
    get('/data/market.json').then((json) => { if (!cancelled) setData(json); }).catch(() => { if (!cancelled) setFailed(true); });
    get('/insights.json').then((json) => { if (!cancelled) setNames(json); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!data) return <p className="ins-loading" role="status">{failed ? text.failed : text.loading}</p>;

  const { posting, directory, prices, archive, history } = data;
  const locale = LOCALES[language] || 'en-GB';
  const num = (value) => Number(value).toLocaleString(locale);
  const day = (iso, options = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(iso).toLocaleDateString(locale, { timeZone: 'Asia/Bangkok', ...options });
  const span = { posts: num(posting.posts), from: day(posting.from), to: day(posting.to) };
  const venues = num(directory.venues);
  const say = (key, part, values = {}) => fill(text[key][part], values);
  const basis = (key, values) => fill(text.basis, { basis: say(key, 'basis', values) });

  const hourNow = (now.getUTCHours() + 7) % 24;
  const { openByHour, stated } = directory.hours;
  const topChannels = posting.channels.slice(0, 2);
  const provinceName = (p) => (language === 'th' && p.nameTh) || p.name;
  const topProvince = directory.provinces[0];
  const appearances = photoAudit.verifiedPostAppearances / photoAudit.imagesWithVerifiedHistory;
  const hourTick = (column) => (column.key % 6 === 0 ? clock(column.key) : '');
  const hourly = (values) => HOUR_ORDER.map((h) => ({ key: h, label: clock(h), value: values[h] }));

  return (
    <div className="ins-page">
      <PageBanner image="/heroes/insights.jpg" tone="light" compact ariaLabelledBy="insights-title">
        <h1 id="insights-title">{text.title}</h1>
        <p className="ins-lead">{fill(text.lead, { ...span, venues })}{data.source === 'snapshot' && ` ${text.leadSnapshot}`}</p>
      </PageBanner>

      <div className="findings">
        {stated > 0 && (
          <Finding
            title={say('open', 'title', { late: openByHour[23], stated })}
            basis={basis('open', { stated, venues })}
            chart={<Columns label={text.open.chart} columns={hourly(openByHour)} tick={hourTick} mark={{ key: hourNow, label: text.now }} />}
          >
            <p>
              {say('open', 'body', {
                evening: openByHour[21],
                midnight: directory.hours.pastMidnight,
                clock: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }),
                current: openByHour[hourNow],
              })}
            </p>
          </Finding>
        )}

        <Finding
          title={say('price', 'title', { stating: num(prices.statingAPrice), businesses: num(prices.businesses) })}
          basis={basis('price', {})}
          chart={<Bars format={num} rows={[{ label: text.price.yes, value: prices.statingAPrice, mark: true }, { label: text.price.no, value: prices.businesses - prices.statingAPrice }]} />}
        >
          <p>{prices.hourly ? say('price', 'withMedian', { n: prices.hourly.businesses, median: num(prices.hourly.median), low: num(prices.hourly.low), high: num(prices.hourly.high) }) : text.price.body}</p>
          <p>{text.price.correction}</p>
        </Finding>

        <Finding
          title={say('photos', 'title', { times: appearances.toLocaleString(locale, { maximumFractionDigits: 0 }) })}
          basis={basis('photos', { date: day(photoAudit.auditDate) })}
          chart={(
            <Bars
              format={num}
              rows={[
                { label: text.photos.checked, value: photoAudit.imagesWithVerifiedHistory },
                { label: text.photos.reposted, value: photoAudit.imagesReposted },
                { label: text.photos.across, value: photoAudit.imagesAcrossChannels },
              ]}
            />
          )}
        >
          <p>{say('photos', 'body', { checked: num(photoAudit.imagesWithVerifiedHistory), reposted: num(photoAudit.imagesReposted), across: num(photoAudit.imagesAcrossChannels) })}</p>
        </Finding>

        <Finding
          title={say('repeat', 'title', { share: Math.round(posting.repetition.repeatShare) })}
          basis={basis('repeat', span)}
          chart={<Bars format={num} rows={[{ label: text.repeat.sent, value: posting.repetition.postsCompared }, { label: text.repeat.distinct, value: posting.repetition.distinctTexts, mark: true }]} />}
        >
          <p>{say('repeat', 'body', { posts: num(posting.repetition.postsCompared), distinct: num(posting.repetition.distinctTexts), cross: Math.round(posting.repetition.crossPostedShare) })}</p>
        </Finding>

        {names?.corpus?.aliasDist && (
          <Finding
            title={say('names', 'title', { max: names.corpus.maxAliases })}
            basis={basis('names', { date: day(names.generatedAt) })}
            chart={<Bars format={num} rows={Object.entries(names.corpus.aliasDist).map(([k, value]) => ({ label: k === '1' ? text.names.one : `${k.replace('-', '–')} ${text.names.unit}`, value, mark: k === '20+' }))} />}
          >
            <p>{say('names', 'body', { posts: num(names.corpus.personaPosts), businesses: num(names.corpus.uniqueBusinesses), single: num(names.corpus.aliasDist['1']) })}</p>
          </Finding>
        )}

        <Finding
          title={say('where', 'title', { top: num(topProvince.venues), venues, province: provinceName(topProvince) })}
          basis={basis('where', { venues })}
          chart={<Bars format={num} rows={directory.provinces.slice(0, 8).map((p, i) => ({ label: provinceName(p), value: p.venues, mark: i === 0 }))} />}
        >
          <p>{say('where', 'body', { named: num(directory.districtNamed), venues })} <Link to="/map">{text.where.link}</Link></p>
        </Finding>

        <Finding
          title={say('reach', 'title', { phone: num(directory.contact.phone), venues, line: num(directory.contact.line) })}
          basis={basis('reach', { venues, asOf: day(directory.asOf) })}
          chart={<Bars format={num} max={directory.venues} rows={['phone', 'line', 'maps', 'telegram'].map((key) => ({ label: text.reach[key], value: directory.contact[key] }))} />}
        >
          <p>{say('reach', 'body', { maps: num(directory.contact.maps), active: num(directory.activeLast7Days), venues })}</p>
        </Finding>

        <Finding
          title={say('hours', 'title', { start: clock(posting.busiest.startHour), end: clock(posting.busiest.endHour) })}
          basis={basis('hours', span)}
          chart={<Columns label={text.hours.chart} columns={hourly(posting.byHour)} tick={hourTick} />}
        >
          <p>{say('hours', 'body', { share: Math.round(posting.busiest.share) })}</p>
        </Finding>

        {posting.channels.length > 2 && (
          <Finding
            title={say('channels', 'title', { share: Math.round(topChannels.reduce((sum, c) => sum + c.share, 0)) })}
            basis={basis('channels', { ...span, count: posting.channels.length })}
            chart={<Bars format={num} rows={posting.channels.slice(0, 8).map((c, i) => ({ label: c.name, value: c.posts, mark: i < 2 }))} />}
          >
            <p>{say('channels', 'body', { first: Math.round(topChannels[0].share) })}</p>
          </Finding>
        )}

        {/* Ten of seventeen is not a concentration; ten of thirty starts to be. */}
        {posting.businesses.identified >= 30 && (
          <Finding
            title={say('loud', 'title', { share: Math.round(posting.businesses.topTenShare) })}
            basis={basis('loud', { posts: num(posting.businesses.postsWithPhone), count: num(posting.businesses.identified) })}
            chart={null}
          >
            <p>{say('loud', 'body', { median: num(posting.businesses.medianPosts), max: num(posting.businesses.maxPosts) })}</p>
          </Finding>
        )}

        {archive && history?.length > 1 && (
          <Finding
            title={say('history', 'title', { messages: num(archive.messages), photos: num(archive.photos) })}
            basis={basis('history', {})}
            chart={<Columns label={text.history.chart} columns={history.slice(-24).map((m) => ({ key: m.month, label: m.month, value: m.messages }))} tick={(c, i) => (i % 6 === 0 ? c.label : '')} />}
          >
            <p>{say('history', 'body', { since: day(`${archive.since}-15`, { month: 'long', year: 'numeric' }) })}</p>
          </Finding>
        )}

        <section className="ins-about">
          <h2>{text.about.title}</h2>
          <p>{text.about.body}</p>
          <p className="ins-about__links">
            <a href="/data/market.json" download>{text.about.data}</a>
            <a href="/dataset_aggregate.json" download>{text.about.dataset}</a>
            <Link to="/methodology">{text.about.method}</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
