import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router-dom';
import Desk from '../components/Desk';
import Share from '../components/Share';
import { ESSAYS, essayPath, SITE } from '../essays';
import '../styles/doc.css';
import { Bars, Columns, Figure, Table, Units } from '../components/Charts';
import { fill } from '../text/site';
import { insightsText } from '../text/findings';
import photoAudit from '../lib/photoReuseAudit.json';
import { useSite, useText } from '../lib/useSite';

const HOURS = Array.from({ length: 24 }, (_, i) => (i + 6) % 24); // the day starts at six, so the night reads in one piece
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
const hourly = (values) => HOURS.map((hour) => ({ key: hour, label: clock(hour), value: values[hour] }));
/** Says what a long list leaves off the chart. */
const cut = (rows, limit, template) => (rows.length > limit ? fill(template, { n: rows.length - limit, shops: rows.slice(limit).reduce((sum, row) => sum + row.venues, 0) }) : null);
const hourTick = (column, i) => (i % 3 === 0 ? column.label : '');

/** Every finding the published figures can support today, in reading order. */
function buildFindings({ market, text, num, day, language, locale, nowMs }) {
  const { directory, posting, prices, archive, history, placement } = market;
  const venues = num(directory.venues);
  const span = { posts: num(posting.posts), from: day(posting.from), to: day(posting.to) };
  const say = (key, part, values) => fill(text[key][part], values);
  const basis = (key, values) => fill(text.basis, { basis: fill(text[key].basis, values) });
  const found = [];
  const add = (key, number, rail, title, basisText, body, chart) => found.push({ key, number, rail: fill(text.rail[key], rail), title, basis: basisText, body, chart });

  const { stated, openByHour } = directory.hours;
  if (stated > 0) {
    const now = new Date(nowMs);
    const hour = Number(now.toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Bangkok' }));
    add('open', num(openByHour[23]), {}, say('open', 'title', { late: openByHour[23], stated }), basis('open', { stated, venues }),
      [say('open', 'body', {
        evening: openByHour[21], midnight: directory.hours.pastMidnight, current: openByHour[hour],
        clock: now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }),
      })],
      <Columns label={text.open.chart} columns={hourly(openByHour)} tick={hourTick} mark={{ key: hour, label: text.now }} also={23} />);
  }
  const province = (row) => (language === 'th' && row.nameTh) || row.name;
  const [top] = directory.provinces;
  add('where', num(top.venues), { province: province(top) }, say('where', 'title', { top: num(top.venues), venues, province: province(top) }), basis('where', { venues }),
    [placement && say('where', 'body', { door: placement.door, area: placement.area, rest: placement.province }), cut(directory.provinces, 10, text.cutProvinces)].filter(Boolean),
    <Bars format={num} rows={directory.provinces.slice(0, 10).map((row, i) => ({ label: province(row), value: row.venues, mark: i === 0 }))} />);
  const district = (row) => (language === 'th' && row.nameTh) || row.name;
  const [first] = directory.districts;
  if (first) {
    add('districts', num(first.venues), { district: district(first) }, say('districts', 'title', { district: district(first), top: num(first.venues) }), basis('districts', { named: num(directory.districtNamed), venues }),
      [text.districts.body, cut(directory.districts, 12, text.cutDistricts)].filter(Boolean), <Bars format={num} rows={directory.districts.slice(0, 12).map((row, i) => ({ label: district(row), value: row.venues, mark: i === 0 }))} />);
  }
  add('reach', num(directory.contact.phone), {}, say('reach', 'title', { phone: num(directory.contact.phone), venues, line: num(directory.contact.line) }), basis('reach', { venues, asOf: day(directory.asOf) }),
    [say('reach', 'body', { maps: num(directory.contact.maps), active: num(directory.activeLast7Days), venues })],
    <Bars format={num} max={directory.venues} rows={['phone', 'line', 'maps', 'telegram'].map((key) => ({ label: text.reach[key], value: directory.contact[key], mark: key === 'phone' }))} />);
  add('price', num(prices.statingAPrice), {}, say('price', 'title', { stating: num(prices.statingAPrice), businesses: num(prices.businesses) }), basis('price', {}),
    [prices.hourly ? say('price', 'withMedian', { n: prices.hourly.businesses, median: num(prices.hourly.median), low: num(prices.hourly.low), high: num(prices.hourly.high) }) : text.price.body, text.price.correction],
    <Units total={prices.businesses} marked={prices.statingAPrice} note={text.square.business} labels={[`${text.price.yes}, ${num(prices.statingAPrice)}`, `${text.price.no}, ${num(prices.businesses - prices.statingAPrice)}`]} />);

  add('hours', `${clock(posting.busiest.startHour).slice(0, 2)}–${clock(posting.busiest.endHour).slice(0, 2)}`, {}, say('hours', 'title', { start: clock(posting.busiest.startHour), end: clock(posting.busiest.endHour) }), basis('hours', span),
    [say('hours', 'body', { share: Math.round(posting.busiest.share) })], <Columns label={text.hours.chart} columns={hourly(posting.byHour)} tick={hourTick} span={[0, 1, 2].map((i) => (posting.busiest.startHour + i) % 24)} />);

  const library = archive?.library;
  const traced = { checked: num(photoAudit.imagesWithVerifiedHistory), reposted: num(photoAudit.imagesReposted), across: num(photoAudit.imagesAcrossChannels) };
  if (library?.telegram_photos) {
    const values = { posted: num(library.posted), different: num(library.telegram_photos), date: day(archive.asOf) };
    add('photos', values.different, values, say('library', 'title', values), basis('library', values), [text.library.body, say('photos', 'body', traced)],
      <Units total={Math.round(library.posted / 1000)} marked={Math.round(library.telegram_photos / 1000)} note={text.square.photos} labels={[`${text.library.different}, ${values.different}`, `${text.library.repeats}, ${num(library.posted - library.telegram_photos)}`]} />);
  }
  const { repetition, businesses } = posting;
  if (repetition.postsCompared >= 100) {
    const share = Math.round(repetition.repeatShare);
    add('repeat', `${share}%`, {}, say('repeat', 'title', { share }), basis('repeat', span),
      [say('repeat', 'body', { posts: num(repetition.postsCompared), distinct: num(repetition.distinctTexts), cross: Math.round(repetition.crossPostedShare) })],
      <Units total={100} marked={share} note={text.square.percent} labels={text.repeatKey.map((label) => fill(label, { share, rest: 100 - share }))} />);
  }
  const { headings } = posting;
  // As with the ten busiest numbers: below thirty, the spread says nothing.
  if (headings?.numbers >= 30 && headings.max > 1) {
    add('names', num(headings.max), {}, say('names', 'title', { max: headings.max }), basis('names', span),
      [say('names', 'body', { posts: num(headings.posts), businesses: num(headings.numbers), single: num(headings.buckets['1']) })],
      <Bars format={num} rows={Object.entries(headings.buckets).map(([k, value]) => ({ label: k === '1' ? text.names.one : `${k.replace('-', '–')} ${text.names.unit}`, value, mark: k === '20+' }))} />);
  }
  if (posting.channels.length > 2) {
    const share = Math.round(posting.channels[0].share + posting.channels[1].share);
    add('channels', `${share}%`, {}, say('channels', 'title', { share }), basis('channels', { ...span, count: posting.channels.length }), [say('channels', 'body', { first: Math.round(posting.channels[0].share) })],
      <Units total={100} marked={share} note={text.square.percent} labels={[`${posting.channels[0].name}, ${posting.channels[1].name}, ${share}%`, fill(text.others, { n: posting.channels.length - 2, rest: 100 - share })]} />);
  }
  // Ten of seventeen is not a concentration; ten of thirty starts to be.
  if (businesses.identified >= 30) {
    const share = Math.round(businesses.topTenShare);
    add('loud', `${share}%`, {}, say('loud', 'title', { share }), basis('loud', { posts: num(businesses.postsWithPhone), count: num(businesses.identified) }),
      [say('loud', 'body', { median: num(businesses.medianPosts), max: num(businesses.maxPosts) })],
      <Units total={100} marked={share} note={text.square.percent} labels={text.loudKey.map((label) => fill(label, { share, rest: 100 - share }))} />);
  }
  const intake = archive?.intake;
  if (intake?.messages) {
    const values = { messages: num(intake.messages), fresh: num(intake.fresh), repeats: num(intake.repeats), wordless: num(intake.wordless) };
    add('intake', values.fresh, values, say('intake', 'title', values), basis('intake', { from: day(intake.from), to: day(intake.to) }),
      [say('intake', 'body', values)],
      <Table heads={text.intake.heads} rows={intake.kinds.map((row) => [text.intake.kinds[row.kind] || row.kind, row.messages, row.fresh, row.repeats, row.wordless])} />);
  }
  if (archive && history?.length > 1) {
    add('history', num(archive.messages), {}, say('history', 'title', { messages: num(archive.messages), photos: num(archive.photos) }), basis('history', {}),
      [say('history', 'body', { since: day(`${archive.since}-15`).replace(/^15\s*/, '') })],
      <Columns label={text.history.chart} columns={fillMonths(history).slice(-24).map((m) => ({ ...m, label: new Date(`${m.key}-15`).toLocaleDateString(locale, { month: 'short', year: 'numeric' }), short: new Date(`${m.key}-15`).toLocaleDateString(locale, { month: 'short' }) }))} tick={(column, i) => (i % 3 === 0 ? column.short : '')} />);
  }
  return found;
}

