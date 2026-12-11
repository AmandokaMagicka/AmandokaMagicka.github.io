import { Inject, Injectable, Optional, signal } from '@angular/core';
import { LocalStorageService } from '../storage/local-storage.service';
import { LocalProfile, ProfileImageSelection, validateProfile } from './local-profile';
import { PROFILE_AVATAR_CATALOG } from './profile-avatars';
import { LocalAccountService } from './local-account.service';
import { isReservedCreatorNickname, normalizeNickname, validateNickname } from './reserved-nickname';

const PROFILE_STORAGE_KEY = 'amandoka-magicka.local-profile';
const PROFILE_SESSION_KEY = 'amandoka-magicka.local-profile-session';

@Injectable({ providedIn: 'root' })
export class LocalProfileService {
  readonly revision = signal(0);
  private active = false;
  constructor(private readonly storage: LocalStorageService, @Optional() @Inject(LocalAccountService) private readonly accounts: LocalAccountService | null = null) {
    let sessionActive = false;
    try { sessionActive = storage.get<boolean>(this.profileSessionKey()) === true; } catch { /* Storage can be restricted by the browser. */ }
    this.active = sessionActive && this.profile !== null;
    if (!this.active) { try { storage.remove(this.profileSessionKey()); } catch { /* Session cleanup is best effort. */ } }
  }

  get activeProfile(): LocalProfile | null { this.revision(); return this.active ? this.profile : null; }
  activate(): LocalProfile | null {
    this.active = this.profile !== null;
    if (this.active) this.storage.set(this.profileSessionKey(), true);
    this.revision.update((value) => value + 1);
    return this.activeProfile;
  }
  deactivate(): void {
    this.active = false;
    try { this.storage.remove(this.profileSessionKey()); } catch { /* Keep the in-memory profile inactive if storage is restricted. */ }
    try { this.storage.remove(PROFILE_SESSION_KEY); } catch { /* Legacy session cleanup is best effort. */ }
    this.revision.update((value) => value + 1);
  }

  get profile(): LocalProfile | null {
    const key = this.profileStorageKey();
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status !== 'valid') return null;
    const stored = inspected.payload;
    if (!stored) return null;
    if (this.isProfile(stored)) {
      const migrated = this.migrateSymbolicAvatar(stored);
      if (migrated !== stored) this.storage.set(key, migrated);
      return migrated;
    }

