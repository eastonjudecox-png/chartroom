import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIREBASE_CONFIG,
  DEFAULT_OWNER_EMAIL,
  firebaseConfigFromEnv,
  hasPremium,
  isOwner,
  needsEmailVerification,
  ownerEmailFrom,
  type AuthIdentity,
} from './access';

const owner: AuthIdentity = {
  email: 'EastonJudeCox@gmail.com',
  emailVerified: true,
  providerIds: ['password'],
};

describe('firebase config', () => {
  it('uses the public project when env vars are blank', () => {
    expect(firebaseConfigFromEnv({})).toEqual(DEFAULT_FIREBASE_CONFIG);
    expect(firebaseConfigFromEnv({ VITE_FIREBASE_API_KEY: '  ' }).apiKey).toBe(DEFAULT_FIREBASE_CONFIG.apiKey);
    expect(ownerEmailFrom({})).toBe(DEFAULT_OWNER_EMAIL);
  });

  it('lets env vars override the public defaults', () => {
    expect(
      firebaseConfigFromEnv({
        VITE_FIREBASE_API_KEY: 'other-key',
        VITE_FIREBASE_PROJECT_ID: 'other',
      }),
    ).toMatchObject({ apiKey: 'other-key', projectId: 'other', authDomain: DEFAULT_FIREBASE_CONFIG.authDomain });
    expect(ownerEmailFrom({ VITE_OWNER_EMAIL: ' Owner@Example.com ' })).toBe('owner@example.com');
  });
});

describe('owner and premium', () => {
  it('treats the verified owner email as premium and blocks an unverified password user', () => {
    expect(isOwner(owner)).toBe(true);
    expect(isOwner({ ...owner, emailVerified: false })).toBe(false);
    expect(isOwner({ ...owner, email: 'someone@gmail.com' })).toBe(false);
    expect(hasPremium(owner, false)).toBe(true);
    expect(hasPremium({ email: 'a@b.c', emailVerified: true, providerIds: ['password'] }, true)).toBe(true);
    expect(hasPremium({ email: 'a@b.c', emailVerified: true, providerIds: ['password'] }, false)).toBe(false);
    expect(hasPremium(null, true)).toBe(false);
  });

  it('counts Google as verified and holds email/password users until they confirm', () => {
    const google: AuthIdentity = { email: 'a@b.c', emailVerified: false, providerIds: ['google.com'] };
    const password: AuthIdentity = { email: 'a@b.c', emailVerified: false, providerIds: ['password'] };
    expect(needsEmailVerification(google)).toBe(false);
    expect(needsEmailVerification(password)).toBe(true);
    expect(needsEmailVerification({ ...password, emailVerified: true })).toBe(false);
    expect(hasPremium(google, true)).toBe(true);
  });
});