/** Months with nothing stored are drawn as nothing, not skipped. */
function fillMonths(history) {
  const byMonth = new Map(history.map((row) => [row.month, row.messages]));
  const out = [];
  let [year, month] = history[0].month.split('-').map(Number);
  const last = history[history.length - 1].month;
  for (let key = history[0].month; key <= last;) {
    out.push({ key, label: key, value: byMonth.get(key) || 0 });
    month += 1;
    if (month > 12) { month = 1; year += 1; }
    key = `${year}-${String(month).padStart(2, '0')}`;
  }
  return out;
}

const ESSAY_BODIES = {
  'everything-but-the-price': lazy(() => import('../essays/everything-but-the-price')),
  'nine-in-ten': lazy(() => import('../essays/nine-in-ten')),
};

function Essay({ essay, day, back }) {
  const Body = ESSAY_BODIES[essay.slug];
  const share = <Share url={SITE + essayPath(essay)} title={essay.title} />;
  return (
    <div className="doc" tabIndex={0} key={essay.slug}>
      <Link className="back back--stage" to="/insights">{back}</Link>
      <article className="essay" lang="en">
        <header>
          <h1>{essay.title}</h1>
          <p className="essay__deck">{essay.deck}</p>
          <p className="essay__by">Sabai Sabai · {day(essay.date)} · {essay.minutes} min read</p>
          {share}
        </header>
        <Suspense fallback={<p>…</p>}><Body /></Suspense>
        {share}
      </article>
    </div>
  );
}

