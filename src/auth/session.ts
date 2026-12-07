import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, getFirestore } from 'firebase/firestore';
import { hasPremium, isVerified, needsEmailVerification, type AuthIdentity } from './access';
import { getFirebaseApp } from './firebase';

export interface SessionUser extends AuthIdentity {
  uid: string;
  displayName: string | null;
}

export interface AuthSession {
  signUp: (email: string, password: string) => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  resendVerification: () => Promise<void>;
  reloadUser: () => Promise<void>;
  signOut: () => Promise<void>;
  stop: () => void;
}

function toSessionUser(user: User): SessionUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerified,
    providerIds: user.providerData.map((provider) => provider.providerId),
  };
}

/**
 * Email/password and Google. The session uses IndexedDB (`browserLocalPersistence`)
 * until sign-out or until site data for this origin is cleared.
 * `onAuthStateChanged` reloads the user so a verification link is noticed.
 */
export async function startAuthSession(
  ownerEmail: string,
  onUser: (user: SessionUser | null, premium: boolean) => void,
): Promise<AuthSession> {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  await setPersistence(auth, browserLocalPersistence);
  const db = getFirestore(app);

  async function publish(user: User | null): Promise<void> {
    if (!user) {
      onUser(null, false);
      return;
    }
    try {
      await user.reload();
    } catch (error) {
      console.warn('Chartroom: could not reload the signed-in user.', error);
    }
    const current = auth.currentUser ?? user;
    const sessionUser = toSessionUser(current);
    if (needsEmailVerification(sessionUser)) {
      onUser(sessionUser, false);
      return;
    }
    let docPremium = false;
    if (isVerified(sessionUser)) {
      try {
        const snap = await getDoc(doc(db, 'entitlements', current.uid));
        docPremium = snap.exists() && snap.get('premium') === true;
      } catch (error) {
        console.warn('Chartroom: could not read entitlements. Owner premium still applies when the email matches.', error);
      }
    }
    onUser(sessionUser, hasPremium(sessionUser, docPremium, ownerEmail));
  }

  try {
    await getRedirectResult(auth);
  } catch (error) {
    console.warn('Chartroom: Google redirect did not finish.', error);
  }

  const stop = onAuthStateChanged(auth, (user) => {
    void publish(user);
  });

  return {
    signUp: async (email, password) => {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(credential.user);
    },
    signInEmail: (email, password) => signInWithEmailAndPassword(auth, email, password).then(() => undefined),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    signInGoogle: async () => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, provider);
      } catch (error) {
        const code = (error as { code?: string }).code ?? '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw error;
      }
    },
    resendVerification: async () => {
      const user = auth.currentUser;
      if (!user) throw new Error('Sign in first.');
      await sendEmailVerification(user);
    },
    reloadUser: async () => {
      const user = auth.currentUser;
      if (!user) return;
      await user.reload();
      await publish(auth.currentUser);
    },
    signOut: () => signOut(auth),
    stop,
  };
}

export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'auth/email-already-in-use') return 'That email already has an account. Sign in instead.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-login-credentials') {
    return 'Email or password is incorrect.';
  }
  if (code === 'auth/weak-password') return 'Use at least 6 characters.';
  if (code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a moment and try again.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Google sign-in was cancelled.';
  return 'That did not finish. Try again.';
}
