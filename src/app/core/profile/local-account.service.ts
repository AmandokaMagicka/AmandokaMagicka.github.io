import { Injectable, signal } from '@angular/core';
import { LocalStorageService } from '../storage/local-storage.service';
import { normalizeNickname, validateNickname } from './reserved-nickname';

interface LocalAccount {
  nickname: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  profileDraft?: { imageRef?: string | null; coverImageRef?: string | null; zodiacId?: string | null; arcanaId?: string | null };
  experienceMode?: PlayerExperienceMode;
}

export type PlayerExperienceMode = 'standard' | 'advanced';

interface AccountStore { accounts: LocalAccount[]; }
const ACCOUNT_KEY = 'amandoka-magicka.local-account';
const SESSION_KEY = 'amandoka-magicka.local-account-session';
const ITERATIONS = 210_000;

@Injectable({ providedIn: 'root' })
export class LocalAccountService {
  private readonly current = signal<string | null>(null);
  private readonly accountRevision = signal(0);
  private readonly sessionListeners = new Set<(nickname: string | null) => void>();

  constructor(private readonly storage: LocalStorageService) {
    const session = storage.get<{ active: boolean; nickname: string }>(SESSION_KEY);
    let account: LocalAccount | null = null;
    try { account = session?.nickname ? this.findAccount(session.nickname) : null; }
    catch { /* Keep the damaged account record for recovery; do not block app startup. */ }
    this.current.set(session?.active && account ? account.nickname : null);
    if (!this.current()) { try { storage.remove(SESSION_KEY); } catch { /* Session cleanup is best effort. */ } }
    if (typeof window !== 'undefined') window.addEventListener('storage', this.onStorage);
  }

  get account(): LocalAccount | null {
    try { return this.current() ? this.findAccount(this.current()!) : null; }
    catch { return null; }
  }
  get activeNickname(): string | null { return this.current(); }
  get signedIn(): boolean { return this.current() !== null; }
  get profileDraft(): LocalAccount['profileDraft'] { this.accountRevision(); return this.account?.profileDraft ?? undefined; }
  get experienceMode(): PlayerExperienceMode { this.accountRevision(); return this.account?.experienceMode === 'advanced' ? 'advanced' : 'standard'; }
  get hasExperienceModePreference(): boolean {
    this.accountRevision();
    const mode = this.account?.experienceMode;
    return mode === 'standard' || mode === 'advanced';
  }
  isNicknameTaken(nickname: string): boolean { try { return this.findAccount(nickname) !== null; } catch { return false; } }
  onSessionChange(listener: (nickname: string | null) => void): () => void { this.sessionListeners.add(listener); return () => this.sessionListeners.delete(listener); }
  private notifySession(): void { for (const listener of this.sessionListeners) listener(this.activeNickname); }
  private readonly onStorage = (event: StorageEvent): void => {
    if (event.key !== SESSION_KEY) return;
    const session = event.newValue ? safeSession(event.newValue) : null;
    let account: LocalAccount | null = null;
    try { account = session?.nickname ? this.findAccount(session.nickname) : null; }
    catch { /* Ignore an unreadable cross-tab account catalog without discarding its data. */ }
    this.current.set(session?.active && account ? account.nickname : null);
    this.notifySession();
  };

  updateProfileDraft(changes: NonNullable<LocalAccount['profileDraft']>): void {
    const account = this.account;
    if (this.current() && account) this.replaceAccount({ ...account, profileDraft: { ...account.profileDraft, ...changes } });
  }

  clearProfileDraft(): void {
    const account = this.account;
    if (!account) return;
    const updated = { ...account };
    delete updated.profileDraft;
    this.replaceAccount(updated);
  }

  setExperienceMode(mode: PlayerExperienceMode): void {
    if (mode !== 'standard' && mode !== 'advanced') throw new Error('experience-mode-invalid');
    const account = this.account;
    if (!this.current() || !account) throw new Error('not-signed-in');
    this.replaceAccount({ ...account, experienceMode: mode });
  }

  async register(nickname: string, password: string, keepConnected = true): Promise<void> {
    if (!validateNickname(nickname).valid) throw new Error('nickname-invalid');
    if (this.findAccount(nickname)) throw new Error('account-exists');
    if (!passwordValid(password)) throw new Error('password-invalid');
    if (!globalThis.crypto?.subtle || !globalThis.crypto.getRandomValues) throw new Error('crypto-unavailable');
    let salt: Uint8Array;
    let passwordHash: string;
    try {
      salt = crypto.getRandomValues(new Uint8Array(16));
      passwordHash = await this.derive(password, salt);
    } catch { throw new Error('crypto-unavailable'); }
    const store = this.accountStore;
    store.accounts.push({ nickname: nickname.trim(), salt: encode(salt), passwordHash, createdAt: new Date().toISOString() });
    try { this.storage.set(ACCOUNT_KEY, store); }
    catch { throw new Error('persistence-error'); }
    try { this.signIn(nickname.trim(), keepConnected); }
    catch (error) {
      const rollback = this.accountStore;
      rollback.accounts = rollback.accounts.filter((account) => normalizeNickname(account.nickname) !== normalizeNickname(nickname));
      try {
        if (rollback.accounts.length) this.storage.set(ACCOUNT_KEY, rollback);
        else this.storage.remove(ACCOUNT_KEY);
      } catch { /* Keep the original persistence error. */ }
      throw error;
    }
  }

