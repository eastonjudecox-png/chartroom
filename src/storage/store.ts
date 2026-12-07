import type { JournalEntry } from '../engine/types';
import { config } from '../config';
import { freshState, migrate, type PersistedState, type Settings } from './schema';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type Listener = () => void;

export class AccountStore {
  private state: PersistedState;
  private listeners = new Set<Listener>();
  private timer = 0;

  constructor(private readonly storage: KeyValueStorage, private readonly key = config.storageKey) {
    this.state = this.read();
    this.forgetRetiredLock();
  }

  get snapshot(): PersistedState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private read(): PersistedState {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return freshState();
      return migrate(JSON.parse(raw) as unknown);
    } catch {
      return freshState();
    }
  }

  /** Older builds stored a device PIN. Drop it so a returning browser is not locked. */
  private forgetRetiredLock(): void {
    const raw = this.storage.getItem(this.key);
    if (!raw) return;
    if (!/"lockEnabled"\s*:\s*true/.test(raw) && !/"passcode"\s*:\s*\{/.test(raw)) return;
    this.storage.setItem(this.key, JSON.stringify(this.state));
  }

  update(mutator: (draft: PersistedState) => void): void {
    const next: PersistedState = {
      version: this.state.version,
      settings: { ...this.state.settings, favorites: [...this.state.settings.favorites] },
      book: {
        cash: this.state.book.cash,
        positions: this.state.book.positions.map((p) => ({ ...p })),
        orders: this.state.book.orders.map((o) => ({ ...o })),
        closed: this.state.book.closed.map((t) => ({ ...t })),
        fills: this.state.book.fills.map((f) => ({ ...f })),
      },
      journal: this.state.journal.map((j) => ({ ...j })),
    };
    mutator(next);
    next.version = config.schemaVersion;
    this.state = next;
    this.persist();
    for (const listener of this.listeners) listener();
  }

  replaceBook(book: PersistedState['book']): void {
    this.update((draft) => {
      draft.book = book;
    });
  }

  patchSettings(partial: Partial<Settings>): void {
    this.update((draft) => {
      draft.settings = { ...draft.settings, ...partial };
    });
  }

  saveJournal(entry: JournalEntry): void {
    this.update((draft) => {
      const index = draft.journal.findIndex((item) => item.id === entry.id);
      if (index >= 0) draft.journal[index] = entry;
      else draft.journal.unshift(entry);
    });
  }

  resetTrading(): void {
    this.update((draft) => {
      draft.book = {
        cash: draft.settings.startingBalance,
        positions: [],
        orders: [],
        closed: [],
        fills: [],
      };
      draft.journal = [];
    });
  }

  private persist(): void {
    const write = () => {
      this.storage.setItem(this.key, JSON.stringify(this.state));
    };
    if (typeof window === 'undefined') {
      write();
      return;
    }
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(write, 40);
  }

  flush(): void {
    if (typeof window !== 'undefined') window.clearTimeout(this.timer);
    this.storage.setItem(this.key, JSON.stringify(this.state));
  }
}