    const migrated = this.migrateLegacyProfile(stored);
    if (!migrated) return null;
    const withSymbols = this.migrateSymbolicAvatar(migrated);
    this.storage.set(key, withSymbols);
    return withSymbols;
  }

  save(username: string, avatar: string, image: ProfileImageSelection = { source: 'preset' }, identity: { zodiacId: string | null; arcanaId?: string | null } = { zodiacId: this.profile?.zodiacId ?? null, arcanaId: this.profile?.arcanaId ?? null }): LocalProfile {
    const current = this.profile;
    const existing = this.storage.inspect<unknown>(this.profileStorageKey());
    if (existing.status === 'unavailable') throw new Error('profile-storage-unavailable');
    if (existing.status === 'invalid' || existing.status === 'incompatible'
      || (existing.status === 'valid' && existing.payload != null && !current && !this.migrateLegacyProfile(existing.payload))) {
      throw new Error(existing.status === 'incompatible' ? 'profile-data-incompatible' : 'profile-data-invalid');
    }
    const errors = validateProfile(username, avatar, {
      allowReservedNickname: false,
      imageSelection: image,
      zodiacId: identity.zodiacId,
      requireZodiac: true,
      allowLegacyAvatar: avatar === current?.avatar || avatar === 'neutral',
    });
    if (Object.keys(errors).length > 0) throw new Error('Perfil inválido.');

    const profile: LocalProfile = {
      username: username.trim(),
      avatar,
      createdAt: current?.createdAt ?? new Date().toISOString(),
      profileVersion: 2,
      avatarSource: image.source,
      ...(image.source === 'custom' ? { customImageRef: image.imageRef } : {}),
      creatorIdentity: current?.creatorIdentity ?? null,
      zodiacId: identity.zodiacId,
      arcanaId: identity.arcanaId ?? null,
      coverImageRef: current?.coverImageRef ?? null,
    };
    this.storage.set(this.profileStorageKey(), profile);
    this.active = true;
    this.storage.set(this.profileSessionKey(), true);
    this.revision.update((value) => value + 1);
    return profile;
  }

  delete(): void {
    this.active = false;
    this.storage.remove(this.profileSessionKey());
    this.storage.remove(this.profileStorageKey());
    this.revision.update((value) => value + 1);
  }

  updateImage(avatar: string, image: ProfileImageSelection): LocalProfile | null {
    const current = this.profile;
    if (!current || Object.keys(validateProfile(current.username, avatar, { imageSelection: image, allowLegacyAvatar: false })).length) return null;
    const updated: LocalProfile = {
      ...current,
      avatar,
      avatarSource: image.source,
      ...(image.source === 'custom' ? { customImageRef: image.imageRef } : { customImageRef: undefined }),
    };
    if (image.source === 'preset') delete updated.customImageRef;
    this.storage.set(this.profileStorageKey(), updated);
    this.revision.update((value) => value + 1);
    return updated;
  }

  updateAvatarPhoto(imageRef: string | null, position: string, replace = true): LocalProfile | null {
    const current = this.profile;
    if (!current || !isPhotoPosition(position)) return null;
    const updated: LocalProfile = { ...current, avatarPosition: position };
    if (replace) {
      updated.avatar = 'neutral';
      updated.avatarSource = imageRef ? 'custom' : 'preset';
      if (imageRef) updated.customImageRef = imageRef;
      else delete updated.customImageRef;
      if (!imageRef) updated.avatarPosition = '50% 50%';
    }
    try { this.storage.set(this.profileStorageKey(), updated); }
    catch { return null; }
    this.revision.update((value) => value + 1);
    return updated;
  }

  updateCoverPhoto(imageRef: string | null, position: string, replace = true): LocalProfile | null {
    const current = this.profile;
    if (!current || !isPhotoPosition(position)) return null;
    const updated: LocalProfile = {
      ...current,
      coverImageRef: replace ? imageRef : current.coverImageRef ?? null,
      coverPosition: replace && !imageRef ? '50% 50%' : position,
    };
    try { this.storage.set(this.profileStorageKey(), updated); }
    catch { return null; }
    this.revision.update((value) => value + 1);
    return updated;
  }

  updatePersonalization(changes: Pick<LocalProfile, 'zodiacId' | 'arcanaId' | 'coverImageRef'>): LocalProfile | null {
    const current = this.profile;
    if (!current) return null;
    if (changes.zodiacId !== undefined && changes.zodiacId !== current.zodiacId
      && !/^zodiac-(aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)$/.test(changes.zodiacId ?? '')) return null;
    const updated: LocalProfile = { ...current, ...changes, profileVersion: 2 };
    try { this.storage.set(this.profileStorageKey(), updated); }
    catch { return null; }
    this.revision.update((value) => value + 1);
    return updated;
  }

  updateDetails(changes: Partial<Pick<LocalProfile, 'username' | 'description'>>): LocalProfile | null {
    const current = this.profile;
    if (!this.active || !current || Object.keys(changes).length === 0) return null;
    if (changes.username !== undefined) {
      const allowReservedCreator = current.creatorIdentity === 'creator'
        && normalizeNickname(changes.username) === normalizeNickname(current.username);
      if (!validateNickname(changes.username, { allowReservedCreator }).valid) return null;
    }
    if (changes.description !== undefined
      && (typeof changes.description !== 'string' || [...changes.description].length > 280)) return null;
    const updated: LocalProfile = { ...current, ...changes };
    try { this.storage.set(this.profileStorageKey(), updated); }
    catch { return null; }
    this.revision.update((value) => value + 1);
    return updated;
  }

  private isProfile(value: unknown): value is LocalProfile {
    if (!this.isRecord(value)) return false;
    if (value['profileVersion'] !== 2 || !['preset', 'custom'].includes(value['avatarSource'] as string)
      || (value['creatorIdentity'] != null && value['creatorIdentity'] !== 'creator')) return false;
    if (value['avatarSource'] === 'custom' && (typeof value['customImageRef'] !== 'string' || !value['customImageRef'].trim())) return false;
    if (value['avatarSource'] === 'preset' && value['customImageRef'] !== undefined) return false;
    return this.validLegacyFields(value);
  }

  private migrateLegacyProfile(value: unknown): LocalProfile | null {
    if (!this.isRecord(value) || 'profileVersion' in value || !this.validLegacyFields(value)) return null;
    const migrated: LocalProfile = {
      ...value,
      profileVersion: 2,
      avatarSource: 'preset',
      creatorIdentity: null,
    } as LocalProfile;
    return migrated;
  }

  private migrateSymbolicAvatar(profile: LocalProfile): LocalProfile {
    const avatar = PROFILE_AVATAR_CATALOG.find((item) => item.id === profile.avatar);
    if (!avatar) return profile;
    if (avatar.id.startsWith('zodiac-') && profile.zodiacId === undefined) return { ...profile, zodiacId: avatar.id };
    if (avatar.id.startsWith('arcana-') && profile.arcanaId === undefined) return { ...profile, arcanaId: avatar.id };
    return profile;
  }

  private validLegacyFields(value: Record<string, unknown>): boolean {
    return typeof value['username'] === 'string'
      && typeof value['avatar'] === 'string'
      && typeof value['createdAt'] === 'string'
      && Object.keys(validateProfile(value['username'], value['avatar'], { allowLegacyAvatar: true, allowReservedNickname: value['username'].trim() === 'Amandoka' })).length === 0
      && !Number.isNaN(Date.parse(value['createdAt']));
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private profileStorageKey(): string {
    const nickname = this.accounts?.activeNickname;
    return nickname ? PROFILE_STORAGE_KEY + '.' + normalizeNickname(nickname) : PROFILE_STORAGE_KEY;
  }

  private profileSessionKey(): string {
    const nickname = this.accounts?.activeNickname;
    return nickname ? PROFILE_SESSION_KEY + '.' + normalizeNickname(nickname) : PROFILE_SESSION_KEY;
  }

}

function isPhotoPosition(value: string): boolean {
  return /^(100|[1-9]?\d)%\s+(100|[1-9]?\d)%$/.test(value);
}
