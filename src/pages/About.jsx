import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Desk from '../components/Desk';
import { fill } from '../text/site';
import { aboutText } from '../text/about';
import { useSite, useText } from '../lib/useSite';
import '../styles/doc.css';

const PAPERS = {
  methodology: lazy(() => import('../papers/Methodology')),
  paper: lazy(() => import('../papers/Paper')),
  sociology: lazy(() => import('../papers/Sociology')),
  matching: lazy(() => import('../papers/MatchingPaper')),
};

/** The paper. Its headings are reported to the rail, and follow the tab that is open. */
function Reading({ children, onHeads }) {
  const paper = useRef(null);
  useEffect(() => {
    const read = () => onHeads([...paper.current.querySelectorAll('h2')].filter((head) => head.getClientRects().length));
    const watcher = new ResizeObserver(read);
    watcher.observe(paper.current);
    return () => { watcher.disconnect(); onHeads([]); };
  }, [onHeads]);
  return <div ref={paper} className="doc__paper" lang="en">{children}</div>;
}

function How({ text }) {
  const { shops, market } = useSite();
  const { num } = useText();
  if (!shops || !market) return null;
  const values = { shops: num(shops.length), door: num(market.placement?.door || 0), messages: num(market.archive?.messages || market.posting.posts), active: num(market.directory.activeLast30Days) };
  return (
    <article className="how">
      <h1>{text.docs.how[0]}</h1>
      {text.how.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{fill(body, values)}</p></section>)}
    </article>
  );
}

export default function About() {
  const { language, text: site } = useText();
  const text = aboutText[language] || aboutText.en;
  const { id } = useParams();
  const current = text.docs[id] ? id : 'how';
  const Paper = PAPERS[current];
  const column = useRef(null);
  const [heads, setHeads] = useState([]);
  useEffect(() => { column.current?.scrollTo(0, 0); }, [current]);
  return (
    <Desk label={site.nav.about} focus={id ? 'stage' : 'index'}
      rail={(
        <ul className="asks asks--words">
          {Object.entries(text.docs).map(([key, [title, note]]) => (
            <li key={key}><Link className={`ask${key === current ? ' is-on' : ''}`} to={`/about/${key}`}><b lang={PAPERS[key] ? 'en' : undefined}>{title}</b><span>{note}</span></Link>
              {key === current && heads.length > 0 && (
                <nav className="contents" aria-label={title} lang="en">
                  {heads.map((head, i) => <button key={`${i}${head.textContent}`} type="button" onClick={() => head.scrollIntoView({ block: 'start' })}>{head.textContent}</button>)}
                </nav>
              )}
            </li>
          ))}
        </ul>
      )}>
      <div className="doc" ref={column} tabIndex={0}>
        {id && <Link className="back back--stage" to="/about">{site.nav.about}</Link>}
        {Paper ? (
          <Suspense fallback={<p>{text.loading}</p>}>
            <p className="doc__note">{[text.english, text.older].filter(Boolean).join(' ')}</p>
            <Reading key={current} onHeads={setHeads}><Paper /></Reading>
          </Suspense>
        ) : <How text={text} />}
      </div>
    </Desk>
  );
}
