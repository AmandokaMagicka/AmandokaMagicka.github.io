import { inject, Injectable } from '@angular/core';
import {
  CONTENT_PACK_FORMAT, CONTENT_PACK_SCHEMA_VERSION, ContentPack, isContentPackId, isContentPackSemVer,
  validateContentPackStructure,
} from '../../../engine/catalog/content-pack-schema';
import { ContentPackIdentity, resolveContentPackSet } from '../../../engine/catalog/content-pack-resolver';
import { ContentPackDiagnostic, ContentPackValidationReport, validateContentPackPipeline } from '../../../engine/catalog/content-pack-validation';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { CatalogDataService } from '../services/catalog-data.service';
import { contentAccountScope } from './content-storage-keys';

export const CONTENT_PACK_LIBRARY_FORMAT = 'amandoka-magicka.local-content-pack-library' as const;
export const CONTENT_PACK_LIBRARY_VERSION = 1 as const;
const MAX_PACKAGES_PER_ACCOUNT = 256;
const MAX_RECOVERY_ARCHIVES = 32;
const DEFAULT_RULES_COMPATIBILITY = Object.freeze({
  systemId: 'dnd-2024',
  rulesVersion: 'SRD 5.2.1',
  engineApi: { minimum: 1, maximumExclusive: 2 },
});
export type EditableContentPack = { -readonly [Key in keyof ContentPack]: ContentPack[Key] };

