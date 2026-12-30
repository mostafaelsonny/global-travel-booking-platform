import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

if (import.meta.env.DEV && !firebaseConfig.projectId) {
  console.warn('Firebase environment variables are missing. Check .env.local against .env.example.');
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Enable automatic long-polling detection in all environments so networks/proxies
// that drop HTTP/2 streaming channels (ERR_CONNECTION_CLOSED) fall back seamlessly.
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});

export default app;
