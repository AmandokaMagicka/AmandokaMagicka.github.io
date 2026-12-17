import {
  MigrationPlan, MigrationStorage, RecoverableMigrationJournal,
} from './recoverable-migration-journal';

class MemoryStorage implements MigrationStorage {
  private readonly values = new Map<string, string>();
  failBeforeWriteKey: string | null = null;
  failBeforeWriteOccurrence: { key: string; remaining: number } | null = null;
  failAfterWriteKey: string | null = null;

  get length(): number { return this.values.size; }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (key === this.failBeforeWriteKey) {
      this.failBeforeWriteKey = null;
      throw new Error('quota');
    }
    if (this.failBeforeWriteOccurrence?.key === key) {
      this.failBeforeWriteOccurrence.remaining--;
      if (this.failBeforeWriteOccurrence.remaining === 0) {
        this.failBeforeWriteOccurrence = null;
        throw new Error('quota');
      }
    }
    this.values.set(key, value);
    if (key === this.failAfterWriteKey) {
      this.failAfterWriteKey = null;
      throw new Error('interrupted-after-write');
    }
  }
  removeItem(key: string): void { this.values.delete(key); }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
}

const ACCOUNT = 'morgana.2026-12-14T10%3A00%3A00.000Z';
const ACTIVE_KEY = `amandoka-magicka.active-content-selection.${ACCOUNT}`;
const BINDINGS_KEY = `amandoka-magicka.content-usage-bindings.${ACCOUNT}`;

function raw(revision: number): string {
  return JSON.stringify({ schemaVersion: 1, payload: { formatVersion: 1, revision } });
}

function plan(storage: MigrationStorage, transactionId = 'active-and-bindings-v1-to-v2'): MigrationPlan {
  return {
    accountScope: ACCOUNT,
    transactionId,
    migrationId: 'v02-09.test-v1-to-v2',
    changes: [
      { key: ACTIVE_KEY, beforeRaw: storage.getItem(ACTIVE_KEY), afterRaw: raw(2) },
      { key: BINDINGS_KEY, beforeRaw: storage.getItem(BINDINGS_KEY), afterRaw: raw(2) },
    ],
  };
}