export interface ManagedContentPack {
  pack: ContentPack;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface ContentPackLibraryV1 {
  format: typeof CONTENT_PACK_LIBRARY_FORMAT;
  formatVersion: typeof CONTENT_PACK_LIBRARY_VERSION;
  packages: readonly ManagedContentPack[];
}
export type ContentPackLibraryStatus = 'ready' | 'sign-in-required' | 'recovery-required' | 'storage-unavailable';
export interface ContentPackLibrarySnapshot {
  status: ContentPackLibraryStatus;
  accountScope: string | null;
  packages: readonly ManagedContentPack[];
  diagnostics: readonly ContentPackDiagnostic[];
  persisted: boolean;
}
export type ContentPackLibraryOperation =
  | { status: 'applied'; snapshot: ContentPackLibrarySnapshot; diagnostics: readonly ContentPackDiagnostic[]; validation?: ManagedContentPackValidation }
  | { status: 'rejected'; snapshot: ContentPackLibrarySnapshot; diagnostics: readonly ContentPackDiagnostic[]; validation?: ManagedContentPackValidation };
export interface ManagedContentPackValidation {
  report: ContentPackValidationReport;
  resolutionReady: boolean;
  diagnostics: readonly ContentPackDiagnostic[];
}
type LibraryRead =
  | { status: 'ready'; scope: string; packages: ManagedContentPack[]; persisted: boolean }
  | { status: 'recovery-required' | 'storage-unavailable'; scope: string; packages: []; diagnostic: ContentPackDiagnostic };

@Injectable({ providedIn: 'root' })
export class LocalContentPackService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);
  private readonly locks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);
  private readonly catalogs = inject(CatalogDataService);

  activeScope(): string | null { return contentAccountScope(this.accounts.account); }

  /** Loads only this account's library. Invalid or future data stays byte-for-byte in storage. */
  load(): ContentPackLibrarySnapshot {
    const scope = this.activeScope();
    if (!scope) return snapshot('sign-in-required', null, [], [diagnostic(
      'package-library.sign-in-required', '$', 'Entre na conta local para gerenciar seus pacotes.',
      'Use a conta que deve guardar esses pacotes neste dispositivo.')], false);
    const read = this.readLibrary(scope);
    if (read.status !== 'ready') return snapshot(read.status, scope, [], [read.diagnostic], false);
    return snapshot('ready', scope, read.packages, [], read.persisted);
  }

  createDraft(author: string): EditableContentPack { return createLocalContentPackDraft(author); }
  duplicateDraft(source: ContentPack, author?: string): EditableContentPack { return duplicateLocalContentPackDraft(source, author); }

  /** Uses the V02 validator and exact-version resolver without activating or executing package effects. */
  async validate(packValue: unknown): Promise<ManagedContentPackValidation> {
    let pack: ContentPack;
    try { pack = validateContentPackStructure(packValue); }
    catch (error) { return invalidValidation(error); }
    const scope = this.activeScope();
    const read = scope ? this.readLibrary(scope) : null;
    if (read && read.status !== 'ready') {
      const item = read.diagnostic;
      return { report: invalidReport([item]), resolutionReady: false, diagnostics: [item] };
    }
    return this.validateAgainst(pack, read?.status === 'ready' ? read.packages.map((entry) => entry.pack) : []);
  }

  /**
   * Saves a new immutable release. Editing an existing release requires its exact base identity;
   * the old bytes remain in the account library for character and campaign pins.
   */
  async saveRelease(packValue: unknown, baseIdentity?: ContentPackIdentity): Promise<ContentPackLibraryOperation> {
    const scope = this.activeScope();
    if (!scope) return this.reject(this.load(), [diagnostic('package-library.sign-in-required', '$',
      'Entre na conta local antes de salvar o pacote.', 'Entre na conta proprietária do conteúdo e tente novamente.')]);

    let pack: ContentPack;
    try { pack = validateContentPackStructure(packValue); }
    catch (error) {
      const validation = invalidValidation(error);
      return this.reject(this.load(), validation.diagnostics, validation);
    }
    if (pack.id === SRD_CONTENT_PACKAGE_ID) return this.reject(this.load(), [diagnostic('package.official-read-only', '$.id',
      'O pacote oficial SRD é protegido e não pode ser salvo como conteúdo personalizado.',
      'Crie um pacote pessoal com uma identidade própria; o conteúdo oficial permanece somente para leitura.')]);
    if (!isContentPackId(pack.id) || !isContentPackSemVer(pack.version)) {
      return this.reject(this.load(), [diagnostic('package.identity-invalid', '$',
        'A identidade ou a versão não segue o contrato do pacote v1.',
        'Use uma identidade UUID v4 e uma versão SemVer válida.')]);
    }
    if (baseIdentity && baseIdentity.packageId !== pack.id) return this.reject(this.load(), [diagnostic(
      'package.identity-immutable', '$.id', 'A identidade de um pacote já salvo não pode ser alterada ao criar uma nova versão.',
      'Duplique o pacote para gerar uma identidade nova.')]);

    try {
      return await this.locks.request('amandoka-magicka.content-pack-library.' + scope, async () => {
        if (scope !== this.activeScope()) return this.reject(this.load(), [diagnostic('package-library.account-changed', '$',
          'A conta ativa mudou antes de salvar.', 'Entre na conta proprietária e repita a operação.')]);
        const latest = this.readLibrary(scope);
        if (latest.status !== 'ready') return this.reject(this.load(), [latest.diagnostic]);
        const base = baseIdentity
          ? latest.packages.find((entry) => entry.pack.id === baseIdentity.packageId && entry.pack.version === baseIdentity.version)
          : undefined;
        if (baseIdentity && !base) return this.reject(this.load(), [diagnostic('package.release-base-missing', '$',
          'A versão que estava aberta não está mais disponível nesta conta.',
          'Reabra a versão salva mais recente; nenhum pacote foi substituído.')]);
        if (!baseIdentity && latest.packages.some((entry) => entry.pack.id === pack.id)) {
          return this.reject(this.load(), [diagnostic('package.id-already-exists', '$.id',
            'Esta identidade já pertence a um pacote salvo.',
            'Abra essa identidade para criar uma nova versão ou duplique o pacote para criar outro.')]);
        }
        if (latest.packages.some((entry) => entry.pack.id === pack.id && entry.pack.version === pack.version)) {
          return this.reject(this.load(), [diagnostic('package.release-exists', '$.version',
            'A versão ' + pack.version + ' já foi salva e não pode ser substituída.',
            'Escolha uma versão nova. A versão existente permanece preservada para seus vínculos.')]);
        }
        if (latest.packages.length >= MAX_PACKAGES_PER_ACCOUNT) return this.reject(this.load(), [diagnostic(
          'package-library.limit', '$.packages', 'A biblioteca local atingiu o limite de ' + MAX_PACKAGES_PER_ACCOUNT + ' versões.',
          'Exporte versões antigas antes de continuar; o arquivamento preserva seus dados.')]);

        const validation = await this.validateAgainst(pack, latest.packages.map((entry) => entry.pack));
        if (!validation.report.structurallyValid) {
          const blocking = validation.diagnostics.filter((item) => item.severity === 'error');
          return this.reject(this.load(), blocking.length ? blocking : validation.diagnostics, validation);
        }
        if (scope !== this.activeScope()) return this.reject(this.load(), [diagnostic('package-library.account-changed', '$',
          'A conta ativa mudou durante a validação.', 'Entre na conta proprietária e repita a operação.')]);

        const now = new Date().toISOString();
        const release: ManagedContentPack = {
          pack: clonePack(pack),
          archived: false,
          createdAt: base ? base.createdAt : now,
          updatedAt: now,
        };
        const written = this.writeStore(scope, [...latest.packages, release]);
        if (!written) return this.reject(this.load(), [diagnostic('package-library.persist-failed', '$',
          'Não foi possível salvar o pacote. Os dados anteriores foram preservados.',
          'Verifique o espaço disponível e as permissões de armazenamento local antes de tentar novamente.')], validation);
        return this.applied(this.load(), validation.diagnostics, validation);
      });
    } catch {
      return this.reject(this.load(), [diagnostic('package-library.lock-unavailable', '$',
        'Não foi possível obter o bloqueio de gravação da biblioteca.',
        'Mantenha a conta ativa e tente novamente; as versões existentes foram preservadas.')]);
    }
  }

  async archive(identity: ContentPackIdentity, archived = true): Promise<ContentPackLibraryOperation> {
    return this.updateArchive(identity, archived);
  }

  async recoverToEmptyLibrary(): Promise<ContentPackLibraryOperation> {
    const scope = this.activeScope();
    if (!scope) return this.reject(this.load(), [diagnostic('package-library.sign-in-required', '$',
      'Entre na conta proprietária para recuperar a biblioteca.',
      'Use a conta que guardava os pacotes neste dispositivo.')]);
    try {
      return await this.locks.request('amandoka-magicka.content-pack-library.' + scope, () => {
        if (scope !== this.activeScope()) return this.reject(this.load(), [diagnostic('package-library.account-changed', '$',
          'A conta ativa mudou durante a recuperação.', 'Entre na conta proprietária e tente novamente.')]);
        const current = this.readLibrary(scope);
        if (current.status === 'ready') return this.reject(this.load(), [diagnostic('package-library.recovery-not-needed', '$',
          'A biblioteca está legível; nenhuma recuperação foi necessária.',
          'Reabra o pacote desejado pela biblioteca atual.')]);
        if (current.status === 'storage-unavailable') return this.reject(this.load(), [current.diagnostic]);
        const raw = this.storage.readRaw(contentPackLibraryStorageKey(scope));
        if (raw.status === 'unavailable') return this.reject(this.load(), [diagnostic('package-library.backup-unavailable', '$',
          'Não foi possível ler os bytes originais para arquivá-los.',
          'Verifique o acesso ao armazenamento; a biblioteca não foi substituída.')]);
        if (raw.status === 'available' && !this.archiveRaw(scope, raw.value)) return this.reject(this.load(), [diagnostic(
          'package-library.backup-failed', '$',
          'Não foi possível criar uma cópia de recuperação; a biblioteca original foi preservada.',
          'Libere espaço local e tente novamente antes de redefinir a biblioteca.')]);
        if (!this.writeStore(scope, [])) return this.reject(this.load(), [diagnostic('package-library.persist-failed', '$',
          'A biblioteca vazia não pôde ser salva. Os bytes originais continuam preservados.',
          'Verifique o armazenamento local; uma cópia de segurança foi criada quando havia conteúdo legível.')]);
        return this.applied(this.load(), [diagnostic('package-library.recovered', '$',
          'Os bytes anteriores foram arquivados e uma biblioteca vazia foi criada.',
          'A cópia original fica no armazenamento local de recuperação desta conta.', 'limitation')]);
      });
    } catch {
      return this.reject(this.load(), [diagnostic('package-library.lock-unavailable', '$',
        'Não foi possível bloquear a biblioteca para recuperá-la.',
        'Tente novamente após confirmar a conta ativa.')]);
    }
  }

  exportJson(packValue: unknown): string {
    const pack = validateContentPackStructure(packValue);
    const json = JSON.stringify(pack, null, 2);
    if (new TextEncoder().encode(json).byteLength > 3_145_728) throw new Error('package-export-too-large');
    const roundTrip = validateContentPackStructure(JSON.parse(json) as unknown);
    if (JSON.stringify(roundTrip) !== JSON.stringify(pack)) throw new Error('package-export-round-trip-failed');
    return json;
  }

  private async validateAgainst(pack: ContentPack, packages: readonly ContentPack[]): Promise<ManagedContentPackValidation> {
    let adapter: SrdCatalogAdapter;
    try { adapter = await this.catalogs.loadSrdAdapter(); }
    catch {
      const item = diagnostic('package.srd-unavailable', '$.dependencies',
        'O pacote oficial SRD não pôde ser carregado para validar o inventário.',
        'Restaure os catálogos oficiais e tente novamente.');
      return { report: invalidReport([item]), resolutionReady: false, diagnostics: [item] };
    }
    const others = packages.filter((candidate) => candidate.id !== pack.id);
    const report = validateContentPackPipeline(pack, { availablePackages: [adapter.contentPack, ...others] });
    const resolution = resolveContentPackSet({
      requestedPackages: [{ packageId: pack.id, version: pack.version }],
      builtinPackages: [adapter.contentPack],
      availablePackages: [...packages.filter((candidate) => candidate.id !== pack.id), pack],
    });
    const validationDiagnostics = resolution.ready
      ? report.diagnostics.filter((item) => !(item.code === 'dependency.builtin-unavailable'
        && item.path.startsWith('$.dependencies')))
      : report.diagnostics;
    return { report, resolutionReady: resolution.ready,
      diagnostics: uniqueDiagnostics([...validationDiagnostics, ...resolution.diagnostics]) };
  }

  private async updateArchive(identity: ContentPackIdentity, archived: boolean): Promise<ContentPackLibraryOperation> {
    const scope = this.activeScope();
    if (!scope) return this.reject(this.load(), [diagnostic('package-library.sign-in-required', '$',
      'Entre na conta local para arquivar ou restaurar pacotes.',
      'Use a conta proprietária dos pacotes neste dispositivo.')]);
    try {
      return await this.locks.request('amandoka-magicka.content-pack-library.' + scope, () => {
        if (scope !== this.activeScope()) return this.reject(this.load(), [diagnostic('package-library.account-changed', '$',
          'A conta ativa mudou antes de arquivar.', 'Entre na conta proprietária e repita a operação.')]);
        const latest = this.readLibrary(scope);
        if (latest.status !== 'ready') return this.reject(this.load(), [latest.diagnostic]);
        const index = latest.packages.findIndex((entry) => entry.pack.id === identity.packageId && entry.pack.version === identity.version);
        if (index < 0) return this.reject(this.load(), [diagnostic('package.release-missing', '$',
          'A versão selecionada não está mais disponível nesta conta.',
          'Atualize a biblioteca antes de repetir a operação.')]);
        const updated = [...latest.packages];
        updated[index] = { ...updated[index], archived, updatedAt: new Date().toISOString() };
        if (!this.writeStore(scope, updated)) return this.reject(this.load(), [diagnostic('package-library.persist-failed', '$',
          'Não foi possível atualizar o arquivo local. As versões anteriores foram preservadas.',
          'Verifique as permissões e o espaço disponível no armazenamento local.')]);
        return this.applied(this.load(), []);
      });
    } catch {
      return this.reject(this.load(), [diagnostic('package-library.lock-unavailable', '$',
        'Não foi possível bloquear a biblioteca para a alteração.',
        'Tente novamente após confirmar a conta ativa.')]);
    }
  }

  private readLibrary(scope: string): LibraryRead {
    const key = contentPackLibraryStorageKey(scope);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') return { status: 'storage-unavailable', scope, packages: [], diagnostic: diagnostic(
      'package-library.storage-unavailable', '$', 'O armazenamento local não está disponível.',
      'Restaure o acesso ao armazenamento antes de abrir ou salvar pacotes.') };
    if (inspected.status === 'missing') return { status: 'ready', scope, packages: [], persisted: false };
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') return {
      status: 'recovery-required', scope, packages: [],
      diagnostic: diagnostic(inspected.status === 'invalid' ? 'package-library.storage-invalid' : 'package-library.storage-incompatible', '$',
        'A biblioteca local está inválida ou pertence a outra versão e foi preservada sem alterações.',
        'Use a recuperação para arquivar os bytes originais antes de criar uma biblioteca vazia.') };
    try {
      const parsed = parseLibrary(inspected.payload);
      return { status: 'ready', scope, packages: [...parsed.packages], persisted: true };
    } catch (error) {
      return { status: 'recovery-required', scope, packages: [], diagnostic: diagnostic('package-library.data-invalid', '$',
        error instanceof Error ? error.message : 'A biblioteca local não corresponde ao contrato.',
        'Use a recuperação para arquivar os bytes originais antes de criar uma biblioteca vazia.') };
    }
  }

  private writeStore(scope: string, packages: readonly ManagedContentPack[]): boolean {
    try {
      const store: ContentPackLibraryV1 = {
        format: CONTENT_PACK_LIBRARY_FORMAT,
        formatVersion: CONTENT_PACK_LIBRARY_VERSION,
        packages: packages.map((entry) => ({
          pack: clonePack(entry.pack), archived: entry.archived, createdAt: entry.createdAt, updatedAt: entry.updatedAt,
        })),
      };
      this.storage.set(contentPackLibraryStorageKey(scope), store);
      const check = this.readLibrary(scope);
      return check.status === 'ready' && check.packages.length === packages.length;
    } catch { return false; }
  }

  private archiveRaw(scope: string, rawValue: string): boolean {
    for (let index = 0; index < MAX_RECOVERY_ARCHIVES; index++) {
      const key = contentPackLibraryStorageKey(scope) + '.recovery.' + Date.now() + '.' + index;
      const existing = this.storage.readRaw(key);
      if (existing.status === 'unavailable') return false;
      if (existing.status === 'missing') {
        try {
          this.storage.set(key, {
            format: 'amandoka-magicka.local-content-pack-library-recovery',
            capturedAt: new Date().toISOString(),
            rawValue,
          });
          return this.storage.inspect<unknown>(key).status === 'valid';
        } catch { return false; }
      }
    }
    return false;
  }

  private applied(
    current: ContentPackLibrarySnapshot,
    diagnostics: readonly ContentPackDiagnostic[],
    validation?: ManagedContentPackValidation,
  ): ContentPackLibraryOperation {
    return { status: 'applied', snapshot: current, diagnostics: Object.freeze([...diagnostics]), ...(validation ? { validation } : {}) };
  }
  private reject(
    current: ContentPackLibrarySnapshot,
    diagnostics: readonly ContentPackDiagnostic[],
    validation?: ManagedContentPackValidation,
  ): ContentPackLibraryOperation {
    return { status: 'rejected', snapshot: current, diagnostics: Object.freeze([...diagnostics]), ...(validation ? { validation } : {}) };
  }
}

