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
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import {
  MigrationDiagnostic, MigrationJournalInspection, MigrationPlan, MigrationRunResult, RecoverableMigrationJournal,
} from '../../../engine/storage/recoverable-migration-journal';
import { LocalAccountService } from '../profile/local-account.service';
import { normalizeNickname } from '../profile/reserved-nickname';
import { localAccountScope } from '../profile/local-account-scope';
import { migrationAttemptId } from '../storage/migration-attempt-id';

export const CHARACTER_ID_GENERATOR = new InjectionToken<() => string>('CHARACTER_ID_GENERATOR', { factory: () => () => crypto.randomUUID() });
export const CHARACTER_CLOCK = new InjectionToken<() => string>('CHARACTER_CLOCK', { factory: () => () => new Date().toISOString() });

export type CharacterStoreMigrationPreview =
  | { status: 'ready'; previewId: string; accountScope: string; transactionId: string; plan: MigrationPlan;
      sourceFormat: 'legacy-unversioned' | 0; characterCount: number; originalBytes: string; diagnostics: readonly MigrationDiagnostic[] }
  | { status: 'blocked'; diagnostics: readonly MigrationDiagnostic[] };

export function characterStoreKeyForAccount(nickname: string, accountCreatedAt: string): string {
  return `${CHARACTER_STORE_KEY}.${encodeURIComponent(normalizeNickname(nickname))}.${encodeURIComponent(accountCreatedAt)}`;
}

export class CharacterServiceError extends Error {
  constructor(message: string, readonly code: 'not-found' | 'not-signed-in' | 'duplicate-id' | 'invalid-transition' | 'invalid-store' | 'invalid-import' | 'migration-required' | 'concurrent-change') {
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
  private readonly migrationLocks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);
  private readonly generateId = inject(CHARACTER_ID_GENERATOR);
  private readonly now = inject(CHARACTER_CLOCK);
  private catalogIndexPromise?: Promise<CharacterCatalogIndex>;
  private readonly characterStoreMigrationPreviews = new Map<string, CharacterStoreMigrationPreview & { status: 'ready' }>();
  private readonly rawSnapshotByStore = new WeakMap<CharacterStoreV1, string | null>();
  private readonly storesRequiringExplicitMigration = new WeakSet<CharacterStoreV1>();

  async createDraft(name: string): Promise<CharacterRecord> {
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    const id = this.uniqueId(store.reservedIds);
    const draft = createCharacterDraft(id, name, this.now(), index.manifest);
    store.reservedIds.push(id);
    store.records.push(draft);
    await this.writeStore(store);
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
    await this.writeStore(store);
    return clone(updated);
  }

