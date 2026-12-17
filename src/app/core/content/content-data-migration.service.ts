import { inject, Injectable } from '@angular/core';
import {
  MigrationDiagnostic, MigrationJournalInspection, MigrationPlan, MigrationRunResult,
  RecoverableMigrationJournal,
} from '../../../engine/storage/recoverable-migration-journal';
import { isContentPackId, isContentPackSemVer } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import {
  CONTENT_USAGE_BINDING_SCHEMA_VERSION, CONTENT_USAGE_BINDING_STORE_FORMAT, createContentUsageBindingStore,
} from '../../../engine/catalog/content-usage-bindings';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { migrationAttemptId } from '../storage/migration-attempt-id';
import { ActiveContentSetService } from './active-content-set.service';
import {
  activeContentSelectionStorageKey, contentAccountScope, contentUsageBindingsStorageKey,
} from './content-storage-keys';

const STORAGE_ENVELOPE_VERSION = 1;
const ACTIVE_SELECTION_FORMAT = 'amandoka-magicka.active-content-selection';
const ACTIVE_SELECTION_VERSION = 1;
const MAX_MIGRATIONS_PER_PREVIEW = 32;

export type ContentMigrationArea = 'active-content-selection' | 'content-usage-bindings';

/** A code-owned migration step. Source/output versions and shapes are always checked by preview. */
export interface ContentMigrationDefinition {
  id: string;
  area: ContentMigrationArea;
  fromVersion: number;
  toVersion: number;
  readVersion(payload: unknown): number | null;
  validateSource(payload: unknown): boolean;
  migrate(payload: unknown): unknown;
}

export interface ContentMigrationPreviewChange {
  area: ContentMigrationArea;
  key: string;
  fromVersion: number;
  toVersion: number;
  migrationIds: readonly string[];
  changedPaths: readonly string[];
  pinsAndReferencesChanged: boolean;
}

export type ContentMigrationPreview =
  | { status: 'ready'; previewId: string; accountScope: string; transactionId: string; plan: MigrationPlan;
      changes: readonly ContentMigrationPreviewChange[]; requiresAcknowledgement: boolean; diagnostics: readonly MigrationDiagnostic[] }
  | { status: 'blocked'; diagnostics: readonly MigrationDiagnostic[] };

export { EXCLUSIVE_DATA_LOCK_PROVIDER as CONTENT_MIGRATION_LOCK_PROVIDER } from '../storage/exclusive-data-lock';

/**
 * Explicit migration facade for V02 active-package selection and versioned owner bindings.
 * CharacterRecord and campaign-save v1 stay outside its writable key allowlist.
 */
