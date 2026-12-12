import { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, where, documentId, getDocs } from 'firebase/firestore';

export default function PopularListings({ events }) {
  const [names, setNames] = useState({});
  const [error, setError] = useState(null);

  const counts = {};
  (events || []).forEach(e => {
    if (e.listing_id) {
      counts[e.listing_id] = (counts[e.listing_id] || 0) + 1;
    }
  });

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
  // Stable string key: a fresh `ids` array every render would re-trigger the
  // fetch on every setNames → infinite Firestore-read loop.
  const idsKey = sorted.map(([id]) => id).join(',');

  useEffect(() => {
    if (!idsKey) return;
    const ids = idsKey.split(',');
    const q = query(
      collection(db, 'companions'),
      where(documentId(), 'in', ids)
    );

    getDocs(q).then((snapshot) => {
      const map = {};
      snapshot.docs.forEach(doc => {
        map[doc.id] = doc.data().name;
      });
      setNames(map);
    }).catch((error) => {
      // The clicks are real — they came with the events — but the names are
      // unknown, and an id in the listing column looks like a name that has
      // not been resolved rather than a read that failed.
      console.error(error);
      setError(error);
    });
  }, [idsKey]);

  if (sorted.length === 0) return <p style={{ color: '#94a3b8', fontSize: 13 }}>No listing clicks yet</p>;

  return (
    <table className="admin-table">
      <thead>
        <tr><th>Listing</th><th>Clicks</th></tr>
      </thead>
      {error && (
        <tbody>
          <tr>
            <td colSpan={2} style={{ color: '#94a3b8', fontSize: 13 }}>
              Listing names could not be loaded — the browser may not read this
              database. The clicks are counted; the names are unknown.
            </td>
          </tr>
        </tbody>
      )}
      <tbody>
        {sorted.map(([id, count]) => (
          <tr key={id}>
            <td>{names[id] || `#${id}`}</td>
            <td>{count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
