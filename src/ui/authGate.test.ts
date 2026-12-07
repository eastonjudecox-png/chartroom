import { describe, expect, it } from 'vitest';
import { loginHtml, verifyEmailHtml } from './view';

describe('auth gate markup', () => {
  it('puts Google first, then email, with a password reset link', () => {
    const html = loginHtml('sign-in', 'a@b.c');
    expect(html.indexOf('Continue with Google')).toBeLessThan(html.indexOf('id="auth-email"'));
    expect(html).toContain('Forgot password?');
    expect(html).toContain('Paper trading. No real money.');
    expect(html).toContain('Create account');
    expect(html).not.toContain('Facebook');
  });

  it('shows the verification address, resend cooldown, and a way to switch accounts', () => {
    const html = verifyEmailHtml('owner@example.com', '', '', 60);
    expect(html).toContain('We sent a link to');
    expect(html).toContain('owner@example.com');
    expect(html).toContain('Resend in 60s');
    expect(html).toContain("I've verified");
    expect(html).toContain('Use a different account');
    expect(html).toContain('spam');
  });
});