@Injectable({ providedIn: 'root' })
export class ContentDataMigrationService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);
  private readonly activeContent = inject(ActiveContentSetService);
  private readonly locks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);
  private readonly definitions = new Map<string, ContentMigrationDefinition>();
  private readonly previews = new Map<string, ContentMigrationPreview & { status: 'ready' }>();
  private previewSequence = 0;

  /** Registers immutable application code; persisted records cannot supply migration functions. */
  registerMigration(definition: ContentMigrationDefinition): void {
    if (!isDefinition(definition)) throw new Error('migration-definition-invalid');
    if (this.definitions.has(definition.id)) throw new Error('migration-definition-duplicate');
    this.definitions.set(definition.id, Object.freeze({ ...definition }));
  }

  /** Creates diagnostics and a byte-preserving preview. This method never writes storage. */
  preview(migrationIds: readonly string[]): ContentMigrationPreview {
    const scope = contentAccountScope(this.accounts.account);
    if (!scope) return blocked('migration.sign-in-required',
      'Entre na conta local proprietária dos dados antes de pré-visualizar uma migração.',
      'Use a mesma conta local que possui os pacotes e vínculos.');
    if (!Array.isArray(migrationIds) || migrationIds.length === 0 || migrationIds.length > MAX_MIGRATIONS_PER_PREVIEW
      || new Set(migrationIds).size !== migrationIds.length) return blocked('migration.selection-invalid',
      `Escolha de 1 a ${MAX_MIGRATIONS_PER_PREVIEW} migrações explícitas, sem duplicatas.`,
      'Revise os IDs de migração registrados no código.');

    const definitions = migrationIds.map((id) => this.definitions.get(id));
    if (definitions.some((item) => !item)) return blocked('migration.definition-unavailable',
      'Uma migração solicitada não está registrada nesta versão do aplicativo.',
      'Preserve os dados e use a versão do aplicativo que contém a migração correspondente.');
    const steps = definitions as ContentMigrationDefinition[];
    const transactionId = `content.${migrationIds.join('.')}.${migrationAttemptId()}`;
    if (!/^[a-zA-Z0-9._-]{1,120}$/.test(transactionId)) return blocked('migration.identity-invalid',
      'O conjunto de migrações excede o limite para um identificador de transação.',
      'Divida a operação em prévias menores, sem combinar steps não relacionados.');

    const byArea = new Map<ContentMigrationArea, ContentMigrationDefinition[]>();
    for (const step of steps) byArea.set(step.area, [...(byArea.get(step.area) ?? []), step]);
    const changes: MigrationPlan['changes'][number][] = [];
    const summaries: ContentMigrationPreviewChange[] = [];
    const diagnostics: MigrationDiagnostic[] = [];
    let requiresAcknowledgement = false;

    for (const [area, areaSteps] of byArea) {
      const key = this.keyFor(area, scope);
      const rawInspection = this.storage.readRaw(key);
      if (rawInspection.status !== 'available') {
        diagnostics.push(rawInspection.status === 'unavailable'
          ? migrationDiagnostic('migration.storage-unavailable',
            'A origem não pôde ser lida; nenhum dado foi alterado.', 'Restaure o armazenamento local e gere outra prévia.', key)
          : migrationDiagnostic('migration.source-missing',
            'Não existe um agregado desta área para migrar; a leitura não criará dados automaticamente.',
            'Crie ou restaure o agregado pela operação própria antes de migrá-lo.', key));
        continue;
      }
      const envelope = parseEnvelope(rawInspection.value, key);
      if (!envelope.ok) { diagnostics.push(envelope.diagnostic); continue; }

      let payload: unknown = cloneJson(envelope.payload);
      const sourcePayload = cloneJson(payload);
      let fromVersion: number | null = null;
      let currentVersion: number | null = null;
      let failed = false;
      for (const definition of areaSteps) {
        if (!hasExpectedFormat(area, payload)) {
          diagnostics.push(migrationDiagnostic('migration.record-invalid',
            `O payload da chave não pertence ao contrato ${area} e foi preservado.`,
            'Confirme a chave e o formato de origem antes de propor uma migração.', key));
          failed = true;
          break;
        }
        const version = definition.readVersion(payload);
        if (version !== definition.fromVersion) {
          diagnostics.push(migrationDiagnostic('migration.version-incompatible',
            `A versão encontrada (${version ?? 'desconhecida'}) não corresponde à origem ${definition.fromVersion} da migração ${definition.id}.`,
            'Não altere pins ou referências implicitamente; selecione uma cadeia de migração compatível.', key));
          failed = true;
          break;
        }
        if (!definition.validateSource(payload)) {
          diagnostics.push(migrationDiagnostic('migration.record-invalid',
            `O agregado ${area} não passou pela validação da migração ${definition.id} e foi preservado.`,
            'Corrija ou recupere o registro antes de transformá-lo.', key));
          failed = true;
          break;
        }
        if (currentVersion === null) fromVersion = version;
        else if (version !== currentVersion) {
          diagnostics.push(migrationDiagnostic('migration.chain-invalid',
            `A cadeia de ${area} não conecta a versão ${currentVersion} à origem ${version}.`,
            'Ordene as migrações em uma cadeia explícita sem saltos.', key));
          failed = true;
          break;
        }
        try {
          payload = definition.migrate(cloneJson(payload));
          currentVersion = definition.readVersion(payload);
        } catch {
          diagnostics.push(migrationDiagnostic('migration.transform-failed',
            `A migração ${definition.id} falhou durante a prévia; nenhum dado foi alterado.`,
            'Corrija e versione a função de transformação antes de aplicá-la.', key));
          failed = true;
          break;
        }
        if (currentVersion !== definition.toVersion || !hasExpectedFormat(area, payload)) {
          diagnostics.push(migrationDiagnostic('migration.target-invalid',
            `A migração ${definition.id} não produziu o formato ${area} na versão declarada ${definition.toVersion}.`,
            'Valide o formato e a versão declarada antes de encadear outra migração.', key));
          failed = true;
          break;
        }
      }
      if (failed || fromVersion === null || currentVersion === null) continue;
      if (currentVersion !== supportedVersion(area) || !isValidCurrentPayload(area, payload)) {
        diagnostics.push(migrationDiagnostic('migration.target-invalid',
          `A cadeia de ${area} não terminou em um agregado válido na versão suportada ${supportedVersion(area)}.`,
          'Complete a cadeia explícita até a versão que os leitores atuais conseguem carregar.', key));
        continue;
      }
      let afterRaw: string;
      try { afterRaw = JSON.stringify({ schemaVersion: STORAGE_ENVELOPE_VERSION, payload }); }
      catch {
        diagnostics.push(migrationDiagnostic('migration.target-invalid', 'O destino não pôde ser serializado como JSON.',
          'Retorne somente dados JSON simples da migração.', key));
        continue;
      }
      if (afterRaw === rawInspection.value) {
        diagnostics.push(migrationDiagnostic('migration.no-op', 'A migração não alterou o agregado serializado.',
          'Remova a migração ou produza uma transformação versionada real.', key));
        continue;
      }
      const changedPaths = changedObjectPaths(sourcePayload, payload);
      const sensitive = area === 'active-content-selection'
        ? changedPaths.some((path) => isWithinPath(path, '$.selectedPackages'))
        : changedPaths.some((path) => ['$.packages', '$.records', '$.legacyReferences'].some((prefix) => isWithinPath(path, prefix)));
      requiresAcknowledgement ||= sensitive;
      changes.push({ key, beforeRaw: rawInspection.value, afterRaw });
      summaries.push({ area, key, fromVersion, toVersion: currentVersion,
        migrationIds: areaSteps.map((item) => item.id), changedPaths, pinsAndReferencesChanged: sensitive });
    }

    if (diagnostics.length || !changes.length) return { status: 'blocked', diagnostics: diagnostics.length ? diagnostics : [
      migrationDiagnostic('migration.operations-empty', 'A prévia não contém transformações aplicáveis.',
        'Inspecione a origem e escolha migrações que se apliquem aos dados existentes.'),
    ] };
    const plan: MigrationPlan = { accountScope: scope, transactionId, migrationId: migrationIds.join(' -> '), changes };
    const journal = this.journal();
    if (!journal) return blocked('migration.storage-unavailable',
      'O armazenamento local não está disponível para inspecionar o journal.',
      'Restaure o armazenamento antes de gerar uma prévia aplicável.');
    const journalDiagnostics = journal.preview(plan);
    if (journalDiagnostics.length) return { status: 'blocked', diagnostics: journalDiagnostics };

    const previewId = `${transactionId}.${++this.previewSequence}`;
    const preview: ContentMigrationPreview & { status: 'ready' } = {
      status: 'ready', previewId, accountScope: scope, transactionId, plan,
      changes: summaries, requiresAcknowledgement, diagnostics: [],
    };
    this.previews.set(previewId, preview);
    return preview;
  }

  /** Applies only a reviewed, still-current preview while holding an origin-wide account lock. */
  async apply(previewId: string, options: { acknowledgePinsAndReferences?: boolean } = {}): Promise<MigrationRunResult> {
    const preview = this.previews.get(previewId);
    if (!preview) return rejected('migration.preview-expired',
      'A prévia não existe mais nesta sessão.', 'Gere uma nova prévia e revise seus diagnósticos.');
    if (preview.requiresAcknowledgement && options.acknowledgePinsAndReferences !== true) {
      return rejected('migration.explicit-review-required',
        'A migração alteraria pins, versões ou referências e aguarda reconhecimento explícito.',
        'Revise os caminhos alterados e repita apply com reconhecimento explícito.');
    }
    if (contentAccountScope(this.accounts.account) !== preview.accountScope) return rejected('migration.account-changed',
      'A conta ativa mudou; nenhum dado de outra conta foi alterado.', 'Entre novamente na conta proprietária e gere outra prévia.');
    if (!this.locks.supportsCrossContext) return rejected('migration.lock-unavailable',
      'Este navegador não oferece bloqueio entre abas; a migração não começou.',
      'Abra a aplicação em um contexto seguro com Web Locks disponível e tente novamente.');
    const journal = this.journal();
    if (!journal) return rejected('migration.storage-unavailable',
      'O armazenamento local está indisponível.', 'Restaure o armazenamento e tente novamente.');

    let result: MigrationRunResult;
    try {
      result = await this.locks.request(`amandoka-magicka.migration.${preview.accountScope}`, () => {
        if (contentAccountScope(this.accounts.account) !== preview.accountScope) {
          return rejected('migration.account-changed', 'A conta ativa mudou antes do commit.',
            'Gere uma nova prévia para a conta ativa.');
        }
        return journal.run(preview.plan);
      });
    } catch (error) {
      return rejected(error instanceof Error && error.message === 'web-locks-unavailable'
        ? 'migration.lock-unavailable' : 'migration.lock-failed',
      'Não foi possível obter o bloqueio exclusivo entre abas; nenhuma migração começou.',
      'Use um navegador com Web Locks disponível e tente novamente.');
    }
    if (result.status === 'committed' || result.status === 'already-committed') {
      if (preview.changes.some((change) => change.area === 'active-content-selection')) await this.activeContent.refresh();
    }
    return result;
  }

  /** Inspects journals only for the currently authenticated local account. */
  inspect(): MigrationJournalInspection {
    const scope = contentAccountScope(this.accounts.account);
    if (!scope) return { status: 'available', journals: [], diagnostics: [migrationDiagnostic('migration.sign-in-required',
      'Entre na conta local para inspecionar journals de migração.', 'Use a conta proprietária dos dados.')] };
    const journal = this.journal();
    return journal ? journal.inspect(scope) : { status: 'unavailable', journals: [], diagnostics: [migrationDiagnostic(
      'migration.storage-unavailable', 'O armazenamento local não está disponível.',
      'Restaure o armazenamento antes de inspecionar migrações.')] };
  }

  /** Recovery is always an explicit account-scoped resume or rollback operation. */
  async recover(transactionId: string, action: 'resume' | 'rollback'): Promise<MigrationRunResult> {
    const scope = contentAccountScope(this.accounts.account);
    if (!scope) return rejected('migration.sign-in-required',
      'Entre na conta local proprietária da operação antes de recuperá-la.', 'Use a conta original do journal.');
    if (!this.locks.supportsCrossContext) return rejected('migration.lock-unavailable',
      'Este navegador não oferece bloqueio entre abas; a recuperação não começou.',
      'Abra a aplicação em um contexto seguro com Web Locks disponível e tente novamente.');
    const journal = this.journal();
    if (!journal) return rejected('migration.storage-unavailable',
      'O armazenamento local está indisponível.', 'Restaure o armazenamento antes de recuperar a transação.');
    let affectedActiveSelection = false;
    const pending = journal.inspect(scope).journals.find((item) => item.transactionId === transactionId);
    affectedActiveSelection = pending?.operations.some((item) => item.key === activeContentSelectionStorageKey(scope)) ?? false;
    let result: MigrationRunResult;
    try {
      result = await this.locks.request(`amandoka-magicka.migration.${scope}`, () => {
        if (contentAccountScope(this.accounts.account) !== scope) return rejected('migration.account-changed',
          'A conta ativa mudou antes da recuperação.', 'Entre novamente na conta proprietária do journal.');
        return journal.recover(scope, transactionId, action);
      });
    } catch {
      return rejected('migration.lock-unavailable', 'Não foi possível obter o bloqueio entre abas.',
        'Use um navegador com Web Locks disponível e tente novamente.');
    }
    if (affectedActiveSelection && (result.status === 'committed' || result.status === 'already-committed' || result.status === 'rolled-back')) {
      await this.activeContent.refresh();
    }
    return result;
  }

  private keyFor(area: ContentMigrationArea, scope: string): string {
    return area === 'active-content-selection'
      ? activeContentSelectionStorageKey(scope)
      : contentUsageBindingsStorageKey(scope);
  }

  private journal(): RecoverableMigrationJournal | null {
    try { return new RecoverableMigrationJournal(localStorage); }
    catch { return null; }
  }
}

