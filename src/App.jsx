import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import Shell from './components/Shell';
import Places from './pages/Places';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useLanguage } from './context/LanguageContext';
import { SiteContext, useText } from './lib/useSite';
import { getSafeListingGalleryUrls, isListingMediaSafe } from './lib/listings';
import { uniquePhotos } from './lib/photo_identity';
import { validateListingsPayload } from './lib/schema';
import { toVenue } from './lib/venueMap';

const Photos = lazy(() => import('./pages/Photos'));
const Findings = lazy(() => import('./pages/Findings'));
const Health = lazy(() => import('./pages/Health'));
const About = lazy(() => import('./pages/About'));
const AdminApp = lazy(() => import('./components/admin/AdminApp'));

const REFRESH_MS = 120_000; // the station publishes at most every ten minutes

async function getJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

/** The published files, read again every two minutes while the page is visible. */
function usePublished() {
  const [state, setState] = useState({ shops: null, market: null, error: false });
  useEffect(() => {
    let live = true;
    let busy = false;
    const load = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      const [list, market] = await Promise.allSettled([getJson('/data.json'), getJson('/data/market.json')]);
      busy = false;
      if (!live) return;
      const shops = list.status === 'fulfilled' ? validateListingsPayload(list.value) : [];
      // A failed refresh keeps the last good list on screen.
      setState((now) => ({
        shops: shops.length ? shops : now.shops,
        market: market.status === 'fulfilled' ? market.value : now.market,
        error: !shops.length && !now.shops,
      }));
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, []);
  return state;
}

/** The minute, so "open now" stays true on a page left open. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function OldPlaceLink({ to }) {
  const { id } = useParams();
  return <Navigate to={`${to}/${id}`} replace />;
}

/** "/" and "/place/:id" are one page, so the map and the filters outlive a visit to a shop. */
function PlacesPage(props) {
  // Links shared before the redesign: /?listing=12 is now /place/12.
  const listing = useSearchParams()[0].get('listing');
  return listing ? <Navigate to={`/place/${listing}`} replace /> : <Places {...props} />;
}

const NO_FILTER = { query: '', openOnly: false, area: '', here: null, listOnly: false };

const MOVED = {
  '/map': '/', '/live': '/', '/new': '/', '/public-works': '/', '/places': '/photos',
  '/trends': '/insights', '/intel': '/insights', '/analytics': '/insights', '/analytics/media': '/insights/photos',
  '/methodology': '/about/methodology', '/paper': '/about/paper', '/sociology': '/about/sociology', '/matching': '/about/matching', '/faq': '/about/faq',
};

function savedTheme() {
  try { return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

export default function App() {
  const { pathname } = useLocation();
  const { language } = useLanguage();
  const { text } = useText();
  const [theme, setTheme] = useState(savedTheme);
  const { shops, market, error } = usePublished();
  const now = useNow();
  const [find, setFind] = useState(NO_FILTER);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('theme', theme); } catch { /* private mode */ }
  }, [theme]);

  const site = useMemo(() => {
    const venues = (shops || []).map((listing) => ({
      ...toVenue(listing, { now, language }),
      photos: isListingMediaSafe(listing) ? uniquePhotos(getSafeListingGalleryUrls(listing)) : [],
    }));
    return { shops, venues, market, error, loaded: shops !== null, now, newest: Math.max(0, ...venues.map((venue) => venue.postedAt)) || null };
  }, [shops, market, error, now, language]);

  const first = `/${pathname.split('/')[1]}`;
  const area = first === '/place' ? '/' : first; // the list and a shop are one page
  useEffect(() => {
    const key = { '/photos': 'photos', '/insights': 'findings', '/health': 'health', '/about': 'about' }[area] || 'places';
    const shop = pathname.startsWith('/place/') && site.venues.find((venue) => venue.id === pathname.slice(7));
    document.title = `${(shop && shop.name) || text.nav[key]} · Sabai Sabai`;
  }, [area, pathname, site, text]);

  if (area === '/admin') return <Suspense fallback={null}><AdminApp /></Suspense>;

  return (
    <SiteContext.Provider value={site}>
      <Shell theme={theme} setTheme={setTheme} path={pathname}>
        <ErrorBoundary key={area}>
          <Suspense fallback={<main className="wait" id="content">{text.loading}</main>}>
            <Routes>
              <Route element={<PlacesPage theme={theme} find={find} setFind={setFind} />}>
                <Route path="/" element={null} />
                <Route path="/place/:id" element={null} />
              </Route>
              <Route path="/photos/:id?" element={<Photos />} />
              <Route path="/insights/:id?" element={<Findings />} />
              <Route path="/health/:id?" element={<Health />} />
              <Route path="/about/:id?" element={<About />} />
              {Object.entries(MOVED).map(([from, to]) => <Route key={from} path={from} element={<Navigate to={to} replace />} />)}
              <Route path="/places/:id" element={<OldPlaceLink to="/photos" />} />
              <Route path="*" element={<Navigate to="/" replace state={{ lost: true }} />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Shell>
    </SiteContext.Provider>
  );
}
