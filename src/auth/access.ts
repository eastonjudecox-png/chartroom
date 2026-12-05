/**
 * Pure sign-in decisions. Firebase itself lives in session.ts so tests
 * can cover the gate, owner premium, and missing-config fallback without a project.
 */

export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface FirebaseEnv {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_OWNER_UID?: string;
}

function filled(value: string | undefined): string {
  return value?.trim() ?? '';
}

/** Missing any of the four public web-app fields means the gate stays off. */
export function readFirebaseConfig(env: FirebaseEnv): FirebasePublicConfig | null {
  const apiKey = filled(env.VITE_FIREBASE_API_KEY);
  const authDomain = filled(env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = filled(env.VITE_FIREBASE_PROJECT_ID);
  const appId = filled(env.VITE_FIREBASE_APP_ID);
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

export function ownerUidFrom(env: FirebaseEnv): string {
  return filled(env.VITE_OWNER_UID);
}

export function isOwnerUid(uid: string | null | undefined, ownerUid: string): boolean {
  return Boolean(uid && ownerUid && uid === ownerUid);
}

/**
 * Premium is true only for the configured owner uid, or when that user's
 * Firestore entitlements doc says premium. A signed-out visitor is never premium.
 * The doc is admin-write only; the client still cannot prove payment.
 */
export function premiumForUser(uid: string | null | undefined, ownerUid: string, entitlementPremium: boolean): boolean {
  if (!uid) return false;
  if (isOwnerUid(uid, ownerUid)) return true;
  return entitlementPremium === true;
}

/** Convenience passcode is skipped only for the signed-in owner uid. */
export function shouldSkipPasscode(uid: string | null | undefined, ownerUid: string): boolean {
  return isOwnerUid(uid, ownerUid);
}
