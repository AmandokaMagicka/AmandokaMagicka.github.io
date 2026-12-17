import { normalizeNickname } from './reserved-nickname';

export interface LocalAccountIdentity {
  nickname: string;
  createdAt: string;
}

/** Existing account key namespace used by local character and V02 content records. */
export function localAccountScope(account: LocalAccountIdentity | null | undefined): string | null {
  return account
    ? `${encodeURIComponent(normalizeNickname(account.nickname))}.${encodeURIComponent(account.createdAt)}`
    : null;
}
