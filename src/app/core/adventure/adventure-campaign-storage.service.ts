import { Injectable, inject } from '@angular/core';
import { AdventureBoardScene } from '../../../engine/adventure/board';
import { AdventureCampaignSaveV1, campaignIdForCharacter, validateAdventureCampaignSave } from '../../../engine/adventure/campaign-save';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';

const CAMPAIGN_KEY = 'amandoka-magicka.adventure-campaign';
const SAVE_ENVELOPE_VERSION = 1;

export type CampaignLoadResult =
  | { status: 'missing' }
  | { status: 'invalid' | 'incompatible'; message: string }
  | { status: 'valid'; save: AdventureCampaignSaveV1 };

export class AdventureCampaignStorageError extends Error {
  constructor(message: string, readonly code: 'not-signed-in' | 'account-changed' | 'invalid-save' | 'incompatible-save' | 'storage') {
    super(message); this.name = 'AdventureCampaignStorageError';
  }
}

@Injectable({ providedIn: 'root' })
export class AdventureCampaignStorageService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);

  activeScope(): string | null {
    const account = this.accounts.account;
    return account ? `${encodeURIComponent(normalizeNickname(account.nickname))}.${encodeURIComponent(account.createdAt)}` : null;
  }

  load(characterId: string, adventureId: string, scenes: readonly AdventureBoardScene[]): CampaignLoadResult {
    const key = this.keyForActiveAccount(characterId, adventureId);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'missing') return { status: 'missing' };
    if (inspected.status === 'unavailable') return { status: 'invalid', message: 'O armazenamento local está indisponível; nenhum save foi alterado. Verifique as permissões do navegador e tente novamente.' };
    if (inspected.status === 'invalid') return { status: 'invalid', message: 'O save está malformado e foi preservado; ele não será sobrescrito automaticamente.' };
    if (inspected.status === 'incompatible') return { status: 'incompatible', message: 'O save usa uma versão de armazenamento incompatível e foi preservado.' };
    const payload = inspected.payload;
    if (isRecord(payload) && Number.isSafeInteger(payload['schemaVersion']) && (payload['schemaVersion'] as number) > SAVE_ENVELOPE_VERSION) {
      return { status: 'incompatible', message: 'O save usa uma versão de campanha mais recente e foi preservado.' };
    }
    if (!validateAdventureCampaignSave(payload, characterId, scenes)) {
      return { status: 'invalid', message: 'O save não passou pela validação de campanha e foi preservado.' };
    }
    return { status: 'valid', save: structuredClone(payload) };
  }

  save(expectedScope: string, save: AdventureCampaignSaveV1, scenes: readonly AdventureBoardScene[]): void {
    if (!expectedScope || this.activeScope() !== expectedScope) {
      throw new AdventureCampaignStorageError('A conta ativa mudou; o save da campanha não foi gravado em outra conta.', 'account-changed');
    }
    if (!validateAdventureCampaignSave(save, save.characterId, scenes)) {
      throw new AdventureCampaignStorageError('O estado da campanha não passou pela validação; o checkpoint anterior foi preservado.', 'invalid-save');
    }
    const key = this.keyForActiveAccount(save.characterId, save.adventureId);
    const existing = this.storage.inspect<unknown>(key);
    if (existing.status === 'unavailable') throw new AdventureCampaignStorageError('O armazenamento local está indisponível; o checkpoint anterior não foi alterado.', 'storage');
    if (existing.status === 'invalid' || existing.status === 'incompatible') {
      throw new AdventureCampaignStorageError('O save anterior está inválido ou incompatível e não será sobrescrito.',
        existing.status === 'invalid' ? 'invalid-save' : 'incompatible-save');
    }
    if (existing.status === 'valid') {
      if (!validateAdventureCampaignSave(existing.payload, save.characterId, scenes)) {
        throw new AdventureCampaignStorageError('O save anterior não passou pela validação e foi preservado.', 'invalid-save');
      }
      const oldSave = existing.payload as AdventureCampaignSaveV1;
      if (oldSave.campaignId !== save.campaignId) throw new AdventureCampaignStorageError('Este personagem já está vinculado a outra campanha.', 'invalid-save');
    }
    try { this.storage.set(key, { ...structuredClone(save), schemaVersion: SAVE_ENVELOPE_VERSION }); }
    catch { throw new AdventureCampaignStorageError('Não foi possível gravar o checkpoint da campanha.', 'storage'); }
  }

  summaries(characterIds: readonly string[], adventureId: string, scenes: readonly AdventureBoardScene[]): Record<string, CampaignLoadResult> {
    if (!this.activeScope()) return Object.fromEntries(characterIds.map((id) => [id, { status: 'missing' as const }]));
    return Object.fromEntries(characterIds.map((id) => [id, this.load(id, adventureId, scenes)]));
  }

  keyForActiveAccount(characterId: string, adventureId: string): string {
    const scope = this.activeScope();
    if (!scope) throw new AdventureCampaignStorageError('Entre na sua conta local para salvar ou retomar uma campanha.', 'not-signed-in');
    if (!characterId.trim() || !adventureId.trim()) throw new AdventureCampaignStorageError('Personagem e aventura são necessários para localizar o save.', 'invalid-save');
    return `${CAMPAIGN_KEY}.${scope}.${encodeURIComponent(characterId)}.${encodeURIComponent(adventureId)}`;
  }

  campaignId(characterId: string): string { return campaignIdForCharacter(characterId); }
}

function isRecord(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
