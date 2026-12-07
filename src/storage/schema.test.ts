import { describe, expect, it } from 'vitest';
import { hashPasscode, verifyPasscode } from './passcode';
import { migrate } from './schema';
import { AccountStore, type KeyValueStorage } from './store';

describe('storage', () => {
  it('migrates a versionless blob and preserves recognized fields', () => {
    const state = migrate({
      settings: { currency: 'EUR', startingBalance: 2500, mode: 'pro' },
      book: { cash: 2400, positions: [], orders: [], closed: [], fills: [] },
    });
    expect(state.version).toBe(1);
    expect(state.settings.currency).toBe('EUR');
    expect(state.settings.startingBalance).toBe(2500);
    expect(state.settings.mode).toBe('pro');
    expect(state.book.cash).toBe(2400);
    expect(state.settings.takerFee).toBeGreaterThan(0);
  });

  it('drops a stored device passcode so the desk is not locked', () => {
    const state = migrate({
      version: 1,
      settings: {
        lockEnabled: true,
        lockOnResume: true,
        passcode: { salt: 'abc', hash: 'def', iterations: 120000 },
      },
    });
    expect(state.settings.lockEnabled).toBe(false);
    expect(state.settings.lockOnResume).toBe(false);
    expect(state.settings.passcode).toBeNull();
  });

  it('rewrites a stored passcode out of device storage', () => {
    const memory = new Map<string, string>();
    const storage: KeyValueStorage = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
      removeItem: (key) => void memory.delete(key),
    };
    memory.set(
      'chartroom.state',
      JSON.stringify({
        version: 1,
        settings: { lockEnabled: true, passcode: { salt: 'a', hash: 'b', iterations: 1 } },
        book: { cash: 10, positions: [], orders: [], closed: [], fills: [] },
      }),
    );
    const store = new AccountStore(storage);
    expect(store.snapshot.settings.lockEnabled).toBe(false);
    expect(store.snapshot.settings.passcode).toBeNull();
    const saved = JSON.parse(memory.get('chartroom.state') ?? '{}') as { settings: { lockEnabled: boolean; passcode: unknown } };
    expect(saved.settings.lockEnabled).toBe(false);
    expect(saved.settings.passcode).toBeNull();
  });

  it('ignores corrupt storage and round-trips through the store', () => {
    const memory = new Map<string, string>();
    const storage: KeyValueStorage = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
      removeItem: (key) => void memory.delete(key),
    };
    memory.set('chartroom.state', '{not json');
    const store = new AccountStore(storage);
    expect(store.snapshot.book.cash).toBe(10_000);
    store.patchSettings({ currency: 'GBP' });
    store.flush();
    const again = new AccountStore(storage);
    expect(again.snapshot.settings.currency).toBe('GBP');
    again.resetTrading();
    again.flush();
    expect(new AccountStore(storage).snapshot.book.positions).toEqual([]);
  });
});

describe('passcode', () => {
  it('stores only a salted hash and verifies it', async () => {
    const record = await hashPasscode('2468', undefined, 5_000);
    expect(record.hash).not.toContain('2468');
    expect(record.salt.length).toBeGreaterThan(10);
    expect(await verifyPasscode('2468', record)).toBe(true);
    expect(await verifyPasscode('2469', record)).toBe(false);
  }, 20_000);
});
