import { InjectionToken } from '@angular/core';

export interface ExclusiveDataLockProvider {
  readonly supportsCrossContext: boolean;
  request<T>(name: string, task: () => T | Promise<T>): Promise<T>;
}

const localQueues = new Map<string, Promise<unknown>>();

/** Origin-wide serialization for explicit local-storage migrations across tabs/workers. */
export const EXCLUSIVE_DATA_LOCK_PROVIDER = new InjectionToken<ExclusiveDataLockProvider>(
  'EXCLUSIVE_DATA_LOCK_PROVIDER',
  { factory: () => {
    let lockManager: LockManager | undefined;
    try { lockManager = typeof navigator === 'undefined' ? undefined : navigator.locks; } catch { lockManager = undefined; }
    return {
      supportsCrossContext: !!lockManager,
      request: <T>(name: string, task: () => T | Promise<T>): Promise<T> => {
        if (lockManager) return lockManager.request(name, { mode: 'exclusive' }, () => task());
        const previous = localQueues.get(name) ?? Promise.resolve();
        const current = previous.catch(() => undefined).then(task);
        localQueues.set(name, current);
        return current.finally(() => { if (localQueues.get(name) === current) localQueues.delete(name); });
      },
    };
  } },
);