export function createLocalContentPackDraft(author: string): EditableContentPack {
  const normalizedAuthor = author.trim().slice(0, 120) || 'Autoria local';
  return {
    format: CONTENT_PACK_FORMAT, schemaVersion: CONTENT_PACK_SCHEMA_VERSION,
    kind: 'content', id: 'urn:amandoka:content-pack:' + uuidV4(), version: '0.1.0',
    name: 'Novo pacote', authors: [normalizedAuthor],
    rulesCompatibility: {
      systemId: DEFAULT_RULES_COMPATIBILITY.systemId, rulesVersion: DEFAULT_RULES_COMPATIBILITY.rulesVersion,
      engineApi: { ...DEFAULT_RULES_COMPATIBILITY.engineApi },
    },
    dependencies: [], records: [],
  };
}

export function duplicateLocalContentPackDraft(source: ContentPack, author?: string): EditableContentPack {
  const copy = clonePack(source);
  return {
    ...copy, id: 'urn:amandoka:content-pack:' + uuidV4(), version: '0.1.0',
    name: (source.name + ' (cópia)').slice(0, 120),
    authors: author?.trim() ? [author.trim().slice(0, 120)] : [...source.authors],
    description: source.description ?? '',
  };
}

export function nextPatchVersion(version: string): string {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) return '0.1.0';
  return match[1] + '.' + match[2] + '.' + (BigInt(match[3]) + 1n).toString();
}

