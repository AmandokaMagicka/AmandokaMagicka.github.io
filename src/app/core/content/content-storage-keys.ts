import { localAccountScope } from '../profile/local-account-scope';

export interface LocalContentAccountIdentity {
  nickname: string;
  createdAt: string;
}

/** Shared account scope for V02 content sidecars, matching the existing local-account contract. */
export function contentAccountScope(account: LocalContentAccountIdentity | null | undefined): string | null {
  return localAccountScope(account);
}

export function activeContentSelectionStorageKey(scope: string): string {
  return `amandoka-magicka.active-content-selection.${scope}`;
}

export function contentUsageBindingsStorageKey(scope: string): string {
  return `amandoka-magicka.content-usage-bindings.${scope}`;
}
