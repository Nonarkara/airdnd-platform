import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, firebaseConfigured } from '../../lib/firebase';
import AdminDashboard from './AdminDashboard';
import AdminGuard from './AdminGuard';

// Everything that needs Firebase loads here, on /admin, and nowhere else.
export default function AdminApp() {
  const [session, setSession] = useState(null);

  useEffect(() => (auth ? onAuthStateChanged(auth, setSession) : undefined), []);

  if (!firebaseConfigured) {
    return (
      <p className="page-shell-loading">
        Admin sign-in is not set up on this build. Add VITE_FIREBASE_API_KEY to .env and publish again.
      </p>
    );
  }

  return (
    <AdminGuard key={session?.uid || 'signed-out'} session={session}>
      <AdminDashboard onLogout={() => auth.signOut()} />
    </AdminGuard>
  );
}