function parseEnvelope(raw: string, key: string): { ok: true; payload: unknown } | { ok: false; diagnostic: MigrationDiagnostic } {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return { ok: false, diagnostic: migrationDiagnostic('migration.record-invalid',
    'O registro está corrompido e foi preservado sem tentativa de conversão.',
    'Recupere uma cópia válida antes de migrar este agregado.', key) }; }
  if (!isRecord(parsed) || Object.keys(parsed).sort().join('|') !== 'payload|schemaVersion'
    || !Number.isSafeInteger(parsed['schemaVersion'])) return { ok: false, diagnostic: migrationDiagnostic(
    'migration.envelope-invalid', 'O envelope está inválido e foi preservado.',
    'Use uma cópia que respeite o contrato LocalStorage v1.', key) };
  if (parsed['schemaVersion'] !== STORAGE_ENVELOPE_VERSION) return { ok: false, diagnostic: migrationDiagnostic(
    'migration.version-incompatible', 'O envelope usa uma versão incompatível e foi preservado.',
    'Use uma versão compatível do aplicativo; não regrave o envelope automaticamente.', key) };
  if (!Object.prototype.hasOwnProperty.call(parsed, 'payload')) return { ok: false, diagnostic: migrationDiagnostic(
    'migration.envelope-invalid', 'O envelope não contém payload.', 'Recupere uma cópia válida antes de migrar.', key) };
  return { ok: true, payload: parsed['payload'] };
}

