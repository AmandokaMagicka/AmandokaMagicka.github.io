import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalAccountService } from '../profile/local-account.service';
import { GuidancePreferenceService } from './guidance-preference.service';

describe('GuidancePreferenceService', () => {
  const account = { nickname: 'Aster', createdAt: '2026-12-15T12:00:00.000Z' };
  let currentAccount = account;

  beforeEach(() => {
    localStorage.clear();
    currentAccount = account;
    TestBed.configureTestingModule({ providers: [
      GuidancePreferenceService,
      { provide: LocalAccountService, useValue: { get account() { return currentAccount; } } },
    ] });
  });

  it('keeps a dismissed orientation separate for each local account', () => {
    const service = TestBed.inject(GuidancePreferenceService);
    expect(service.read('creator.attributes')).toEqual({ status: 'available', dismissed: false });
    expect(service.setDismissed('creator.attributes', true)).toBe('saved');
    expect(service.read('creator.attributes')).toEqual({ status: 'available', dismissed: true });

    currentAccount = { ...account, nickname: 'Belladonna' };
    expect(service.read('creator.attributes')).toEqual({ status: 'available', dismissed: false });
    expect(service.setDismissed('creator.attributes', true)).toBe('saved');

    currentAccount = account;
    expect(service.read('creator.attributes')).toEqual({ status: 'available', dismissed: true });
  });

  it('does not replace malformed preferences or accept invalid topic identifiers', () => {
    const service = TestBed.inject(GuidancePreferenceService);
    const key = 'amandoka-magicka.contextual-guidance.v1.aster.2026-12-15T12%3A00%3A00.000Z.creator.attributes';
    localStorage.setItem(key, 'not-json');
    expect(service.read('creator.attributes')).toEqual({ status: 'preserved' });
    expect(service.setDismissed('creator.attributes', true)).toBe('preserved');
    expect(localStorage.getItem(key)).toBe('not-json');
    expect(service.setDismissed('../other-account', true)).toBe('unavailable');
  });
});