describe('RecoverableMigrationJournal', () => {
  it('commits a multi-key transaction after backing up the original bytes', () => {
    const storage = new MemoryStorage();
    const activeBefore = raw(1);
    const bindingsBefore = raw(1);
    storage.setItem(ACTIVE_KEY, activeBefore);
    storage.setItem(BINDINGS_KEY, bindingsBefore);
    const migration = new RecoverableMigrationJournal(storage);
    const migrationPlan = plan(storage);

    expect(migration.preview(migrationPlan)).toEqual([]);
    expect(migration.run(migrationPlan).status).toBe('committed');
    expect(storage.getItem(ACTIVE_KEY)).toBe(raw(2));
    expect(storage.getItem(BINDINGS_KEY)).toBe(raw(2));
    const journal = migration.inspect(ACCOUNT).journals[0];
    expect(journal.status).toBe('committed');
    expect(journal.operations.map(({ beforeRaw, status }) => ({ beforeRaw, status }))).toEqual([
      { beforeRaw: activeBefore, status: 'applied' },
      { beforeRaw: bindingsBefore, status: 'applied' },
    ]);
  });

  it('resumes after a write reached storage but its journal checkpoint was interrupted', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, raw(1));
    storage.setItem(BINDINGS_KEY, raw(1));
    const migrationPlan = plan(storage);
    const firstInstance = new RecoverableMigrationJournal(storage);
    expect(firstInstance.begin(migrationPlan).status).toBe('prepared');
    storage.failAfterWriteKey = ACTIVE_KEY;
    expect(firstInstance.step(ACCOUNT, migrationPlan.transactionId).status).toBe('storage-failed');
    expect(storage.getItem(ACTIVE_KEY)).toBe(raw(2));

    const reloadedInstance = new RecoverableMigrationJournal(storage);
    expect(reloadedInstance.inspect(ACCOUNT).journals[0].status).toBe('prepared');
    expect(reloadedInstance.recover(ACCOUNT, migrationPlan.transactionId, 'resume').status).toBe('committed');
    expect(storage.getItem(BINDINGS_KEY)).toBe(raw(2));
  });

  it('rolls back already-written keys when a later write fails', () => {
    const storage = new MemoryStorage();
    const activeBefore = raw(1);
    const bindingsBefore = raw(1);
    storage.setItem(ACTIVE_KEY, activeBefore);
    storage.setItem(BINDINGS_KEY, bindingsBefore);
    storage.failBeforeWriteKey = BINDINGS_KEY;

    const result = new RecoverableMigrationJournal(storage).run(plan(storage));
    expect(result.status).toBe('rolled-back');
    expect(storage.getItem(ACTIVE_KEY)).toBe(activeBefore);
    expect(storage.getItem(BINDINGS_KEY)).toBe(bindingsBefore);
    expect(new RecoverableMigrationJournal(storage).inspect(ACCOUNT).journals[0].status).toBe('rolled-back');
  });

  it('continues an interrupted rollback after data restoration but before its checkpoint', () => {
    const storage = new MemoryStorage();
    const activeBefore = raw(1);
    const bindingsBefore = raw(1);
    storage.setItem(ACTIVE_KEY, activeBefore);
    storage.setItem(BINDINGS_KEY, bindingsBefore);
    const migration = new RecoverableMigrationJournal(storage);
    const migrationPlan = plan(storage, 'rollback-resume');
    const journalKey = `amandoka-magicka.migration-journal.${ACCOUNT.length}.${ACCOUNT}.${migrationPlan.transactionId}`;
    expect(migration.begin(migrationPlan).status).toBe('prepared');
    storage.failAfterWriteKey = journalKey;
    expect(migration.step(ACCOUNT, migrationPlan.transactionId).status).toBe('storage-failed');
    expect(storage.getItem(ACTIVE_KEY)).toBe(raw(2));

    storage.failBeforeWriteOccurrence = { key: journalKey, remaining: 3 };
    expect(migration.recover(ACCOUNT, migrationPlan.transactionId, 'rollback').status).toBe('storage-failed');
    expect(storage.getItem(ACTIVE_KEY)).toBe(activeBefore);
    expect(migration.inspect(ACCOUNT).journals[0].status).toBe('rolling-back');

    const reloaded = new RecoverableMigrationJournal(storage);
    expect(reloaded.recover(ACCOUNT, migrationPlan.transactionId, 'resume').status).toBe('rolled-back');
    expect(storage.getItem(ACTIVE_KEY)).toBe(activeBefore);
    expect(storage.getItem(BINDINGS_KEY)).toBe(bindingsBefore);
  });

  it('detects corrupt source records before creating a journal', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, '{corrupt');
    storage.setItem(BINDINGS_KEY, raw(1));
    const migration = new RecoverableMigrationJournal(storage);
    const migrationPlan = plan(storage);

    expect(migration.preview(migrationPlan).some((item) => item.code === 'migration.record-invalid')).toBe(true);
    expect(migration.run(migrationPlan).status).toBe('rejected');
    expect(storage.getItem(ACTIVE_KEY)).toBe('{corrupt');
    expect(migration.inspect(ACCOUNT).journals).toHaveLength(0);
  });

  it('preserves and diagnoses an incompatible future journal', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, raw(1));
    storage.setItem(BINDINGS_KEY, raw(1));
    const journalKey = `amandoka-magicka.migration-journal.${ACCOUNT.length}.${ACCOUNT}.future`;
    const future = JSON.stringify({ format: 'amandoka-magicka.migration-journal', schemaVersion: 99, payload: {} });
    storage.setItem(journalKey, future);

    const migration = new RecoverableMigrationJournal(storage);
    expect(migration.inspect(ACCOUNT).diagnostics[0].code).toBe('migration.journal-incompatible');
    expect(migration.run(plan(storage)).status).toBe('rejected');
    expect(storage.getItem(journalKey)).toBe(future);
    expect(storage.getItem(ACTIVE_KEY)).toBe(raw(1));
  });

  it('rejects a key from another account and leaves it untouched', () => {
    const storage = new MemoryStorage();
    const otherAccountKey = 'amandoka-magicka.active-content-selection.other-account';
    storage.setItem(otherAccountKey, raw(1));
    const invalidPlan: MigrationPlan = {
      accountScope: ACCOUNT, transactionId: 'cross-account', migrationId: 'test.cross-account',
      changes: [{ key: otherAccountKey, beforeRaw: raw(1), afterRaw: raw(2) }],
    };

    expect(new RecoverableMigrationJournal(storage).run(invalidPlan).status).toBe('rejected');
    expect(storage.getItem(otherAccountKey)).toBe(raw(1));
    expect(new RecoverableMigrationJournal(storage).inspect(ACCOUNT).journals).toHaveLength(0);
  });

  it('rejects another account key that only shares this account scope prefix', () => {
    const storage = new MemoryStorage();
    const shortScope = 'a';
    const otherAccountKey = 'amandoka-magicka.characters.a.b';
    storage.setItem(otherAccountKey, raw(1));
    const invalidPlan: MigrationPlan = {
      accountScope: shortScope, transactionId: 'scope-prefix-collision', migrationId: 'test.scope-isolation',
      changes: [{ key: otherAccountKey, beforeRaw: raw(1), afterRaw: raw(2) }],
    };

    expect(new RecoverableMigrationJournal(storage).run(invalidPlan).status).toBe('rejected');
    expect(storage.getItem(otherAccountKey)).toBe(raw(1));
    expect(new RecoverableMigrationJournal(storage).inspect(shortScope).journals).toHaveLength(0);
  });

  it('is idempotent when the same transaction is executed again', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, raw(1));
    storage.setItem(BINDINGS_KEY, raw(1));
    const migration = new RecoverableMigrationJournal(storage);
    const migrationPlan = plan(storage);
    expect(migration.run(migrationPlan).status).toBe('committed');
    expect(migration.run(migrationPlan).status).toBe('already-committed');
    expect(migration.inspect(ACCOUNT).journals).toHaveLength(1);
  });

  it('allows an explicit fresh attempt after a prior attempt was rolled back', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, raw(1));
    storage.setItem(BINDINGS_KEY, raw(1));
    storage.failBeforeWriteKey = BINDINGS_KEY;
    const firstPlan = plan(storage, 'retry-first');
    expect(new RecoverableMigrationJournal(storage).run(firstPlan).status).toBe('rolled-back');

    const retryPlan = plan(storage, 'retry-second');
    expect(retryPlan.transactionId).not.toBe(firstPlan.transactionId);
    expect(new RecoverableMigrationJournal(storage).run(retryPlan).status).toBe('committed');
    expect(storage.getItem(ACTIVE_KEY)).toBe(raw(2));
  });

  it('does not overwrite data changed by another operation after prepare', () => {
    const storage = new MemoryStorage();
    const original = raw(1);
    const conflicting = raw(77);
    storage.setItem(ACTIVE_KEY, original);
    storage.setItem(BINDINGS_KEY, raw(1));
    const migration = new RecoverableMigrationJournal(storage);
    const migrationPlan = plan(storage);
    expect(migration.begin(migrationPlan).status).toBe('prepared');
    storage.setItem(ACTIVE_KEY, conflicting);

    expect(migration.step(ACCOUNT, migrationPlan.transactionId).status).toBe('conflict');
    expect(storage.getItem(ACTIVE_KEY)).toBe(conflicting);
    expect(migration.inspect(ACCOUNT).journals[0].status).toBe('recovery-required');
    expect(migration.recover(ACCOUNT, migrationPlan.transactionId, 'rollback').status).toBe('recovery-required');
    expect(storage.getItem(ACTIVE_KEY)).toBe(conflicting);

    storage.setItem(ACTIVE_KEY, original);
    expect(migration.recover(ACCOUNT, migrationPlan.transactionId, 'resume').status).toBe('rolled-back');
    expect(migration.inspect(ACCOUNT).journals[0]).not.toHaveProperty('lastDiagnostic');
  });

  it('keeps each account journal private to its own account scope', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_KEY, raw(1));
    storage.setItem(BINDINGS_KEY, raw(1));
    const migration = new RecoverableMigrationJournal(storage);
    expect(migration.begin(plan(storage)).status).toBe('prepared');
    expect(migration.inspect('other-account').journals).toHaveLength(0);
  });
});