  /** Saves creator input only when it still matches the version loaded by that editor. */
  async saveDraftProgressIfCurrent(character: CharacterRecord, expectedUpdatedAt: string, expectedAccountScope: string): Promise<CharacterRecord> {
    if (localAccountScope(this.accounts.account) !== expectedAccountScope) {
      throw new CharacterServiceError('A conta ativa mudou; o rascunho não foi gravado em outra conta.', 'concurrent-change');
    }
    if (!character || character.status !== 'draft' || !expectedUpdatedAt) {
      throw new CharacterServiceError('Somente um rascunho aberto pode ser salvo como progresso.', 'invalid-transition');
    }
    const { id, createdAt: _createdAt, updatedAt: _updatedAt, ...changes } = character;
    return this.updateInternal(id, changes, true, expectedUpdatedAt, expectedAccountScope);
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

  /** Prepares a reviewable migration for the two supported legacy character-store shapes. */
  async previewLegacyStoreMigration(): Promise<CharacterStoreMigrationPreview> {
    const account = this.requireActiveAccount();
    const accountScope = localAccountScope(account);
    if (!accountScope) return characterMigrationBlocked('migration.scope-invalid',
      'A conta local não tem um escopo válido para migrar personagens.', 'Entre novamente na conta proprietária.');
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    const raw = this.storage.readRaw(key);
    if (raw.status !== 'available') return raw.status === 'unavailable'
      ? characterMigrationBlocked('migration.storage-unavailable',
        'O armazenamento de personagens não pôde ser lido; nenhum dado foi alterado.', 'Restaure o acesso ao armazenamento local.')
      : characterMigrationBlocked('migration.source-missing',
        'Não existe um armazenamento de personagens legado para migrar.', 'Crie ou restaure o agregado pela operação própria.');
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status !== 'valid') {
      return characterMigrationBlocked(inspected.status === 'incompatible' ? 'migration.version-incompatible' : 'migration.record-invalid',
        'O envelope do armazenamento está inválido, inacessível ou incompatível e foi preservado.',
        'Recupere uma cópia válida antes de propor uma migração.');
    }
    if (isCurrentStore(inspected.payload)) return characterMigrationBlocked('migration.not-required',
      'O armazenamento já está na versão atual ou não contém um registro para migrar.', 'Nenhuma transformação foi preparada.');
    const payload = inspected.payload;
    const sourceFormat = isPlainRecord(payload) && payload['formatVersion'] === 0 ? 0 : 'legacy-unversioned';
    if (!isLegacyCharacterStore(payload)) return characterMigrationBlocked('migration.version-incompatible',
      'O armazenamento não corresponde a uma versão legada suportada e foi preservado.',
      'Use uma migração explícita para a versão de origem encontrada.');

    let migrated: CharacterStoreV1;
    try { migrated = await this.validateMigratedStore(payload, await this.catalogIndex()); }
    catch (error) { return characterMigrationBlocked('migration.record-invalid',
      `O armazenamento legado contém registros inválidos e foi preservado. ${error instanceof Error ? error.message : ''}`,
      'Corrija ou recupere os registros antes de gerar uma nova prévia.'); }
    if (accountScope !== localAccountScope(this.accounts.account)) return characterMigrationBlocked('migration.account-changed',
      'A conta ativa mudou durante a prévia; nenhum dado foi alterado.', 'Gere uma nova prévia na conta proprietária.');

    let afterRaw: string;
    try { afterRaw = JSON.stringify({ schemaVersion: 1, payload: migrated }); }
    catch { return characterMigrationBlocked('migration.target-invalid',
      'O resultado não pôde ser serializado; o registro original foi preservado.', 'Valide os campos legados e tente novamente.'); }
    if (afterRaw === raw.value) return characterMigrationBlocked('migration.no-op',
      'A transformação não alteraria o armazenamento.', 'Nenhum journal foi criado.');
    const transactionId = `character-store-legacy-to-v1.${migrationAttemptId()}`;
    const plan: MigrationPlan = {
      accountScope, transactionId, migrationId: 'characters.character-store:legacy->1',
      changes: [{ key, beforeRaw: raw.value, afterRaw }],
    };
    let journal: RecoverableMigrationJournal;
    try { journal = new RecoverableMigrationJournal(localStorage); }
    catch { return characterMigrationBlocked('migration.storage-unavailable',
      'O journal de migração não pôde acessar o armazenamento local.', 'Restaure o armazenamento antes de continuar.'); }
    const diagnostics = journal.preview(plan);
    if (diagnostics.length) return { status: 'blocked', diagnostics };

    const previewId = `${transactionId}.${this.now()}`;
    const preview: CharacterStoreMigrationPreview & { status: 'ready' } = {
      status: 'ready', previewId, accountScope, transactionId, plan,
      sourceFormat, characterCount: migrated.records.length, originalBytes: raw.value, diagnostics: [],
    };
    this.characterStoreMigrationPreviews.set(previewId, preview);
    return preview;
  }

