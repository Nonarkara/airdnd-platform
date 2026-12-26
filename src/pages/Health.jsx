import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Desk from '../components/Desk';
import { Bars, Figure, Table } from '../components/Charts';
import { fill } from '../text/site';
import { healthText } from '../text/health';
import { buildHealthMatrix, buildServiceMatrix, loadHealthResearchBundle } from '../lib/health';
import { useSite, useText } from '../lib/useSite';

const FETCHED = 2026;

function buildTopics({ matrix, services, sti, shops, directory, text, num, language }) {
  const era = (gregorian) => String(language === 'th' ? gregorian + 543 : gregorian);
  const topics = [];
  const thai = new Map((services?.provinces || []).map((row) => [row.code, row.nameTh]));
  const place = (row) => (language === 'th' && thai.get(row.code)) || row.name;
  const add = (key, number, values, body, chart, basis = text[key].basis) => topics.push({
    key, number, rail: fill(text[key].rail, values), title: fill(text[key].title, values), body, chart, basis: `${text.sources}: ${basis}`, publisher: basis,
  });
  if (services) {
    const { totals } = services;
    add('help', num(totals.totalOrgs), { orgs: num(totals.totalOrgs), provinces: totals.provincesWithOrgs }, [fill(text.help.body, { orgs: num(totals.totalOrgs), provinces: totals.provincesWithOrgs })],
      <Table words heads={[text.province, text.orgs, text.names]} rows={services.referralDirectory.map((row) => [place(row), row.orgs, row.civilSociety.orgs.slice(0, 3).join(' · ')])} />);
    add('tests', num(totals.tested), { tested: num(totals.tested), positive: num(totals.positive) }, [text.tests.body],
      <Table spare={2} heads={[text.province, text.tested, text.positive, text.per1000, text.shops]} rows={[...services.provinces].sort((a, b) => b.tested - a.tested).map((row) => [place(row), row.tested, row.positive, row.positivityPer1k, row.venueCount])} />);
    const gaps = services.referralGaps.map(place);
    const [thinnest] = services.coverageGap;
    if (thinnest && directory) add('gap', thinnest.venuesPer1kTested.toLocaleString(), { province: place(thinnest) }, [text.gap.body, gaps.length ? fill(text.gap.none, { list: gaps.join(', ') }) : null].filter(Boolean),
      <Bars format={(value) => value.toLocaleString()} rows={services.coverageGap.map((row, i) => ({ label: place(row), value: row.venuesPer1kTested, mark: i === 0 }))} />);
  }
  const year = era(matrix.year);
  const [most] = matrix.topCases;
  add('care', num(matrix.nationalTotal), { year, province: place(most), most: num(most.newCases2566), total: num(matrix.nationalTotal) }, [fill(text.care.body, { year }), text.care.why],
    <Bars format={num} rows={matrix.topCases.map((row, i) => ({ label: place(row), value: row.newCases2566, mark: i === 0 }))} />);
  if (directory) add('certified', num(matrix.hssNational), { certified: num(matrix.hssNational), shops: num(shops.length) }, [fill(text.certified.body, { shops: num(shops.length) })],
    <Table heads={[text.province, text.shops, text.certs]} rows={[...matrix.provinces].sort((a, b) => b.venueCount - a.venueCount || b.certifiedProviders - a.certifiedProviders).map((row) => [place(row), row.venueCount, row.certifiedProviders])} />);
  // The year a dataset was fetched in is unfinished, so it is shown as part of a year and never headlined.
  const whole = (series) => [...(series || [])].reverse().find((row) => row.yearGregorian < FETCHED);
  const yearLabel = (row) => (row.yearGregorian < FETCHED ? era(row.yearGregorian) : fill(text.part, { year: era(row.yearGregorian) }));
  const latest = whole(matrix.excise?.series);
  if (latest) {
    const baht = (value) => `฿${Math.round(value / 1e6).toLocaleString()}m`;
    add('tax', baht(latest.taxNetBaht), { year: era(latest.yearGregorian), amount: num(Math.round(latest.taxNetBaht)) }, [text.tax.body],
      <Bars format={baht} rows={matrix.excise.series.map((row) => ({ label: yearLabel(row), value: row.taxNetBaht, mark: row === latest }))} />);
  }
  const screened = whole(sti?.series);
  if (screened) {
    add('screening', num(screened.sexWorkerTotal), { workers: num(screened.sexWorkerTotal), year: era(screened.yearGregorian) }, [text.screening.body, fill(text.screening.others, { msm: num(screened.msm), tg: num(screened.transgenderWomen) })],
      <Bars format={num} rows={sti.series.map((row) => ({ label: yearLabel(row), value: row.sexWorkerTotal, mark: row === screened }))} />);
  }
  return topics;
}

