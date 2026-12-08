import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './errors';

describe('auth error copy', () => {
  it('maps common Firebase codes to plain English', () => {
    expect(authErrorMessage({ code: 'auth/wrong-password' })).toBe('That password is incorrect.');
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toContain('already in use');
    expect(authErrorMessage({ code: 'auth/weak-password' })).toContain('too weak');
    expect(authErrorMessage({ code: 'auth/expired-action-code' })).toContain('expired');
    expect(authErrorMessage({ code: 'auth/invalid-action-code' })).toContain('already been used');
  });
});