  /** Applies a reviewed legacy conversion through the recoverable journal, never during list/read. */
  async applyLegacyStoreMigration(
    previewId: string,
    options: { acknowledgeCharacterChanges?: boolean } = {},
  ): Promise<MigrationRunResult> {
    const preview = this.characterStoreMigrationPreviews.get(previewId);
    if (!preview) return characterMigrationRejected('migration.preview-expired',
      'A prévia não existe mais nesta sessão.', 'Gere uma nova prévia e revise os registros afetados.');
    if (options.acknowledgeCharacterChanges !== true) return characterMigrationRejected('migration.explicit-review-required',
      'A migração altera registros de personagens e aguarda reconhecimento explícito.',
      'Revise a contagem e o formato de origem, depois repita apply com reconhecimento explícito.');
    if (preview.accountScope !== localAccountScope(this.accounts.account)) return characterMigrationRejected('migration.account-changed',
      'A conta ativa mudou; nenhum dado de outra conta foi alterado.', 'Entre na conta proprietária e gere uma nova prévia.');
    if (!this.migrationLocks.supportsCrossContext) return characterMigrationRejected('migration.lock-unavailable',
      'Este navegador não oferece bloqueio entre abas; a migração não começou.',
      'Abra a aplicação em um contexto seguro com Web Locks disponível e tente novamente.');
    let journal: RecoverableMigrationJournal;
    try { journal = new RecoverableMigrationJournal(localStorage); }
    catch { return characterMigrationRejected('migration.storage-unavailable',
      'O journal de migração não pôde acessar o armazenamento local.', 'Restaure o armazenamento antes de continuar.'); }
    try {
      const result = await this.migrationLocks.request(`amandoka-magicka.migration.${preview.accountScope}`, () => {
        if (preview.accountScope !== localAccountScope(this.accounts.account)) return characterMigrationRejected('migration.account-changed',
          'A conta ativa mudou antes do commit.', 'Gere uma nova prévia para a conta ativa.');
        return journal.run(preview.plan);
      });
      return result;
    } catch (error) {
      return characterMigrationRejected(error instanceof Error && error.message === 'web-locks-unavailable'
        ? 'migration.lock-unavailable' : 'migration.lock-failed',
      'Não foi possível obter o bloqueio exclusivo entre abas; a migração não começou.',
      'Use um navegador com Web Locks disponível e tente novamente.');
    }
  }

  /** Lists only this service's account journals so an interrupted conversion remains discoverable after reload. */
  inspectLegacyStoreMigrations(): MigrationJournalInspection {
    const account = this.accounts.account;
    const accountScope = localAccountScope(account);
    if (!this.accounts.signedIn || !accountScope) return { status: 'available', journals: [], diagnostics: [{
      code: 'migration.sign-in-required', message: 'Entre na conta local para inspecionar as migrações de personagens.',
      remedy: 'Use a conta proprietária da loja de personagens.',
    }] };
    try {
      const inspection = new RecoverableMigrationJournal(localStorage).inspect(accountScope);
      return { ...inspection, journals: inspection.journals.filter((journal) => journal.migrationId === 'characters.character-store:legacy->1') };
    } catch {
      return { status: 'unavailable', journals: [], diagnostics: [{
        code: 'migration.storage-unavailable', message: 'O journal de personagens não pôde ser lido.',
        remedy: 'Restaure o armazenamento local e tente inspecionar novamente.',
      }] };
    }
  }

  /** Resumes or rolls back a discovered character-store migration by explicit transaction ID. */
  async recoverLegacyStoreMigration(transactionId: string, action: 'resume' | 'rollback'): Promise<MigrationRunResult> {
    const account = this.accounts.account;
    const accountScope = localAccountScope(account);
    if (!this.accounts.signedIn || !accountScope) return characterMigrationRejected('migration.sign-in-required',
      'Entre na conta local proprietária da loja antes de recuperá-la.', 'Use a conta original da transação.');
    if (!this.migrationLocks.supportsCrossContext) return characterMigrationRejected('migration.lock-unavailable',
      'Este navegador não oferece bloqueio entre abas; a recuperação não começou.',
      'Abra a aplicação em um contexto seguro com Web Locks disponível e tente novamente.');
    let journal: RecoverableMigrationJournal;
    try { journal = new RecoverableMigrationJournal(localStorage); }
    catch { return characterMigrationRejected('migration.storage-unavailable',
      'O journal de personagens não pôde acessar o armazenamento local.', 'Restaure o armazenamento antes de continuar.'); }
    const found = journal.inspect(accountScope).journals.find((item) => item.transactionId === transactionId);
    const expectedKey = account ? characterStoreKeyForAccount(account.nickname, account.createdAt) : '';
    if (!found || found.migrationId !== 'characters.character-store:legacy->1'
      || found.operations.length !== 1 || found.operations[0].key !== expectedKey) {
      return characterMigrationRejected('migration.journal-not-found',
        'A transação não corresponde a uma migração de loja de personagens desta conta.',
        'Inspecione os journals e use o identificador da migração legada correspondente.');
    }
    try {
      return await this.migrationLocks.request(`amandoka-magicka.migration.${accountScope}`, () => {
        if (accountScope !== localAccountScope(this.accounts.account)) return characterMigrationRejected('migration.account-changed',
          'A conta ativa mudou antes da recuperação.', 'Entre novamente na conta proprietária do journal.');
        return journal.recover(accountScope, transactionId, action);
      });
    } catch {
      return characterMigrationRejected('migration.lock-failed',
        'Não foi possível obter o bloqueio exclusivo para recuperar a loja de personagens.',
        'Use um navegador com Web Locks disponível e tente novamente.');
    }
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
    await this.writeStore(store);
    return clone(imported);
  }

