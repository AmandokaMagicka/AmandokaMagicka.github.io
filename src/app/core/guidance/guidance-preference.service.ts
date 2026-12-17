import { Injectable, inject } from '@angular/core';
import { LocalAccountService } from '../profile/local-account.service';
import { localAccountScope } from '../profile/local-account-scope';
import { LocalStorageService } from '../storage/local-storage.service';

const GUIDANCE_KEY = 'amandoka-magicka.contextual-guidance.v1';

export type GuidancePreferenceRead =
  | { status: 'available'; dismissed: boolean }
  | { status: 'unavailable' | 'preserved' };

export type GuidancePreferenceWrite = 'saved' | 'unavailable' | 'preserved';

@Injectable({ providedIn: 'root' })
export class GuidancePreferenceService {
  private readonly accounts = inject(LocalAccountService);
  private readonly storage = inject(LocalStorageService);

  read(topicId: string): GuidancePreferenceRead {
    const key = this.key(topicId);
    if (!key) return { status: 'unavailable' };
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'missing') return { status: 'available', dismissed: false };
    if (inspected.status !== 'valid') return { status: inspected.status === 'unavailable' ? 'unavailable' : 'preserved' };
    return typeof inspected.payload === 'boolean'
      ? { status: 'available', dismissed: inspected.payload }
      : { status: 'preserved' };
  }

  setDismissed(topicId: string, dismissed: boolean): GuidancePreferenceWrite {
    const key = this.key(topicId);
    if (!key) return 'unavailable';
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') return 'unavailable';
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') return 'preserved';
    if (inspected.status === 'valid' && typeof inspected.payload !== 'boolean') return 'preserved';
    try {
      this.storage.set(key, dismissed);
      return 'saved';
    } catch {
      return 'unavailable';
    }
  }

  private key(topicId: string): string | null {
    const scope = localAccountScope(this.accounts.account);
    return scope && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(topicId)
      ? `${GUIDANCE_KEY}.${scope}.${encodeURIComponent(topicId)}`
      : null;
  }
}
