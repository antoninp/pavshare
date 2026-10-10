/** Firebase connection details. */

import raw from '../../firebase.config.json';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const fromEnv: Partial<FirebaseConfig> = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

const merged: FirebaseConfig = {
  apiKey: fromEnv.apiKey || raw.apiKey,
  authDomain: fromEnv.authDomain || raw.authDomain,
  projectId: fromEnv.projectId || raw.projectId,
  appId: fromEnv.appId || raw.appId,
  storageBucket: fromEnv.storageBucket || raw.storageBucket,
  messagingSenderId: fromEnv.messagingSenderId || raw.messagingSenderId,
};

export const localOnly: 'demo' | 'sandbox' | null =
  import.meta.env.MODE === 'demo' || import.meta.env.MODE === 'sandbox' ? import.meta.env.MODE : null;

export const isFirebaseConfigured =
  !localOnly && Boolean(merged.apiKey) && Boolean(merged.projectId) && Boolean(merged.appId);

export const firebaseConfig = merged;
