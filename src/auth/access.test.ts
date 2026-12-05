import { describe, expect, it } from 'vitest';
import { isOwnerUid, ownerUidFrom, premiumForUser, readFirebaseConfig, shouldSkipPasscode } from './access';

describe('firebase config', () => {
  it('stays ungated when any public field is missing', () => {
    expect(readFirebaseConfig({})).toBeNull();
    expect(
      readFirebaseConfig({
        VITE_FIREBASE_API_KEY: 'key',
        VITE_FIREBASE_AUTH_DOMAIN: 'app.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'chartroom',
      }),
    ).toBeNull();
    expect(
      readFirebaseConfig({
        VITE_FIREBASE_API_KEY: '  ',
        VITE_FIREBASE_AUTH_DOMAIN: 'app.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'chartroom',
        VITE_FIREBASE_APP_ID: '1:1:web:abc',
      }),
    ).toBeNull();
  });

  it('accepts a complete public web config', () => {
    expect(
      readFirebaseConfig({
        VITE_FIREBASE_API_KEY: 'key',
        VITE_FIREBASE_AUTH_DOMAIN: 'chartroom.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'chartroom',
        VITE_FIREBASE_APP_ID: '1:1:web:abc',
      }),
    ).toEqual({
      apiKey: 'key',
      authDomain: 'chartroom.firebaseapp.com',
      projectId: 'chartroom',
      appId: '1:1:web:abc',
    });
  });
});

describe('owner premium', () => {
  it('grants premium to the owner uid and to an entitlements doc', () => {
    expect(premiumForUser(null, 'owner', true)).toBe(false);
    expect(premiumForUser('someone', 'owner', false)).toBe(false);
    expect(premiumForUser('owner', 'owner', false)).toBe(true);
    expect(premiumForUser('payer', '', true)).toBe(true);
    expect(isOwnerUid('owner', 'owner')).toBe(true);
    expect(isOwnerUid('owner', '')).toBe(false);
  });

  it('skips the convenience passcode only for that owner uid', () => {
    expect(shouldSkipPasscode('owner', 'owner')).toBe(true);
    expect(shouldSkipPasscode('someone', 'owner')).toBe(false);
    expect(shouldSkipPasscode('owner', '')).toBe(false);
    expect(ownerUidFrom({ VITE_OWNER_UID: ' abc ' })).toBe('abc');
    expect(ownerUidFrom({})).toBe('');
  });
});
