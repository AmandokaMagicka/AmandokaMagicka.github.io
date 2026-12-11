import { LocalStorageService } from '../storage/local-storage.service';
import { LocalProfileService } from './local-profile.service';
import { LocalAccountService } from './local-account.service';

describe('LocalProfileService', () => {
  let service: LocalProfileService;
  let storage: LocalStorageService;

  beforeEach(() => {
    localStorage.clear();
    storage = new LocalStorageService();
    service = new LocalProfileService(storage);
  });

  it('creates and restores a profile while preserving its creation date on edits', () => {
    const created = service.save('  Morgana  ', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    expect(created.username).toBe('Morgana');
    expect(created.createdAt).toMatch(/^\d{4}-/);

    const restored = new LocalProfileService(storage).profile;
    expect(restored).toEqual(created);
    expect(service.save('Morgana Vale', 'neutral', undefined, { zodiacId: 'zodiac-leo' }).createdAt).toBe(created.createdAt);
  });

  it('updates, repositions, and removes only the avatar photo while preserving profile identity', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo', arcanaId: 'arcana-sun' });
    const withPhoto = service.updateAvatarPhoto('image-avatar-1', '82% 24%');
    expect(withPhoto).toMatchObject({ username: original.username, zodiacId: original.zodiacId, arcanaId: original.arcanaId, avatarSource: 'custom', customImageRef: 'image-avatar-1', avatarPosition: '82% 24%' });
    expect(service.updateAvatarPhoto('image-avatar-1', '30% 70%', false)?.avatarPosition).toBe('30% 70%');
    expect(service.updateAvatarPhoto(null, '50% 50%')).toMatchObject({ avatar: 'neutral', avatarSource: 'preset', avatarPosition: '50% 50%' });
    expect(service.profile?.customImageRef).toBeUndefined();
    expect(service.profile?.coverImageRef).toBe(original.coverImageRef);
  });

  it('updates nickname or description independently and preserves unrelated profile data', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo', arcanaId: 'arcana-sun' });
    const renamed = service.updateDetails({ username: 'Morgana Vale' });
    expect(renamed).toMatchObject({ username: 'Morgana Vale', zodiacId: original.zodiacId, arcanaId: original.arcanaId, createdAt: original.createdAt });
    expect(service.updateDetails({ description: 'Uma nova jornada.' })).toMatchObject({ username: 'Morgana Vale', description: 'Uma nova jornada.', zodiacId: original.zodiacId, arcanaId: original.arcanaId });
  });

  it('rejects reserved nicknames and oversized descriptions without changing stored details', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    expect(service.updateDetails({ username: 'Amandoka' })).toBeNull();
    expect(service.updateDetails({ description: 'x'.repeat(281) })).toBeNull();
    expect(service.profile).toEqual(original);
  });

  it('requires an active profile session before updating profile details', () => {
    service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    service.deactivate();
    expect(service.updateDetails({ description: 'Unauthorized edit' })).toBeNull();
    expect(service.profile?.description).toBeUndefined();
  });

  it('keeps existing details when profile storage fails', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    const originalSet = storage.set.bind(storage);
    vi.spyOn(storage, 'set').mockImplementation((key, payload) => {
      if (key === 'amandoka-magicka.local-profile') throw new Error('storage unavailable');
      originalSet(key, payload);
    });
    expect(service.updateDetails({ description: 'Não deve persistir.' })).toBeNull();
    expect(service.profile).toEqual(original);
  });

  it('updates, repositions, and removes the cover without changing the avatar or symbols', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo', arcanaId: 'arcana-sun' });
    expect(service.updateCoverPhoto('image-cover-1', '15% 60%')).toMatchObject({ coverImageRef: 'image-cover-1', coverPosition: '15% 60%', zodiacId: original.zodiacId, arcanaId: original.arcanaId });
    expect(service.updateCoverPhoto('image-cover-1', '65% 10%', false)?.coverPosition).toBe('65% 10%');
    expect(service.updateCoverPhoto(null, '50% 50%')).toMatchObject({ coverImageRef: null, coverPosition: '50% 50%', avatar: original.avatar });
  });

  it('rejects out-of-range photo positions without changing persisted data', () => {
    const original = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    expect(service.updateAvatarPhoto('image-avatar-1', '101% 50%')).toBeNull();
    expect(service.updateCoverPhoto('image-cover-1', '-1% 50%')).toBeNull();
    expect(service.profile).toEqual(original);
  });

  it('restores an active local session across reloads and keeps a saved profile inactive after logout', () => {
    const saved = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    expect(new LocalProfileService(storage).activeProfile).toEqual(saved);

    service.deactivate();
    const reloadedAfterLogout = new LocalProfileService(storage);
    expect(reloadedAfterLogout.profile).toEqual(saved);
    expect(reloadedAfterLogout.activeProfile).toBeNull();

    expect(reloadedAfterLogout.activate()).toEqual(saved);
    expect(new LocalProfileService(storage).activeProfile).toEqual(saved);
  });

  it('rejects invalid values and removes the profile on deletion', () => {
    expect(() => service.save('A', 'moon')).toThrow('Perfil inválido.');
    service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    service.delete();
    expect(service.profile).toBeNull();
  });

  it('preserves malformed profile data and refuses to overwrite it during recovery', () => {
    localStorage.setItem('amandoka-magicka.local-profile', '{broken');
    expect(service.profile).toBeNull();
    expect(localStorage.getItem('amandoka-magicka.local-profile')).toBe('{broken');
    expect(() => service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' })).toThrow('profile-data-invalid');
    expect(localStorage.getItem('amandoka-magicka.local-profile')).toBe('{broken');
  });

  it('does not treat inaccessible profile storage as an empty profile', () => {
    const original = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === 'amandoka-magicka.local-profile') throw new Error('storage unavailable');
      return original.call(this, key);
    });
    expect(service.profile).toBeNull();
    expect(() => service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' })).toThrow('profile-storage-unavailable');
    vi.restoreAllMocks();
  });

  it('requires a valid explicit zodiac before profile finalization', () => {
    expect(() => service.save('Morgana', 'neutral')).toThrow('Perfil inválido.');
    expect(() => service.save('Morgana', 'neutral', undefined, { zodiacId: 'arcana-sun' })).toThrow('Perfil inválido.');
    expect(() => service.save('Morgana', 'zodiac-aries', undefined, { zodiacId: 'zodiac-aries' })).toThrow('Perfil inválido.');
    expect(service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-aries' }).zodiacId).toBe('zodiac-aries');
  });

  it('migrates existing legacy data without granting the reserved creator identity', () => {
    const legacy = { username: 'Amandoka', avatar: 'moon', createdAt: '2025-04-03T12:00:00.000Z' };
    storage.set('amandoka-magicka.local-profile', legacy);

    const migrated = service.profile;
    expect(migrated).toMatchObject({
      ...legacy,
      profileVersion: 2,
      avatarSource: 'preset',
      creatorIdentity: null,
    });
    expect(storage.get('amandoka-magicka.local-profile')).toEqual(migrated);

    expect(() => service.save('Amandoka', 'moon', undefined, { zodiacId: 'zodiac-leo' })).toThrow('Perfil inválido.');
    expect(service.profile?.createdAt).toBe(legacy.createdAt);
    expect(service.profile?.creatorIdentity).toBeNull();
    expect(service.profile?.avatar).toBe('moon');
  });

  it('does not grant the creator identity to a new profile or a legacy nickname imitation', () => {
    expect(() => service.save('Amandoka', 'moon')).toThrow('Perfil inválido.');

    expect(service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' }).creatorIdentity).toBeNull();
    service.delete();

    storage.set('amandoka-magicka.local-profile', {
      username: 'Amandoka Silva', avatar: 'moon', createdAt: '2025-04-03T12:00:00.000Z',
    });
    expect(service.profile).toBeNull();
  });

  it('migrates a recognized symbolic avatar into its optional identity field without replacing the avatar', () => {
    storage.set('amandoka-magicka.local-profile', {
      username: 'Morgana', avatar: 'zodiac-leo', createdAt: '2025-04-03T12:00:00.000Z',
      profileVersion: 2, avatarSource: 'preset', creatorIdentity: null,
    });
    expect(service.profile).toMatchObject({ avatar: 'zodiac-leo', zodiacId: 'zodiac-leo' });
  });

  it('stores profiles per signed-in local account', async () => {
    const accounts = new LocalAccountService(storage);
    const profiles = new LocalProfileService(storage, accounts);
    await accounts.register('Morgana', 'a long test passphrase');
    const morgana = profiles.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    accounts.signOut();

    await accounts.register('Selene', 'another long passphrase');
    expect(profiles.profile).toBeNull();
    const selene = profiles.save('Selene', 'neutral', undefined, { zodiacId: 'zodiac-pisces' });

    accounts.signOut();
    await accounts.login('Morgana', 'a long test passphrase');
    expect(profiles.profile).toEqual(morgana);
    expect(profiles.profile).not.toEqual(selene);
  });
});
