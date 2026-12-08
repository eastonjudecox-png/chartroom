import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './styles/app.css';
import { applyActionCode, confirmPasswordReset, getAuth, verifyPasswordResetCode } from 'firebase/auth';
import { readActionParams } from './auth/actionParams';
import { authErrorMessage } from './auth/errors';
import { getFirebaseApp } from './auth/firebase';
import { actionCardHtml, resetPasswordHtml } from './ui/view';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app');

const params = readActionParams(location.search, location.hash);
const auth = getAuth(getFirebaseApp());

function show(html: string): void {
  root!.innerHTML = html;
}

function bindPasswordToggle(): void {
  root!.querySelectorAll<HTMLButtonElement>('[data-action="auth-show-password"]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.target || 'reset-password') as HTMLInputElement | null;
      if (!input) return;
      const showText = input.type === 'password';
      input.type = showText ? 'text' : 'password';
      button.setAttribute('aria-pressed', showText ? 'true' : 'false');
      button.textContent = showText ? 'Hide' : 'Show';
      button.setAttribute('aria-label', showText ? 'Hide password' : 'Show password');
    });
  });
}

function showReset(email: string, error = '', busy = false): void {
  show(resetPasswordHtml(email, error, busy));
  bindPasswordToggle();
  const form = root!.querySelector<HTMLFormElement>('[data-form="reset"]');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const password = (document.getElementById('reset-password') as HTMLInputElement | null)?.value ?? '';
    if (password.length < 6) {
      showReset(email, 'That password is too weak. Use at least 6 characters.');
      return;
    }
    showReset(email, '', true);
    void confirmPasswordReset(auth, params.oobCode, password)
      .then(() => {
        show(actionCardHtml('Password saved', 'You can sign in with the new password.'));
      })
      .catch((error: unknown) => {
        showReset(email, authErrorMessage(error));
      });
  });
}

if (!params.mode || !params.oobCode) {
  show(actionCardHtml('This link is incomplete', 'Open the latest email from Chartroom and use that link.'));
} else if (params.mode === 'verifyEmail') {
  show(actionCardHtml('Verifying your email', 'This takes a moment.'));
  void applyActionCode(auth, params.oobCode)
    .then(() => {
      show(actionCardHtml('Email verified', 'Your address is confirmed. Continue to the paper desk.'));
    })
    .catch((error: unknown) => {
      show(actionCardHtml('Could not verify this email', 'Request a new link from the sign-in screen.', '', authErrorMessage(error)));
    });
} else if (params.mode === 'resetPassword') {
  show(actionCardHtml('Checking your link', 'This takes a moment.'));
  void verifyPasswordResetCode(auth, params.oobCode)
    .then((email) => {
      showReset(email);
    })
    .catch((error: unknown) => {
      show(actionCardHtml('Could not reset this password', 'Request a new reset email from the sign-in screen.', '', authErrorMessage(error)));
    });
} else {
  show(actionCardHtml('This link is not recognized', 'Continue to Chartroom and try again from the sign-in screen.'));
}
