import { LocalStorageService } from '../storage/local-storage.service';
import { LocalAccountService } from './local-account.service';

describe('LocalAccountService', () => {
  let storage: LocalStorageService;
  let service: LocalAccountService;

  beforeEach(() => {
    localStorage.clear();
    storage = new LocalStorageService();
    service = new LocalAccountService(storage);
  });

  it('stores a salted password verifier instead of the password and accepts a valid login', async () => {
    await service.register('Morgana', 'a long test passphrase');
    const stored = storage.get<Record<string, unknown>>('amandoka-magicka.local-account');
    expect(stored).toMatchObject({ accounts: [{ nickname: 'Morgana' }] });
    expect(JSON.stringify(stored)).not.toContain('a long test passphrase');
    const record = (stored?.['accounts'] as Array<Record<string, unknown>>)[0];
    expect(record['salt']).toBeTruthy();
    expect(record['passwordHash']).toBeTruthy();

    service.signOut();
    await expect(service.login('Morgana', 'a long test passphrase')).resolves.toBeUndefined();
    expect(service.activeNickname).toBe('Morgana');
  });

  it('rejects wrong credentials, reserved nicknames, short passwords, and duplicate local registration', async () => {
    await expect(service.register('Amandoka', 'a long test passphrase')).rejects.toThrow('nickname-invalid');
    await expect(service.register('Morgana', 'short')).rejects.toThrow('password-invalid');
    await service.register('Morgana', 'a long test passphrase');
    service.signOut();
    await expect(service.login('Morgana', 'incorrect passphrase')).rejects.toThrow('credentials-invalid');
    await expect(service.register('Morgana', 'another long passphrase')).rejects.toThrow('account-exists');
  });

  it('changes the password, persists an opted-in session, and deletes local credentials', async () => {
    await service.register('Morgana', 'a long test passphrase');
    await service.changePassword('a long test passphrase', 'a different passphrase');
    service.signOut();
    await expect(service.login('Morgana', 'a long test passphrase')).rejects.toThrow('credentials-invalid');
    await service.login('Morgana', 'a different passphrase', true);
    expect(new LocalAccountService(storage).activeNickname).toBe('Morgana');
    service.deleteAccount();
    expect(service.account).toBeNull();
    expect(new LocalAccountService(storage).activeNickname).toBeNull();
  });

  it('keeps multiple local accounts under separate password verifiers', async () => {
    await service.register('Morgana', 'a long test passphrase');
    service.signOut();
    await service.register('Selene', 'another long passphrase');
    service.signOut();
    await service.login('Morgana', 'a long test passphrase');
    expect(service.activeNickname).toBe('Morgana');
    await expect(service.login('Selene', 'a long test passphrase')).rejects.toThrow('credentials-invalid');
  });

  it('defaults to standard, persists the experience mode per account, and preserves other account data', async () => {
    await service.register('Morgana', 'a long test passphrase');
    expect(service.experienceMode).toBe('standard');
    expect(service.hasExperienceModePreference).toBe(false);

    service.updateProfileDraft({ zodiacId: 'zodiac-libra', imageRef: 'image-ref-1' });
    service.setExperienceMode('advanced');
    expect(service.experienceMode).toBe('advanced');
    expect(service.hasExperienceModePreference).toBe(true);
    expect(service.profileDraft).toEqual({ zodiacId: 'zodiac-libra', imageRef: 'image-ref-1' });

    service.signOut();
    await service.register('Selene', 'another long passphrase');
    expect(service.experienceMode).toBe('standard');
    expect(service.hasExperienceModePreference).toBe(false);

    service.signOut();
    await service.login('Morgana', 'a long test passphrase');
    expect(service.experienceMode).toBe('advanced');
    expect(service.profileDraft?.imageRef).toBe('image-ref-1');

    const restored = new LocalAccountService(storage);
    expect(restored.experienceMode).toBe('advanced');
    restored.setExperienceMode('standard');
    expect(new LocalAccountService(storage).experienceMode).toBe('standard');
  });

  it('keeps an existing account without a saved mode on the standard default', async () => {
    await service.register('Existing', 'a long test passphrase');
    service.signOut();
    const existing = new LocalAccountService(storage);
    await existing.login('Existing', 'a long test passphrase');

    expect(existing.experienceMode).toBe('standard');
    expect(existing.hasExperienceModePreference).toBe(false);
    const record = (storage.get<{ accounts: Array<Record<string, unknown>> }>('amandoka-magicka.local-account')?.accounts ?? [])[0];
    expect(record).not.toHaveProperty('experienceMode');
  });

  it('keeps an unfinished profile draft across logout and a later login', async () => {
    await service.register('Morgana', 'a long test passphrase');
    service.updateProfileDraft({ zodiacId: 'zodiac-libra', arcanaId: null, imageRef: 'image-ref-1' });
    service.signOut();
    await service.login('Morgana', 'a long test passphrase');
    expect(service.profileDraft).toEqual({ zodiacId: 'zodiac-libra', arcanaId: null, imageRef: 'image-ref-1' });
    service.clearProfileDraft();
    expect(service.profileDraft).toBeUndefined();
  });

  it('rolls back a new account and reports a session persistence failure', async () => {
    const originalSet = storage.set.bind(storage);
    vi.spyOn(storage, 'set').mockImplementation((key, payload) => {
      if (key === 'amandoka-magicka.local-account-session') throw new Error('storage unavailable');
      originalSet(key, payload);
    });

    await expect(service.register('Morgana', 'a long test passphrase')).rejects.toThrow('persistence-error');
    expect(storage.get('amandoka-magicka.local-account')).toBeNull();
    expect(service.activeNickname).toBeNull();
  });

  it.each([
    ['malformed JSON', '{broken', 'account-data-invalid'],
    ['future envelope', JSON.stringify({ schemaVersion: 99, payload: { accounts: [] } }), 'account-data-incompatible'],
    ['invalid account shape', JSON.stringify({ schemaVersion: 1, payload: { accounts: [{ nickname: 'Morgana' }] } }), 'account-data-invalid'],
  ])('preserves %s and refuses registration over it', async (_label, raw, code) => {
    localStorage.setItem('amandoka-magicka.local-account', raw);
    await expect(service.register('Selene', 'another long passphrase')).rejects.toThrow(code);
    expect(localStorage.getItem('amandoka-magicka.local-account')).toBe(raw);
    expect(service.signedIn).toBe(false);
  });

  it('reports unavailable local storage without treating it as an empty account catalog', async () => {
    const original = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === 'amandoka-magicka.local-account') throw new Error('storage unavailable');
      return original.call(this, key);
    });
    await expect(service.register('Selene', 'another long passphrase')).rejects.toThrow('account-storage-unavailable');
    expect(service.signedIn).toBe(false);
    vi.restoreAllMocks();
  });

  it('does not activate a new account when writing the account catalog fails', async () => {
    const originalSet = storage.set.bind(storage);
    vi.spyOn(storage, 'set').mockImplementation((key, payload) => {
      if (key === 'amandoka-magicka.local-account') throw new Error('storage unavailable');
      originalSet(key, payload);
    });
    await expect(service.register('Selene', 'another long passphrase')).rejects.toThrow('persistence-error');
    expect(service.signedIn).toBe(false);
    expect(storage.inspect('amandoka-magicka.local-account')).toEqual({ status: 'missing' });
    vi.restoreAllMocks();
  });

  it('keeps a signed-in session active when logout cannot persist the session removal', async () => {
    await service.register('Morgana', 'a long test passphrase');
    const originalRemove = storage.remove.bind(storage);
    vi.spyOn(storage, 'remove').mockImplementation((key) => {
      if (key === 'amandoka-magicka.local-account-session') throw new Error('storage unavailable');
      originalRemove(key);
    });
    expect(() => service.signOut()).toThrow('session-persistence-error');
    expect(service.signedIn).toBe(true);
    expect(service.activeNickname).toBe('Morgana');
    vi.restoreAllMocks();
  });

  it('starts safely and preserves corrupted account data when restoring a stale session', () => {
    localStorage.setItem('amandoka-magicka.local-account', '{broken');
    storage.set('amandoka-magicka.local-account-session', { active: true, nickname: 'Morgana' });
    const restored = new LocalAccountService(storage);
    expect(restored.signedIn).toBe(false);
    expect(localStorage.getItem('amandoka-magicka.local-account')).toBe('{broken');
    vi.restoreAllMocks();
  });
});