function parseLibrary(value: unknown): ContentPackLibraryV1 {
  if (!isRecord(value) || value['format'] !== CONTENT_PACK_LIBRARY_FORMAT || !Number.isSafeInteger(value['formatVersion'])) {
    throw new Error('A biblioteca não corresponde ao formato de pacotes esperado.');
  }
  if ((value['formatVersion'] as number) > CONTENT_PACK_LIBRARY_VERSION) {
    throw new Error('A biblioteca usa uma versão futura e foi preservada para uma aplicação compatível.');
  }
  if (value['formatVersion'] !== CONTENT_PACK_LIBRARY_VERSION || !exactKeys(value, ['format', 'formatVersion', 'packages'])
    || !Array.isArray(value['packages']) || value['packages'].length > MAX_PACKAGES_PER_ACCOUNT) {
    throw new Error('A biblioteca tem campos inválidos ou excede o limite de versões salvas.');
  }
  const entries: ManagedContentPack[] = [];
  const seen = new Set<string>();
  for (const item of value['packages']) {
    if (!isRecord(item) || !exactKeys(item, ['pack', 'archived', 'createdAt', 'updatedAt'])
      || typeof item['archived'] !== 'boolean' || !validTimestamp(item['createdAt']) || !validTimestamp(item['updatedAt'])) {
      throw new Error('Uma entrada da biblioteca está incompleta e foi preservada.');
    }
    const pack = validateContentPackStructure(item['pack']);
    if (pack.id === SRD_CONTENT_PACKAGE_ID) throw new Error('A biblioteca pessoal contém a identidade reservada do pacote oficial SRD.');
    const identity = pack.id + '\u0000' + pack.version;
    if (seen.has(identity)) throw new Error('A biblioteca contém uma versão duplicada e foi preservada.');
    seen.add(identity);
    entries.push({ pack, archived: item['archived'], createdAt: item['createdAt'], updatedAt: item['updatedAt'] });
  }
  return { format: CONTENT_PACK_LIBRARY_FORMAT, formatVersion: CONTENT_PACK_LIBRARY_VERSION, packages: entries };
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).sort().join('|') === [...keys].sort().join('|');
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
function clonePack(pack: ContentPack): EditableContentPack { return JSON.parse(JSON.stringify(pack)) as EditableContentPack; }
function uuidV4(): string {
  const provider = globalThis.crypto;
  if (!provider?.getRandomValues) throw new Error('secure-random-unavailable');
  const bytes = provider.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-'
    + hex.slice(16, 20) + '-' + hex.slice(20);
}
export function contentPackLibraryStorageKey(scope: string): string {
  return 'amandoka-magicka.local-content-packs.' + scope;
}
function snapshot(
  status: ContentPackLibraryStatus,
  scope: string | null,
  packages: readonly ManagedContentPack[],
  diagnostics: readonly ContentPackDiagnostic[],
  persisted: boolean,
): ContentPackLibrarySnapshot {
  return Object.freeze({ status, accountScope: scope, packages: Object.freeze([...packages]),
    diagnostics: Object.freeze([...diagnostics]), persisted });
}
function diagnostic(
  code: string, path: string, message: string, remedy: string,
  severity: ContentPackDiagnostic['severity'] = 'error',
): ContentPackDiagnostic { return { code, severity, path, message, remedy }; }
function invalidReport(diagnostics: readonly ContentPackDiagnostic[]): ContentPackValidationReport {
  return {
    structuralStatus: 'invalid', compatibilityStatus: 'not-evaluated', dependencyStatus: 'not-evaluated',
    referenceStatus: 'not-evaluated', mechanicsStatus: 'not-evaluated', structurallyValid: false,
    dependenciesSatisfied: null, referencesResolved: null, mechanicallyExecutable: false, diagnostics,
  };
}
function invalidValidation(error: unknown): ManagedContentPackValidation {
  const issues = error instanceof Error && 'issues' in error
    ? (error as Error & { issues: readonly { code: string; path: string; message: string }[] }).issues
    : [];
  const diagnostics = issues.length
    ? issues.map((issue) => diagnostic(issue.code, issue.path, issue.message, 'Revise os campos indicados pelo formulário.'))
    : [diagnostic('package.schema-invalid', '$', 'O pacote não corresponde ao schema v1.',
      'Revise os campos do formulário antes de salvar ou exportar.')];
  return { report: invalidReport(diagnostics), resolutionReady: false, diagnostics };
}
function uniqueDiagnostics(values: readonly ContentPackDiagnostic[]): ContentPackDiagnostic[] {
  const seen = new Set<string>();
  return values.filter((item) => {
    const key = item.code + '\u0000' + item.path + '\u0000' + item.message;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