function isValidCurrentPayload(area: ContentMigrationArea, payload: unknown): boolean {
  if (area === 'active-content-selection') {
    if (!isRecord(payload) || payload['format'] !== ACTIVE_SELECTION_FORMAT || payload['formatVersion'] !== ACTIVE_SELECTION_VERSION
      || !Array.isArray(payload['selectedPackages']) || payload['selectedPackages'].length < 1 || payload['selectedPackages'].length > 256) return false;
    const seen = new Set<string>();
    let srdCount = 0;
    for (const item of payload['selectedPackages']) {
      if (!isRecord(item) || Object.keys(item).sort().join('|') !== 'packageId|version'
        || !isContentPackId(item['packageId']) || !isContentPackSemVer(item['version']) || seen.has(item['packageId'])) return false;
      seen.add(item['packageId']);
      if (item['packageId'] === SRD_CONTENT_PACKAGE_ID) {
        srdCount++;
        if (item['version'] !== '1.0.0') return false;
      }
    }
    return srdCount === 1;
  }
  try {
    const store = createContentUsageBindingStore(payload);
    return store.format === CONTENT_USAGE_BINDING_STORE_FORMAT && store.schemaVersion === CONTENT_USAGE_BINDING_SCHEMA_VERSION;
  } catch { return false; }
}

