import { Injectable, inject } from '@angular/core';
import { AbilityName } from '../../../engine/rules/abilities';
import { CharacterCatalogReference } from '../../../engine/characters/character';
import { LocalAccountService } from '../profile/local-account.service';
import { localAccountScope } from '../profile/local-account-scope';
import { LocalStorageService } from '../storage/local-storage.service';

const PROGRESS_KEY = 'amandoka-magicka.character-draft-progress.v1';

export interface CharacterDraftUiState {
  step: number;
  abilityAssignment?: Partial<Record<AbilityName, number>>;
  languageDraftIds: string[];
  proficiencyDrafts: Record<string, string[]>;
  equipmentSelection: {
    classPackageId: string;
    backgroundPackageId: string;
    classItemChoices: Record<number, CharacterCatalogReference>;
    backgroundItemChoices: Record<number, CharacterCatalogReference>;
  };
  backgroundIncreaseByTwo?: string;
  backgroundIncreaseByOne?: string;
}

interface CharacterDraftProgressCheckpoint extends CharacterDraftUiState {
  draftId: string;
  sourceUpdatedAt: string;
  savedAt: string;
}

export type CharacterDraftProgressRead =
  | { status: 'missing' }
  | { status: 'valid'; state: CharacterDraftUiState }
  | { status: 'stale' | 'preserved' | 'unavailable' };

export type CharacterDraftProgressWrite = 'saved' | 'stale' | 'preserved' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class CharacterDraftProgressService {
  private readonly accounts = inject(LocalAccountService);
  private readonly storage = inject(LocalStorageService);

  read(expectedScope: string, draftId: string, sourceUpdatedAt: string): CharacterDraftProgressRead {
    if (!this.isCurrentAccount(expectedScope)) return { status: 'unavailable' };
    const inspected = this.storage.inspect<unknown>(this.key(expectedScope, draftId));
    if (inspected.status === 'missing') return { status: 'missing' };
    if (inspected.status === 'unavailable') return { status: 'unavailable' };
    if (inspected.status !== 'valid' || !isCheckpoint(inspected.payload, draftId)) return { status: 'preserved' };
    if (inspected.payload.sourceUpdatedAt !== sourceUpdatedAt) return { status: 'stale' };
    return { status: 'valid', state: stateFromCheckpoint(inspected.payload) };
  }

  write(expectedScope: string, draftId: string, sourceUpdatedAt: string, state: CharacterDraftUiState): CharacterDraftProgressWrite {
    if (!this.isCurrentAccount(expectedScope)) return 'unavailable';
    const savedAt = new Date().toISOString();
    const key = this.key(expectedScope, draftId);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') return 'unavailable';
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') return 'preserved';
    if (inspected.status === 'valid') {
      if (!isCheckpoint(inspected.payload, draftId)) return 'preserved';
      const previous = inspected.payload;
      if (Date.parse(previous.sourceUpdatedAt) > Date.parse(sourceUpdatedAt)
        || previous.sourceUpdatedAt === sourceUpdatedAt && Date.parse(previous.savedAt) > Date.parse(savedAt)) return 'stale';
    }
    const checkpoint: CharacterDraftProgressCheckpoint = {
      ...cloneState(state), draftId, sourceUpdatedAt, savedAt,
    };
    try {
      if (!this.isCurrentAccount(expectedScope)) return 'unavailable';
      this.storage.set(key, checkpoint);
      return 'saved';
    } catch { return 'unavailable'; }
  }

  clear(expectedScope: string, draftId: string): CharacterDraftProgressWrite {
    if (!this.isCurrentAccount(expectedScope)) return 'unavailable';
    const key = this.key(expectedScope, draftId);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'missing') return 'saved';
    if (inspected.status === 'unavailable') return 'unavailable';
    if (inspected.status !== 'valid' || !isCheckpoint(inspected.payload, draftId)) return 'preserved';
    try { this.storage.remove(key); return 'saved'; }
    catch { return 'unavailable'; }
  }

  private isCurrentAccount(expectedScope: string): boolean {
    return !!expectedScope && localAccountScope(this.accounts.account) === expectedScope;
  }

  private key(scope: string, draftId: string): string {
    return `${PROGRESS_KEY}.${scope}.${encodeURIComponent(draftId)}`;
  }
}

function cloneState(state: CharacterDraftUiState): CharacterDraftUiState {
  return structuredClone(state);
}

function isCheckpoint(value: unknown, draftId: string): value is CharacterDraftProgressCheckpoint {
  if (!isRecord(value) || value['draftId'] !== draftId || !isoDate(value['sourceUpdatedAt'])
    || !isoDate(value['savedAt']) || !Number.isInteger(value['step']) || Number(value['step']) < 1 || Number(value['step']) > 9
    || !isStringArray(value['languageDraftIds']) || !isStringArrayRecord(value['proficiencyDrafts'])
    || !isRecord(value['equipmentSelection'])) return false;
  if (value['abilityAssignment'] !== undefined && !isAbilityAssignment(value['abilityAssignment'])) return false;
  const equipment = value['equipmentSelection'];
  return typeof equipment['classPackageId'] === 'string' && typeof equipment['backgroundPackageId'] === 'string'
    && isCatalogReferenceRecord(equipment['classItemChoices']) && isCatalogReferenceRecord(equipment['backgroundItemChoices'])
    && (value['backgroundIncreaseByTwo'] === undefined || typeof value['backgroundIncreaseByTwo'] === 'string')
    && (value['backgroundIncreaseByOne'] === undefined || typeof value['backgroundIncreaseByOne'] === 'string');
}

function isCatalogReferenceRecord(value: unknown): value is Record<number, CharacterCatalogReference> {
  if (!isRecord(value)) return false;
  return Object.entries(value).every(([key, reference]) => /^\d+$/.test(key) && isRecord(reference)
    && typeof reference['id'] === 'string' && typeof reference['category'] === 'string');
}

function isStringArrayRecord(value: unknown): value is Record<string, string[]> {
  return isRecord(value) && Object.entries(value).every(([key, item]) => !!key && isStringArray(item));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isAbilityAssignment(value: unknown): value is Partial<Record<AbilityName, number>> {
  if (!isRecord(value)) return false;
  const abilities = new Set<AbilityName>(['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']);
  return Object.entries(value).every(([ability, score]) => abilities.has(ability as AbilityName)
    && Number.isInteger(score) && Number(score) >= 3 && Number(score) <= 20);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

function stateFromCheckpoint(value: CharacterDraftProgressCheckpoint): CharacterDraftUiState {
  return {
    step: value.step,
    abilityAssignment: value.abilityAssignment ? { ...value.abilityAssignment } : undefined,
    languageDraftIds: [...value.languageDraftIds],
    proficiencyDrafts: structuredClone(value.proficiencyDrafts),
    equipmentSelection: structuredClone(value.equipmentSelection),
    backgroundIncreaseByTwo: value.backgroundIncreaseByTwo,
    backgroundIncreaseByOne: value.backgroundIncreaseByOne,
  };
}