const SOURCES = {
  help: 'https://opendata.ddc.moph.go.th/dataset/gdpublish-das-01', tests: 'https://data.go.th/dataset/s_tuc_sent2',
  care: 'https://data.go.th/dataset/678a125b-0a46-4064-93ff-c7e8c958ce1f', certified: 'https://data.go.th/dataset/hss_11_49',
  tax: 'https://data.go.th/dataset/03_1201', screening: 'https://data.go.th/dataset/sasuk01',
};

export default function Health() {
  const { shops: listed, error } = useSite();
  const { language, num, text: site } = useText();
  // Without the shop list the national figures still stand; the two that compare it are left out.
  const shops = useMemo(() => listed || (error ? [] : null), [listed, error]);
  const text = healthText[language] || healthText.en;
  const { id } = useParams();
  const [bundle, setBundle] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadHealthResearchBundle().then((data) => { if (live) setBundle(data); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const topics = useMemo(() => {
    if (!bundle?.hiv || !shops) return null;
    return buildTopics({
      matrix: buildHealthMatrix(bundle.hiv, shops, bundle.formalization, bundle.therapeutic),
      services: bundle.services ? buildServiceMatrix(bundle.services, shops) : null,
      sti: bundle.sti, shops, directory: shops.length > 0, text, num, language,
    });
  }, [bundle, shops, text, num, language]);

  if (!topics) return <Desk label={site.nav.health} focus="rail" rail={<p className="note note--pad">{failed ? text.failed : text.loading}</p>} />;
  const current = id === 'limits' ? null : topics.find((topic) => topic.key === id) || topics[0];
  return (
    <Desk label={site.nav.health} focus={id ? 'stage' : 'rail'}
      rail={(
        <>
        <p className="rail__call"><a className="act act--first" href="tel:1663">{text.call}</a> <span>{text.callFor}</span></p>
        <ul className="asks">
          {topics.map((topic) => <li key={topic.key}><Link className={`ask${topic === current ? ' is-on' : ''}`} to={`/health/${topic.key}`}><b>{topic.number}</b><span>{topic.rail}</span></Link></li>)}
          <li className="asks--words"><Link className={`ask${current ? '' : ' is-on'}`} to="/health/limits"><b>{text.limits.rail}</b></Link></li>
        </ul>
        </>
      )}>
      <Link className="back back--stage" to="/health">{site.nav.health}</Link>
      {current
        ? <Figure title={current.title} basis={current.basis} chart={current.chart}>{current.body.map((line) => <p key={line}>{line}</p>)}</Figure>
        : (
          <Figure title={text.limits.title} basis={null}
            chart={<Table words heads={text.sourceHeads} rows={topics.filter((topic) => SOURCES[topic.key]).map((topic) => [topic.number, topic.rail, topic.publisher, <a key="link" href={SOURCES[topic.key]} target="_blank" rel="noreferrer">{topic.key === 'care' ? 's_tuc2' : SOURCES[topic.key].split('/').pop()}</a>])} />}>
            {text.limits.lines.map((line) => <p key={line}>{line}</p>)}
          </Figure>
        )}
    </Desk>
  );
}
