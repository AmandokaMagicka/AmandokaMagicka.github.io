let migrationAttemptCounter = 0;

/** Generates a safe per-attempt suffix; the preview keeps it stable across retries. */
export function migrationAttemptId(): string {
  const randomPart = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '')
    : Math.random().toString(36).slice(2, 14);
  return `${Date.now().toString(36)}-${(++migrationAttemptCounter).toString(36)}-${randomPart}`;
}
