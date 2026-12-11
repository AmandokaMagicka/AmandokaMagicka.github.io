import { inject, Injectable, InjectionToken } from '@angular/core';
import { CharacterCatalogIndex, CharacterRecord, CharacterStoreV1, CHARACTER_STORE_KEY, createCharacterDraft,
  isCatalogSnapshotCompatible, validateCharacter, CharacterValidationError } from '../../../engine/characters/character';
import { exportCharacterJson, readCharacterExport } from '../../../engine/characters/character-transfer';
import { migrateCharacterStore } from '../../../engine/characters/character-store';
import { reconcileCharacterProficiencies } from '../../../engine/characters/proficiencies';
import { reconcileCharacterStartingEquipment } from '../../../engine/characters/starting-equipment';
import { reconcileCharacterSpellState } from '../../../engine/characters/spell-reconciliation';
import { reconcileClassFeatureResources } from '../../../engine/characters/class-features';
import { reconcileMiniatureAppearance } from '../../../engine/characters/miniature-personalization';
import { MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { MiniatureCatalogService } from './miniature-catalog.service';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { LocalAccountService } from '../profile/local-account.service';
import { normalizeNickname } from '../profile/reserved-nickname';

export const CHARACTER_ID_GENERATOR = new InjectionToken<() => string>('CHARACTER_ID_GENERATOR', { factory: () => () => crypto.randomUUID() });
export const CHARACTER_CLOCK = new InjectionToken<() => string>('CHARACTER_CLOCK', { factory: () => () => new Date().toISOString() });

export function characterStoreKeyForAccount(nickname: string, accountCreatedAt: string): string {
  return `${CHARACTER_STORE_KEY}.${encodeURIComponent(normalizeNickname(nickname))}.${encodeURIComponent(accountCreatedAt)}`;
}

export class CharacterServiceError extends Error {
  constructor(message: string, readonly code: 'not-found' | 'not-signed-in' | 'duplicate-id' | 'invalid-transition' | 'invalid-store' | 'invalid-import') {
    super(message);
    this.name = 'CharacterServiceError';
  }
}

@Injectable({ providedIn: 'root' })
export class CharacterService {
  private readonly storage = inject(LocalStorageService);
  private readonly catalogData = inject(CatalogDataService);
  private readonly miniatureCatalog = inject(MiniatureCatalogService);
  private readonly accounts = inject(LocalAccountService);
  private readonly generateId = inject(CHARACTER_ID_GENERATOR);
  private readonly now = inject(CHARACTER_CLOCK);
  private catalogIndexPromise?: Promise<CharacterCatalogIndex>;

  async createDraft(name: string): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const id = this.uniqueId(store.reservedIds);
    const draft = createCharacterDraft(id, name, this.now(), index.manifest);
    store.reservedIds.push(id);
    store.records.push(draft);
    this.writeStore(store);
    return clone(draft);
  }

  async save(character: CharacterRecord): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const position = store.records.findIndex((record) => record.id === character?.id);
    if (position < 0) throw new CharacterServiceError('Crie o personagem como rascunho antes de salvá-lo.', 'not-found');
    const previous = store.records[position];
    if (character.createdAt !== previous.createdAt || character.status !== previous.status) {
      throw new CharacterServiceError('Identidade e estado só podem mudar pelos fluxos próprios do serviço.', 'invalid-transition');
    }
    if (previous.identity !== undefined && character.identity === undefined) {
      throw new CharacterServiceError('A identidade narrativa do rascunho não pode ser removida.', 'invalid-transition');
    }
    if (previous.status !== 'draft' && previous.startingEquipment?.awarded
      && JSON.stringify(character.startingEquipment) !== JSON.stringify(previous.startingEquipment)) {
      throw new CharacterServiceError('O pacote inicial não pode ser concedido novamente após concluir a personagem.', 'invalid-transition');
    }
    const mechanical = reconcileClassFeatureResources(reconcileCharacterSpellState(reconcileCharacterStartingEquipment(
      reconcileCharacterProficiencies({ ...clone(character), updatedAt: this.now() }, index), index), index));
    const candidate = await this.reconcileMiniatureChanges(previous, mechanical);
    const updated = validateCharacter(candidate, index, false, true);
    store.records[position] = updated;
    this.writeStore(store);
    return clone(updated);
  }

  async getById(id: string): Promise<CharacterRecord | null> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const record = store.records.find((item) => item.id === id);
    return record ? clone(validateCharacter(record, index, false, true)) : null;
  }

  async list(): Promise<CharacterRecord[]> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    return store.records.map((record) => clone(validateCharacter(record, index, false, true)));
  }

  async exportJson(id: string): Promise<string> {
    const record = await this.getById(id);
    if (!record) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    return exportCharacterJson(record, this.now());
  }

  async importJson(value: unknown): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    let source: CharacterRecord;
    try { source = readCharacterExport(value); }
    catch (error) { throw new CharacterServiceError(error instanceof Error ? error.message : 'Arquivo de personagem inválido.', 'invalid-import'); }
    const id = this.uniqueId(store.reservedIds);
    const now = this.now();
    const importedStatus = source.status === 'in-adventure' ? 'complete' : source.status;
    let imported: CharacterRecord;
    try {
      const candidate: CharacterRecord = {
        ...clone(source), id, status: importedStatus, createdAt: now, updatedAt: now, campaignId: undefined,
        conditions: { ...clone(source.conditions), creatureId: id },
      };
      const mechanical = reconcileClassFeatureResources(reconcileCharacterSpellState(reconcileCharacterStartingEquipment(
        reconcileCharacterProficiencies(candidate, index), index), index));
      const reconciled = await this.reconcileMiniatureChanges(undefined, mechanical);
      imported = validateCharacter(reconciled, index, candidate.status !== 'draft');
    } catch (error) {
      throw new CharacterServiceError(`O personagem do arquivo não passou pela validação atual. ${error instanceof Error ? error.message : ''}`, 'invalid-import');
    }
    store.records.push(imported);
    store.reservedIds.push(id);
    this.writeStore(store);
    return clone(imported);
  }

  async update(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<CharacterRecord> {
    return this.updateInternal(id, changes, false);
  }

  async updateProgress(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<CharacterRecord> {
    return this.updateInternal(id, changes, true);
  }

  private async updateInternal(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>, allowRuleWarnings: boolean): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const position = store.records.findIndex((record) => record.id === id);
    if (position < 0) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    const previous = store.records[position];
    if (isPlainRecord(changes) && previous.identity !== undefined && Object.hasOwn(changes, 'identity') && changes.identity === undefined) {
      throw new CharacterServiceError('A identidade narrativa do rascunho não pode ser removida.', 'invalid-transition');
    }
    if (!isPlainRecord(changes) || Object.hasOwn(changes, 'id') || Object.hasOwn(changes, 'createdAt')
      || (changes.status !== undefined && changes.status !== previous.status)
      || (previous.status === 'in-adventure' && changes.status !== undefined)) {
      throw new CharacterServiceError('Transição inválida; criação e vínculo de campanha ainda não são editáveis nesta etapa.', 'invalid-transition');
    }
    if (previous.status === 'in-adventure' && !allowRuleWarnings) {
      throw new CharacterServiceError('A ficha está vinculada a uma campanha em andamento e não pode ser editada durante a aventura.', 'invalid-transition');
    }
    if (previous.status !== 'draft' && previous.startingEquipment?.awarded && changes.startingEquipment !== undefined
      && JSON.stringify(changes.startingEquipment) !== JSON.stringify(previous.startingEquipment)) {
      throw new CharacterServiceError('O pacote inicial não pode ser concedido novamente após concluir a personagem.', 'invalid-transition');
    }
    const mechanical = reconcileClassFeatureResources(reconcileCharacterSpellState(reconcileCharacterStartingEquipment(reconcileCharacterProficiencies(
      { ...clone(previous), ...clone(changes), id, createdAt: previous.createdAt, updatedAt: this.now() }, index), index), index));
    const candidate = await this.reconcileMiniatureChanges(previous, mechanical);
    const updated = validateCharacter(candidate, index, previous.status !== 'draft' && !allowRuleWarnings, allowRuleWarnings || previous.status === 'draft');
    store.records[position] = updated;
    this.writeStore(store);
    return clone(updated);
  }

  async complete(id: string): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const position = store.records.findIndex((record) => record.id === id);
    if (position < 0) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    if (store.records[position].status !== 'draft') throw new CharacterServiceError('Somente rascunhos podem ser concluídos.', 'invalid-transition');
    const draftHitPoints = store.records[position].hitPoints;
    if (!draftHitPoints || draftHitPoints.current < 1 || draftHitPoints.dead) {
      throw new CharacterValidationError('Rascunho incompleto: um personagem novo precisa começar vivo e com pelo menos 1 PV.', 'incomplete');
    }
    const completed = validateCharacter(reconcileClassFeatureResources(reconcileCharacterSpellState(reconcileCharacterStartingEquipment(
      reconcileCharacterProficiencies({ ...clone(store.records[position]), status: 'complete', updatedAt: this.now() }, index), index), index)), index, true);
    store.records[position] = completed;
    this.writeStore(store);
    return clone(completed);
  }

  /** Links a completed character to one campaign; retries for that same link are idempotent. */
  async beginAdventure(id: string, campaignId: string): Promise<CharacterRecord> {
    if (typeof campaignId !== 'string' || !campaignId.trim()) throw new CharacterServiceError('Vínculo de campanha inválido.', 'invalid-transition');
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const position = store.records.findIndex((record) => record.id === id);
    if (position < 0) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    const previous = store.records[position];
    if (previous.status === 'in-adventure') {
      if (previous.campaignId !== campaignId) throw new CharacterServiceError('O personagem já está vinculado a outra campanha.', 'invalid-transition');
      return clone(previous);
    }
    if (previous.status !== 'complete') throw new CharacterServiceError('Somente personagens concluídos podem iniciar uma aventura.', 'invalid-transition');
    const linked = validateCharacter({ ...clone(previous), status: 'in-adventure', campaignId, updatedAt: this.now() }, index, true);
    store.records[position] = linked;
    this.writeStore(store);
    return clone(linked);
  }

  /** Releases the campaign link after the runtime has stored a terminal outcome. */
  async finishAdventure(id: string, campaignId: string): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const position = store.records.findIndex((record) => record.id === id);
    if (position < 0) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    const previous = store.records[position];
    if (previous.status === 'complete' && previous.campaignId === undefined) return clone(previous);
    if (previous.status !== 'in-adventure' || previous.campaignId !== campaignId) {
      throw new CharacterServiceError('O personagem não está vinculado a esta campanha.', 'invalid-transition');
    }
    const { campaignId: _campaignId, ...record } = clone(previous);
    const completed = validateCharacter({ ...record, status: 'complete', updatedAt: this.now() }, index, true);
    store.records[position] = completed;
    this.writeStore(store);
    return clone(completed);
  }

  async isCatalogCompatible(id: string): Promise<boolean> {
    const index = await this.catalogIndex();
    const record = await this.getFromStore(id, index);
    return isCatalogSnapshotCompatible(record, index.manifest);
  }

  async delete(id: string): Promise<boolean> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const remaining = store.records.filter((record) => record.id !== id);
    if (remaining.length === store.records.length) return false;
    store.records = remaining;
    this.writeStore(store);
    return true;
  }

  private async getFromStore(id: string, index: CharacterCatalogIndex): Promise<CharacterRecord> {
    const record = (await this.readStore(index)).records.find((item) => item.id === id);
    if (!record) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    return record;
  }

  private async catalogIndex(): Promise<CharacterCatalogIndex> {
    this.catalogIndexPromise ??= this.catalogData.loadBundle().catch((error: unknown) => {
      this.catalogIndexPromise = undefined;
      throw error;
    });
    return this.catalogIndexPromise;
  }

  private async reconcileMiniatureChanges(previous: CharacterRecord | undefined, candidate: CharacterRecord): Promise<CharacterRecord> {
    if (previous?.miniatureAppearance !== undefined && candidate.miniatureAppearance === undefined) {
      throw new CharacterServiceError('A configuração visual existente não pode ser removida.', 'invalid-transition');
    }
    const speciesChanged = previous !== undefined && previous.species?.id !== candidate.species?.id;
    const appearanceChanged = previous === undefined ? candidate.miniatureAppearance !== undefined
      : JSON.stringify(previous.miniatureAppearance) !== JSON.stringify(candidate.miniatureAppearance);
    const equipmentChanged = previous === undefined ? Object.values(candidate.equipment).some(Boolean)
      : JSON.stringify(previous.equipment) !== JSON.stringify(candidate.equipment);
    if ((!speciesChanged && !appearanceChanged && !equipmentChanged) || candidate.miniatureAppearance === undefined) return candidate;
    const catalog = await this.miniatureCatalog.load();
    const appearance = reconcileMiniatureAppearance(candidate.miniatureAppearance, catalog, candidate.species?.id);
    const equippedItems = (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot): MiniatureEquippedItem[] => {
      const item = candidate.equipment[slot];
      return item ? [{ ...item, slot } as MiniatureEquippedItem] : [];
    });
    const synchronized = reconcileMiniatureEquipment(appearance, catalog, equippedItems, candidate.species?.id);
    return { ...candidate, miniatureAppearance: synchronized.appearance };
  }

  private uniqueId(reserved: readonly string[]): string {
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = this.generateId();
      if (typeof candidate === 'string' && candidate.trim() && !reserved.includes(candidate)) return candidate;
    }
    throw new CharacterServiceError('Não foi possível gerar um identificador único.', 'duplicate-id');
  }

  private async readStore(index: CharacterCatalogIndex): Promise<CharacterStoreV1> {
    const account = this.requireActiveAccount();
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') {
      throw new CharacterServiceError('O armazenamento local de personagens está indisponível; nenhum dado foi alterado. Habilite o armazenamento do site e tente novamente.', 'invalid-store');
    }
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') {
      throw new CharacterServiceError('Não foi possível ler personagens; os dados salvos foram preservados. Verifique ou restaure o armazenamento local antes de tentar novamente.', 'invalid-store');
    }
    const value = inspected.status === 'valid' ? inspected.payload : null;
    let store: CharacterStoreV1;
    try {
      store = migrateCharacterStore(value, index.manifest, this.now());
      const ids = new Set<string>();
      store.records = store.records.map((record) => {
        const valid = validateCharacter(record, index, false, true);
        if (ids.has(valid.id)) throw new Error(`Identificador duplicado: ${valid.id}`);
        ids.add(valid.id);
        return valid;
      });
      if (!Array.isArray(store.reservedIds) || store.reservedIds.some((id) => typeof id !== 'string' || !id.trim())
        || new Set(store.reservedIds).size !== store.reservedIds.length
        || store.records.some((record) => !store.reservedIds.includes(record.id))) throw new Error('Registro permanente de IDs inválido.');
    } catch (error) {
      throw new CharacterServiceError(`Não foi possível ler personagens; o conteúdo salvo foi preservado. ${error instanceof Error ? error.message : ''}`, 'invalid-store');
    }
    if (value !== null && !isCurrentStore(value)) this.storage.set(key, store);
    return store;
  }

  private writeStore(store: CharacterStoreV1): void {
    const account = this.requireActiveAccount();
    this.storage.set(characterStoreKeyForAccount(account.nickname, account.createdAt), store);
  }

  private requireActiveAccount(): { nickname: string; createdAt: string } {
    const account = this.accounts.account;
    if (!this.accounts.signedIn || !account?.nickname || !account.createdAt) {
      throw new CharacterServiceError('Entre em uma conta local para acessar seus personagens.', 'not-signed-in');
    }
    return { nickname: account.nickname, createdAt: account.createdAt };
  }
}

function isCurrentStore(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && 'formatVersion' in value && value.formatVersion === 1 && 'records' in value && Array.isArray(value.records)
    && 'reservedIds' in value && Array.isArray(value.reservedIds);
}
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function clone<T>(value: T): T { return structuredClone(value); }