  async update(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<CharacterRecord> {
    return this.updateInternal(id, changes, false);
  }

  async updateProgress(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<CharacterRecord> {
    return this.updateInternal(id, changes, true);
  }

  private async updateInternal(id: string, changes: Partial<Omit<CharacterRecord, 'id' | 'createdAt' | 'updatedAt'>>, allowRuleWarnings: boolean,
    expectedUpdatedAt?: string, expectedAccountScope?: string): Promise<CharacterRecord> {
    if (expectedAccountScope && localAccountScope(this.accounts.account) !== expectedAccountScope) {
      throw new CharacterServiceError('A conta ativa mudou; o rascunho não foi gravado em outra conta.', 'concurrent-change');
    }
    const index = await this.catalogIndex();
    const store = await this.readStore(index);
    if (expectedAccountScope && localAccountScope(this.accounts.account) !== expectedAccountScope) {
      throw new CharacterServiceError('A conta ativa mudou; o rascunho não foi gravado em outra conta.', 'concurrent-change');
    }
    const position = store.records.findIndex((record) => record.id === id);
    if (position < 0) throw new CharacterServiceError('Personagem não encontrado.', 'not-found');
    const previous = store.records[position];
    if (expectedUpdatedAt !== undefined && previous.updatedAt !== expectedUpdatedAt) {
      throw new CharacterServiceError('Este rascunho mudou em outra aba. Os dados mais recentes foram preservados; atualize a página antes de continuar.', 'concurrent-change');
    }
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
    if (expectedAccountScope && localAccountScope(this.accounts.account) !== expectedAccountScope) {
      throw new CharacterServiceError('A conta ativa mudou; o rascunho não foi gravado em outra conta.', 'concurrent-change');
    }
    store.records[position] = updated;
    await this.writeStore(store);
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
    await this.writeStore(store);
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
    await this.writeStore(store);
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
    await this.writeStore(store);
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
    await this.writeStore(store);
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
    const raw = this.storage.readRaw(key);
    if (raw.status === 'unavailable') {
      throw new CharacterServiceError('O armazenamento local de personagens está indisponível; nenhum dado foi alterado. Habilite o armazenamento do site e tente novamente.', 'invalid-store');
    }
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') {
      throw new CharacterServiceError('O armazenamento local de personagens está indisponível; nenhum dado foi alterado. Habilite o armazenamento do site e tente novamente.', 'invalid-store');
    }
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') {
      throw new CharacterServiceError('Não foi possível ler personagens; os dados salvos foram preservados. Verifique ou restaure o armazenamento local antes de tentar novamente.', 'invalid-store');
    }
    if (inspected.status === 'missing' && raw.status !== 'missing'
      || inspected.status === 'valid' && raw.status !== 'available') {
      throw new CharacterServiceError('Os personagens mudaram durante a leitura; nenhum dado foi alterado.', 'concurrent-change');
    }
    if (inspected.status === 'valid' && raw.status === 'available') {
      try {
        const envelope = JSON.parse(raw.value) as { schemaVersion?: unknown; payload?: unknown };
        if (envelope.schemaVersion !== 1 || JSON.stringify(envelope.payload) !== JSON.stringify(inspected.payload)) throw new Error();
      } catch {
        throw new CharacterServiceError('Os personagens mudaram durante a leitura; nenhum dado foi alterado.', 'concurrent-change');
      }
    }
    const value = inspected.status === 'valid' ? inspected.payload : null;
    let store: CharacterStoreV1;
    let legacyProjection = false;
    try {
      if (value === null) {
        if (raw.status !== 'missing') throw new Error('O armazenamento mudou durante a leitura.');
        store = { formatVersion: 1, reservedIds: [], records: [] };
      } else if (isCurrentStore(value)) {
        if (raw.status !== 'available') throw new Error('O armazenamento mudou durante a leitura.');
        store = clone(value) as CharacterStoreV1;
      } else if (isLegacyCharacterStore(value)) {
        if (raw.status !== 'available') throw new Error('O armazenamento mudou durante a leitura.');
        store = await this.validateMigratedStore(value, index);
        legacyProjection = true;
      } else store = clone(value) as CharacterStoreV1;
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
    if (legacyProjection) this.storesRequiringExplicitMigration.add(store);
    this.rawSnapshotByStore.set(store, raw.status === 'available' ? raw.value : null);
    return store;
  }

  private async validateMigratedStore(value: unknown, index: CharacterCatalogIndex): Promise<CharacterStoreV1> {
    const store = migrateCharacterStore(value, index.manifest, this.now());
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
    return store;
  }

  private async writeStore(store: CharacterStoreV1): Promise<void> {
    if (this.storesRequiringExplicitMigration.has(store)) throw new CharacterServiceError(
      'A leitura legada permanece apenas em memória; aplique primeiro a prévia explícita de migração.', 'migration-required');
    const expectedRaw = this.rawSnapshotByStore.get(store);
    if (expectedRaw === undefined) throw new CharacterServiceError('O estado do armazenamento não foi capturado; releia os personagens antes de gravar.', 'invalid-store');
    const account = this.requireActiveAccount();
    const scope = localAccountScope(account);
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    if (!scope) throw new CharacterServiceError('A conta local não tem um escopo válido para salvar personagens.', 'invalid-store');
    try {
      await this.migrationLocks.request(`amandoka-magicka.migration.${scope}`, () => {
        if (scope !== localAccountScope(this.accounts.account)) throw new CharacterServiceError(
          'A conta ativa mudou antes da gravação; nenhum personagem foi alterado.', 'concurrent-change');
        const current = this.storage.readRaw(key);
        if (current.status === 'unavailable') throw new CharacterServiceError(
          'O armazenamento de personagens está indisponível; o valor anterior foi preservado.', 'invalid-store');
        const currentRaw = current.status === 'available' ? current.value : null;
        if (currentRaw !== expectedRaw) throw new CharacterServiceError(
          'Os personagens mudaram em outra operação; a gravação concorrente foi recusada.', 'concurrent-change');
        this.storage.set(key, store);
        const persisted = this.storage.readRaw(key);
        if (persisted.status !== 'available') throw new CharacterServiceError(
          'A gravação não pôde ser confirmada; inspecione o armazenamento antes de tentar novamente.', 'invalid-store');
        this.rawSnapshotByStore.set(store, persisted.value);
      });
    } catch (error) {
      if (error instanceof CharacterServiceError) throw error;
      throw new CharacterServiceError('Não foi possível serializar a gravação de personagens com as operações desta conta.', 'invalid-store');
    }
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
function isLegacyCharacterStore(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return value['formatVersion'] === 0 && Array.isArray(value['characters'])
    || value['formatVersion'] === undefined && Array.isArray(value['records']);
}
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function clone<T>(value: T): T { return structuredClone(value); }

function characterMigrationBlocked(code: string, message: string, remedy: string): CharacterStoreMigrationPreview {
  return { status: 'blocked', diagnostics: [{ code, message, remedy }] };
}

function characterMigrationRejected(code: string, message: string, remedy: string): MigrationRunResult {
  return { status: 'rejected', diagnostics: [{ code, message, remedy }] };
}
