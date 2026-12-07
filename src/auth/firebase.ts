import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { firebaseConfigFromEnv, type FirebasePublicConfig } from './access';

let app: FirebaseApp | null = null;

/** One Firebase app for Auth and Firestore. Config comes from Vite env, then the public defaults. */
export function getFirebaseApp(config: FirebasePublicConfig = firebaseConfigFromEnv(import.meta.env)): FirebaseApp {
  if (app) return app;
  app = getApps().length ? getApp() : initializeApp(config);
  return app;
}
