/** Plain-English copy for Firebase Auth error codes. */
export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'auth/email-already-in-use') return 'That email is already in use. Sign in instead.';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
    return 'That password is incorrect.';
  }
  if (code === 'auth/user-not-found') return 'No account uses that email. Create one instead.';
  if (code === 'auth/weak-password') return 'That password is too weak. Use at least 6 characters.';
  if (code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a moment and try again.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Google sign-in was cancelled.';
  if (code === 'auth/expired-action-code') return 'This link has expired. Request a new one.';
  if (code === 'auth/invalid-action-code') return 'This link is invalid or has already been used.';
  if (code === 'auth/user-disabled') return 'This account has been disabled.';
  return 'That did not finish. Try again.';
}