export default function Findings() {
  const { market, loaded, now } = useSite();
  const { language, locale, num, day, text: site } = useText();
  const text = insightsText[language] || insightsText.en;
  const { id } = useParams();
  const essay = ESSAYS.find((item) => item.slug === id) || (id ? null : ESSAYS[0]);
  if (!essay && !market?.directory) return <Desk label={site.nav.findings} focus="rail" rail={<p className="note note--pad">{loaded ? text.failed : text.loading}</p>} />;
  const findings = market?.directory ? buildFindings({ market, text, num, day, language, locale, nowMs: now }) : [];
  const current = essay ? null : findings.find((finding) => finding.key === id) || (id === 'about' ? null : findings[0]);

  return (
    <Desk label={site.nav.findings} focus={id ? 'stage' : 'rail'}
      rail={(
        <>
          <h2 className="asks__head">{site.essays.title}</h2>
          <ul className="asks asks--words">
            {ESSAYS.map((item) => (
              <li key={item.slug}><Link className={`ask${item === essay ? ' is-on' : ''}`} to={essayPath(item)}><b lang="en">{item.title}</b><span>{day(item.date)}</span></Link></li>
            ))}
          </ul>
          {findings.length > 0 && <h2 className="asks__head">{site.essays.figures}</h2>}
          {!findings.length && <p className="note note--pad">{loaded ? text.failed : text.loading}</p>}
          <ul className="asks">
            {findings.map((finding) => (
              <li key={finding.key}><Link className={`ask${finding === current ? ' is-on' : ''}`} to={`/insights/${finding.key}`}><b>{finding.number}</b><span>{finding.rail}</span></Link></li>
            ))}
            {findings.length > 0 && <li className="asks--words"><Link className={`ask${current || essay ? '' : ' is-on'}`} to="/insights/about"><b>{text.rail.about}</b></Link></li>}
          </ul>
        </>
      )}>
      {!essay && <Link className="back back--stage" to="/insights">{site.nav.findings}</Link>}
      {essay ? <Essay essay={essay} day={day} back={site.nav.findings} />
        : current
        ? <Figure title={current.title} basis={current.basis} chart={current.chart}>{current.body.map((line) => <p key={line}>{line}</p>)}</Figure>
        : (
          <Figure title={text.about.title} chart={<Table words heads={text.basisHeads} rows={findings.map((finding) => [finding.number, finding.rail, finding.basis])} />} basis={(
            <span className="links">
              <a href="/data/market.json" download>{text.about.data}</a>
              <a href="/dataset_aggregate.json" download>{text.about.dataset}</a>
              <Link to="/about/methodology">{text.about.method}</Link>
            </span>
          )}><p>{text.about.body}</p></Figure>
        )}
    </Desk>
  );
}