  async login(nickname: string, password: string, keepConnected = true): Promise<void> {
    const account = this.findAccount(nickname);
    if (!account) throw new Error('credentials-invalid');
    const actual = await this.derive(password, decode(account.salt));
    if (!constantTimeEqual(actual, account.passwordHash)) throw new Error('credentials-invalid');
    this.signIn(account.nickname, keepConnected);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const account = this.account;
    if (!this.current() || !account) throw new Error('not-signed-in');
    if (!passwordValid(newPassword)) throw new Error('password-invalid');
    const actual = await this.derive(currentPassword, decode(account.salt));
    if (!constantTimeEqual(actual, account.passwordHash)) throw new Error('credentials-invalid');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    this.replaceAccount({ ...account, salt: encode(salt), passwordHash: await this.derive(newPassword, salt) });
  }

  signOut(): void {
    try { this.storage.remove(SESSION_KEY); }
    catch { throw new Error('session-persistence-error'); }
    this.current.set(null);
    this.notifySession();
  }

  deleteAccount(): void {
    const deleting = this.current();
    this.signOut();
    if (!deleting) return;
    const store = this.accountStore;
    store.accounts = store.accounts.filter((account) => normalizeNickname(account.nickname) !== normalizeNickname(deleting));
    if (store.accounts.length) this.storage.set(ACCOUNT_KEY, store);
    else this.storage.remove(ACCOUNT_KEY);
  }

  private signIn(nickname: string, remember: boolean): void {
    try {
      if (remember) this.storage.set(SESSION_KEY, { active: true, nickname });
      else this.storage.remove(SESSION_KEY);
    } catch { throw new Error('persistence-error'); }
    this.current.set(nickname);
    this.notifySession();
  }

  private get accountStore(): AccountStore {
    const inspected = this.storage.inspect<unknown>(ACCOUNT_KEY);
    if (inspected.status === 'missing') return { accounts: [] };
    if (inspected.status === 'unavailable') throw new Error('account-storage-unavailable');
    if (inspected.status === 'invalid') throw new Error('account-data-invalid');
    if (inspected.status === 'incompatible') throw new Error('account-data-incompatible');
    if (!isAccountStore(inspected.payload)) throw new Error('account-data-invalid');
    return inspected.payload;
  }

  private findAccount(nickname: string): LocalAccount | null {
    return this.accountStore.accounts.find((account) => normalizeNickname(account.nickname) === normalizeNickname(nickname)) ?? null;
  }

  private replaceAccount(updated: LocalAccount): void {
    const store = this.accountStore;
    store.accounts = store.accounts.map((account) => normalizeNickname(account.nickname) === normalizeNickname(updated.nickname) ? updated : account);
    this.storage.set(ACCOUNT_KEY, store);
    this.accountRevision.update((value) => value + 1);
  }

  private async derive(password: string, salt: Uint8Array): Promise<string> {
    if (!globalThis.crypto?.subtle) throw new Error('crypto-unavailable');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations: ITERATIONS }, key, 256);
    return encode(new Uint8Array(bits));
  }
}

function passwordValid(value: string): boolean { return value.length >= 10 && value.length <= 128; }
function encode(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)); }
function decode(value: string): Uint8Array { return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)); }
function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}
function isAccount(value: unknown): value is LocalAccount {
  if (typeof value !== 'object' || value === null || !('nickname' in value) || typeof value.nickname !== 'string' || !value.nickname.trim()
    || !('salt' in value) || typeof value.salt !== 'string' || !isBase64(value.salt)
    || !('passwordHash' in value) || typeof value.passwordHash !== 'string' || !isBase64(value.passwordHash)
    || !('createdAt' in value) || typeof value.createdAt !== 'string' || Number.isNaN(Date.parse(value.createdAt))) return false;
  if (!('profileDraft' in value) || value.profileDraft === undefined) return true;
  const draft = value.profileDraft;
  return typeof draft === 'object' && draft !== null && !Array.isArray(draft)
    && ['imageRef', 'coverImageRef', 'zodiacId', 'arcanaId'].every((key) => !(key in draft) || typeof draft[key as keyof typeof draft] === 'string' || draft[key as keyof typeof draft] === null);
}
function isAccountStore(value: unknown): value is AccountStore {
  return typeof value === 'object' && value !== null && 'accounts' in value && Array.isArray(value.accounts) && value.accounts.every(isAccount);
}
function safeSession(raw: string): { active: boolean; nickname: string } | null {
  try { const value = JSON.parse(raw) as unknown; return typeof value === 'object' && value !== null && 'active' in value && value.active === true && 'nickname' in value && typeof value.nickname === 'string' ? value as { active: boolean; nickname: string } : null; }
  catch { return null; }
}
function isBase64(value: string): boolean { return value.length > 0 && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value); }
