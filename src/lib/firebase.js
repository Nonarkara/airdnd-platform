import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  projectId: "sub-i-platform-v3",
  appId: "1:190320143184:web:3ee20b36c95e0e856f5a55",
  storageBucket: "sub-i-platform-v3.firebasestorage.app",
  // A client identifier, not a secret — it ships in the browser bundle by
  // design, and the project's security rules are what protect the data. It
  // is read from the environment anyway: a key written in the source is a key
  // in every clone of the repository.
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "sub-i-platform-v3.firebaseapp.com",
  messagingSenderId: "190320143184"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
