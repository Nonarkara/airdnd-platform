import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// Only the /admin route may import this module. The public site reads
// published files and needs no Firebase. When this module was imported by
// App.jsx, getAuth() threw on any build without VITE_FIREBASE_API_KEY and
// every public page rendered blank (Dec 2026).
//
// The web API key is a client identifier, not a secret, but it is read from
// the environment because this repository is public.
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;

export const firebaseConfigured = Boolean(apiKey);

const app = firebaseConfigured
  ? initializeApp({
    projectId: 'sub-i-platform-v3',
    appId: '1:190320143184:web:3ee20b36c95e0e856f5a55',
    storageBucket: 'sub-i-platform-v3.firebasestorage.app',
    apiKey,
    authDomain: 'sub-i-platform-v3.firebaseapp.com',
    messagingSenderId: '190320143184',
  })
  : null;

export const db = app ? getFirestore(app) : null;
export const auth = app ? getAuth(app) : null;
