import { TestBed } from '@angular/core/testing';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService', () => {
  let service: LocalStorageService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(LocalStorageService);
  });

  it('stores and reads a versioned value', () => {
    service.set('profile', { name: 'Aventureira' });

    expect(JSON.parse(localStorage.getItem('profile') ?? '{}')).toEqual({
      schemaVersion: 1,
      payload: { name: 'Aventureira' },
    });
    expect(service.get<{ name: string }>('profile')).toEqual({ name: 'Aventureira' });
  });

  it('removes malformed and unsupported stored values', () => {
    localStorage.setItem('broken', '{invalid');
    localStorage.setItem('future', JSON.stringify({ schemaVersion: 99, payload: {} }));

    expect(service.get('broken')).toBeNull();
    expect(service.get('future')).toBeNull();
    expect(localStorage.getItem('broken')).toBeNull();
    expect(localStorage.getItem('future')).toBeNull();
  });

  it('can inspect malformed and future-version values without deleting them', () => {
    localStorage.setItem('campaign-broken', '{invalid');
    localStorage.setItem('campaign-future', JSON.stringify({ schemaVersion: 9, payload: { save: true } }));

    expect(service.inspect('campaign-broken')).toEqual({ status: 'invalid' });
    expect(service.inspect('campaign-future')).toEqual({ status: 'incompatible' });
    expect(localStorage.getItem('campaign-broken')).toBe('{invalid');
    expect(localStorage.getItem('campaign-future')).not.toBeNull();
  });

  it('reads original bytes without parsing or modifying them', () => {
    localStorage.setItem('selection-corrupt', '{ preserved bytes');
    expect(service.readRaw('selection-corrupt')).toEqual({ status: 'available', value: '{ preserved bytes' });
    expect(service.readRaw('selection-missing')).toEqual({ status: 'missing' });
    expect(localStorage.getItem('selection-corrupt')).toBe('{ preserved bytes');
  });

  it('distinguishes inaccessible browser storage from malformed persisted data', () => {
    const original = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === 'blocked') throw new Error('storage unavailable');
      return original.call(this, key);
    });
    expect(service.inspect('blocked')).toEqual({ status: 'unavailable' });
    vi.restoreAllMocks();
  });

  it('removes a stored value by key', () => {
    service.set('preferences', { music: false });
    service.remove('preferences');

    expect(service.get('preferences')).toBeNull();
  });
});
