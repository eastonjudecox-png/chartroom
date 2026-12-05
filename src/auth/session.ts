import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, getFirestore } from 'firebase/firestore';
import { premiumForUser, type FirebasePublicConfig } from './access';

export interface SignedInUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface AuthSession {
  signInGoogle: () => Promise<void>;
  signInGitHub: () => Promise<void>;
  signOut: () => Promise<void>;
  stop: () => void;
}

/**
 * Google is the primary provider. GitHub is a second button on the same Firebase project.
 * Persistence is IndexedDB (`browserLocalPersistence`): the session survives reloads and
 * browser restarts until sign-out or until site data for this origin is cleared.
 * The listener is `onAuthStateChanged`, so the first callback is the restored session
 * and the UI can show a loading state instead of flashing the gate.
 */
export async function startAuthSession(
  config: FirebasePublicConfig,
  ownerUid: string,
  onUser: (user: SignedInUser | null, premium: boolean) => void,
): Promise<AuthSession> {
  const app = getApps().length ? getApp() : initializeApp(config);
  const auth = getAuth(app);
  await setPersistence(auth, browserLocalPersistence);
  const db = getFirestore(app);

  async function publish(user: User | null): Promise<void> {
    if (!user) {
      onUser(null, false);
      return;
    }
    console.info(`Chartroom signed in. Firebase uid: ${user.uid}`);
    let docPremium = false;
    try {
      const snap = await getDoc(doc(db, 'entitlements', user.uid));
      docPremium = snap.exists() && snap.get('premium') === true;
    } catch (error) {
      console.warn('Chartroom: could not read entitlements. Owner premium still applies when the uid matches.', error);
    }
    onUser(
      { uid: user.uid, email: user.email, displayName: user.displayName },
      premiumForUser(user.uid, ownerUid, docPremium),
    );
  }

  const stop = onAuthStateChanged(auth, (user) => {
    void publish(user);
  });

  return {
    signInGoogle: async () => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    },
    signInGitHub: async () => {
      await signInWithPopup(auth, new GithubAuthProvider());
    },
    signOut: () => signOut(auth),
    stop,
  };
}
