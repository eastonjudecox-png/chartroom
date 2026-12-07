/**
 * Pure sign-in decisions. Firebase itself lives in firebase.ts and session.ts.
 */

export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAd-sV-Vy5i3AINGpafuBkLPn54SpG8RMQ',
  authDomain: 'chartroom-65ffa.firebaseapp.com',
  projectId: 'chartroom-65ffa',
  storageBucket: 'chartroom-65ffa.firebasestorage.app',
  messagingSenderId: '313617599984',
  appId: '1:313617599984:web:e691dae68ba53c8700a135',
} as const;

export const DEFAULT_OWNER_EMAIL = 'eastonjudecox@gmail.com';

export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseEnv {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_OWNER_EMAIL?: string;
}

export interface AuthIdentity {
  email: string | null;
  emailVerified: boolean;
  providerIds: string[];
}

function pick(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim() ?? '';
  return trimmed || fallback;
}

/** Env vars override the public web config. Blank vars keep the default. */
export function firebaseConfigFromEnv(env: FirebaseEnv = {}): FirebasePublicConfig {
  return {
    apiKey: pick(env.VITE_FIREBASE_API_KEY, DEFAULT_FIREBASE_CONFIG.apiKey),
    authDomain: pick(env.VITE_FIREBASE_AUTH_DOMAIN, DEFAULT_FIREBASE_CONFIG.authDomain),
    projectId: pick(env.VITE_FIREBASE_PROJECT_ID, DEFAULT_FIREBASE_CONFIG.projectId),
    storageBucket: pick(env.VITE_FIREBASE_STORAGE_BUCKET, DEFAULT_FIREBASE_CONFIG.storageBucket),
    messagingSenderId: pick(env.VITE_FIREBASE_MESSAGING_SENDER_ID, DEFAULT_FIREBASE_CONFIG.messagingSenderId),
    appId: pick(env.VITE_FIREBASE_APP_ID, DEFAULT_FIREBASE_CONFIG.appId),
  };
}

export function ownerEmailFrom(env: FirebaseEnv = {}): string {
  return pick(env.VITE_OWNER_EMAIL, DEFAULT_OWNER_EMAIL).toLowerCase();
}

/** Google sign-in counts as verified. Email/password must confirm the inbox link. */
export function isVerified(user: AuthIdentity | null): boolean {
  if (!user) return false;
  if (user.providerIds.includes('google.com')) return true;
  return user.emailVerified;
}

export function needsEmailVerification(user: AuthIdentity | null): boolean {
  return Boolean(user) && !isVerified(user);
}

/** Owner when the verified email matches VITE_OWNER_EMAIL, case-insensitively. */
export function isOwner(user: AuthIdentity | null, ownerEmail = DEFAULT_OWNER_EMAIL): boolean {
  if (!user?.email || !isVerified(user)) return false;
  return user.email.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}

/** Owner, or a Firestore entitlements/{uid} document with premium: true. */
export function hasPremium(user: AuthIdentity | null, entitlementPremium: boolean, ownerEmail = DEFAULT_OWNER_EMAIL): boolean {
  if (!user || !isVerified(user)) return false;
  if (isOwner(user, ownerEmail)) return true;
  return entitlementPremium === true;
}
