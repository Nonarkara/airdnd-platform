import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import VisitorChart from './VisitorChart';
import DeviceBreakdown from './DeviceBreakdown';
import TopPages from './TopPages';
import LocationList from './LocationList';
import PopularListings from './PopularListings';
import SessionStats from './SessionStats';
import './AdminDashboard.css';

const RANGE_OPTIONS = [
  { label: 'Today', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
];

export default function AdminDashboard({ onLogout }) {
  const [range, setRange] = useState(7);
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - range);

    const q = query(
      collection(db, 'page_views'),
      where('created_at', '>=', startDate.toISOString()),
      orderBy('created_at', 'asc'),
      limit(10000)
    );

    getDocs(q).then((snapshot) => {
      if (!cancelled) {
         const data = snapshot.docs.map(doc => doc.data());
         setEvents(data);
      }
    }).catch((error) => {
      console.error(error);
      if (!cancelled) {
        // A refused read is not an empty day. The browser may not read this
        // database — it is closed to client keys — and saying "no tracking
        // data yet" would be a number that looks like a measurement.
        setError(error);
        setEvents(null);
      }
    });

    return () => { cancelled = true; };
  }, [range]);

  const safeEvents = events || [];
  const loading = events === null && !error;
  const pageviews = safeEvents.filter(e => e.event_type === 'pageview');
  const clicks = safeEvents.filter(e => e.event_type === 'listing_click');
  const sessions = [...new Set(safeEvents.map(e => e.session_id))];

  return (
    <div className="admin-dashboard">
      <header className="admin-header">
        <div>
          <h1>Sabai Admin</h1>
          <p className="admin-subtitle">
            {error
              ? 'analytics unavailable — these numbers are unknown, not zero'
              : `${sessions.length} sessions · ${pageviews.length} page views · ${clicks.length} listing clicks`}
          </p>
        </div>
        <div className="admin-controls">
          <div className="range-picker">
            {RANGE_OPTIONS.map(opt => (
              <button
                key={opt.days}
                className={`range-btn ${range === opt.days ? 'active' : ''}`}
                onClick={() => {
                  setEvents(null);
                  setError(null);
                  setRange(opt.days);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button className="admin-back" onClick={() => window.location.href = '/'}>
            Back to site
          </button>
          {onLogout && <button className="admin-back" onClick={onLogout}>Sign out</button>}
        </div>
      </header>

      {error ? (
        <div className="admin-empty">
          The analytics read was refused. This database is closed to client keys —
          the browser may not read it — so the numbers are unknown, not zero. They
          will stay unknown until the read is made server-side, with a service
          account.
        </div>
      ) : loading ? (
        <div className="admin-loading">Loading analytics...</div>
      ) : events.length === 0 ? (
        <div className="admin-empty">No tracking data yet. Visit the site to start collecting.</div>
      ) : (
        <div className="admin-grid">
          <div className="admin-card wide">
            <h3>Visitors Over Time</h3>
            <VisitorChart events={events} />
          </div>
          <div className="admin-card">
            <h3>Devices</h3>
            <DeviceBreakdown events={events} />
          </div>
          <div className="admin-card">
            <h3>Session Stats</h3>
            <SessionStats events={events} />
          </div>
          <div className="admin-card">
            <h3>Top Pages</h3>
            <TopPages events={pageviews} />
          </div>
          <div className="admin-card">
            <h3>Locations</h3>
            <LocationList events={events} />
          </div>
          <div className="admin-card wide">
            <h3>Popular Listings</h3>
            <PopularListings events={clicks} />
          </div>
        </div>
      )}
    </div>
  );
}
