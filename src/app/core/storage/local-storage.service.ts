import { Injectable } from '@angular/core';

const STORAGE_SCHEMA_VERSION = 1;

interface StorageEnvelope<T> {
  schemaVersion: number;
  payload: T;
}

export type StorageInspection<T> = { status: 'missing' } | { status: 'invalid' } | { status: 'incompatible' } | { status: 'unavailable' }
  | { status: 'valid'; payload: T };

export type RawStorageInspection = { status: 'missing' | 'unavailable' } | { status: 'available'; value: string };

@Injectable({ providedIn: 'root' })
export class LocalStorageService {
  get<T>(key: string): T | null {
    try {
      const rawValue = localStorage.getItem(key);
      if (rawValue === null) return null;

      const parsed: unknown = JSON.parse(rawValue);
      if (!this.isEnvelope<T>(parsed)) {
        localStorage.removeItem(key);
        return null;
      }

      return parsed.payload;
    } catch {
      this.removeInvalidValue(key);
      return null;
    }
  }

  /** Reads a versioned value without deleting malformed or future-version data. */
  inspect<T>(key: string): StorageInspection<T> {
    let rawValue: string | null;
    try {
      rawValue = localStorage.getItem(key);
    } catch { return { status: 'unavailable' }; }
    if (rawValue === null) return { status: 'missing' };
    try {
      const parsed: unknown = JSON.parse(rawValue);
      if (!parsed || typeof parsed !== 'object' || !('schemaVersion' in parsed) || !('payload' in parsed)) return { status: 'invalid' };
      if (parsed.schemaVersion !== STORAGE_SCHEMA_VERSION) return { status: 'incompatible' };
      return { status: 'valid', payload: parsed.payload as T };
    } catch { return { status: 'invalid' }; }
  }

  /** Reads the original bytes without parsing, normalizing, or deleting them. */
  readRaw(key: string): RawStorageInspection {
    try {
      const value = localStorage.getItem(key);
      return value === null ? { status: 'missing' } : { status: 'available', value };
    } catch { return { status: 'unavailable' }; }
  }

  set<T>(key: string, payload: T): void {
    const envelope: StorageEnvelope<T> = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      payload,
    };
    localStorage.setItem(key, JSON.stringify(envelope));
  }

  remove(key: string): void {
    localStorage.removeItem(key);
  }

  private isEnvelope<T>(value: unknown): value is StorageEnvelope<T> {
    return typeof value === 'object'
      && value !== null
      && 'schemaVersion' in value
      && value.schemaVersion === STORAGE_SCHEMA_VERSION
      && 'payload' in value;
  }

  private removeInvalidValue(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
  }
}
