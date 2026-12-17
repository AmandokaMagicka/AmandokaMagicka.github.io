import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalAccountService } from '../profile/local-account.service';
import { CharacterDraftProgressService, CharacterDraftUiState } from './character-draft-progress.service';

describe('CharacterDraftProgressService', () => {
  const account = { nickname: 'Aster', createdAt: '2026-12-15T12:00:00.000Z' };
  let currentAccount = account;
  const initialState: CharacterDraftUiState = {
    step: 6,
    abilityAssignment: { strength: 15, dexterity: 8 },
    languageDraftIds: ['languages.common', 'languages.dwarvish'],
    proficiencyDrafts: { 'class:fighter': ['athletics', ''] },
    equipmentSelection: {
      classPackageId: 'a', backgroundPackageId: '',
      classItemChoices: { 0: { id: 'equipment.longsword', category: 'equipment' } },
      backgroundItemChoices: {},
    },
  };

  beforeEach(() => {
    localStorage.clear();
    currentAccount = account;
    TestBed.configureTestingModule({ providers: [
      CharacterDraftProgressService,
      { provide: LocalAccountService, useValue: { get account() { return currentAccount; } } },
    ] });
  });

  it('restores only UI progress associated with the current version of the draft', () => {
    const service = TestBed.inject(CharacterDraftProgressService);
    const expectedScope = 'aster.2026-12-15T12%3A00%3A00.000Z';
    expect(service.read(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z')).toEqual({ status: 'missing' });
    expect(service.write(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z', initialState)).toBe('saved');
    expect(service.read(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z')).toEqual({ status: 'valid', state: initialState });
    expect(service.read(expectedScope, 'draft-1', '2026-12-15T12:02:00.000Z')).toEqual({ status: 'stale' });
  });

  it('refuses to write another account scope or replace an incompatible checkpoint', () => {
    const service = TestBed.inject(CharacterDraftProgressService);
    const expectedScope = 'aster.2026-12-15T12%3A00%3A00.000Z';
    currentAccount = { ...account, nickname: 'Belladonna' };
    expect(service.write(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z', initialState)).toBe('unavailable');
    currentAccount = account;
    const key = 'amandoka-magicka.character-draft-progress.v1.aster.2026-12-15T12%3A00%3A00.000Z.draft-1';
    localStorage.setItem(key, '{"schemaVersion":4,"payload":{"keep":true}}');
    expect(service.read(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z')).toEqual({ status: 'preserved' });
    expect(service.write(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z', initialState)).toBe('preserved');
    expect(localStorage.getItem(key)).toBe('{"schemaVersion":4,"payload":{"keep":true}}');
  });

  it('preserves partial ability assignments and rejects values outside the selection model', () => {
    const service = TestBed.inject(CharacterDraftProgressService);
    const expectedScope = 'aster.2026-12-15T12%3A00%3A00.000Z';
    expect(service.write(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z', initialState)).toBe('saved');
    expect(service.read(expectedScope, 'draft-1', '2026-12-15T12:01:00.000Z')).toEqual({ status: 'valid', state: initialState });
    const key = 'amandoka-magicka.character-draft-progress.v1.aster.2026-12-15T12%3A00%3A00.000Z.draft-2';
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, payload: {
      ...initialState, draftId: 'draft-2', sourceUpdatedAt: '2026-12-15T12:01:00.000Z',
      savedAt: '2026-12-15T12:02:00.000Z', abilityAssignment: { strength: 99 },
    } }));
    expect(service.read(expectedScope, 'draft-2', '2026-12-15T12:01:00.000Z')).toEqual({ status: 'preserved' });
  });
});