function supportedVersion(area: ContentMigrationArea): number {
  return area === 'active-content-selection' ? ACTIVE_SELECTION_VERSION : CONTENT_USAGE_BINDING_SCHEMA_VERSION;
}

function hasExpectedFormat(area: ContentMigrationArea, payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  return payload['format'] === (area === 'active-content-selection'
    ? ACTIVE_SELECTION_FORMAT : CONTENT_USAGE_BINDING_STORE_FORMAT);
}

function isWithinPath(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}.`) || path.startsWith(`${root}[`);
}

function changedObjectPaths(before: unknown, after: unknown, path = '$', output: string[] = []): string[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return output;
  if (output.length >= 256) return output;
  if (isRecord(before) && isRecord(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of [...keys].sort()) changedObjectPaths(before[key], after[key], `${path}.${key}`, output);
  } else if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    for (let index = 0; index < before.length; index++) changedObjectPaths(before[index], after[index], `${path}[${index}]`, output);
  } else output.push(path);
  return output;
}

function isDefinition(value: unknown): value is ContentMigrationDefinition {
  if (!isRecord(value) || typeof value['id'] !== 'string' || !/^[a-zA-Z0-9._-]{1,100}$/.test(value['id'])
    || !['active-content-selection', 'content-usage-bindings'].includes(String(value['area']))
    || !Number.isSafeInteger(value['fromVersion']) || !Number.isSafeInteger(value['toVersion'])
    || Number(value['fromVersion']) < 0 || Number(value['toVersion']) !== Number(value['fromVersion']) + 1
    || typeof value['readVersion'] !== 'function' || typeof value['validateSource'] !== 'function'
    || typeof value['migrate'] !== 'function') return false;
  return true;
}

function cloneJson(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function migrationDiagnostic(code: string, message: string, remedy: string, key?: string): MigrationDiagnostic {
  return { code, message, remedy, ...(key ? { key } : {}) };
}

function blocked(code: string, message: string, remedy: string): ContentMigrationPreview {
  return { status: 'blocked', diagnostics: [migrationDiagnostic(code, message, remedy)] };
}

function rejected(code: string, message: string, remedy: string): MigrationRunResult {
  return { status: 'rejected', diagnostics: [migrationDiagnostic(code, message, remedy)] };
}
