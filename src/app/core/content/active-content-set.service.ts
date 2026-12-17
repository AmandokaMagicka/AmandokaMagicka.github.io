import { inject, Injectable, signal } from '@angular/core';
import { ContentPack, CURRENT_CONTENT_PACK_COMPATIBILITY, getContentPackCompatibilityIssues, isContentPackId, isContentPackSemVer, validateContentPackStructure } from '../../../engine/catalog/content-pack-schema';
import { classifyContentNamespace, ContentNamespace, SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { ContentPackDiagnostic } from '../../../engine/catalog/content-pack-validation';
import { ContentPackIdentity, ContentPackResolutionPlan, resolveContentPackSet } from '../../../engine/catalog/content-pack-resolver';
import { SrdCatalogAdapter, SRD_CONTENT_PACKAGE_DESCRIPTOR } from '../../../engine/catalog/srd-content-pack';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService, StorageInspection } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { activeContentSelectionStorageKey, contentAccountScope } from './content-storage-keys';

const ACTIVE_SELECTION_FORMAT = 'amandoka-magicka.active-content-selection';
const ACTIVE_SELECTION_VERSION = 1;
const DEFAULT_SELECTION: readonly ContentPackIdentity[] = Object.freeze([
  Object.freeze({ packageId: SRD_CONTENT_PACKAGE_ID, version: SRD_CONTENT_PACKAGE_DESCRIPTOR.version }),
]);

export interface ActiveContentSelectionV1 {
  format: typeof ACTIVE_SELECTION_FORMAT;
  formatVersion: typeof ACTIVE_SELECTION_VERSION;
  selectedPackages: readonly ContentPackIdentity[];
}

export type ActiveContentSetStatus = 'loading' | 'ready' | 'blocked' | 'recovery-required' | 'unavailable';
export type ActiveContentPersistenceStatus = 'default' | 'persisted' | 'invalid' | 'incompatible' | 'unavailable' | 'write-failed' | 'memory-only';
export type ActiveContentActivationStatus = 'active' | 'selected-blocked' | 'available' | 'unavailable' | 'incompatible';

export interface ActiveContentPackageView extends ContentPackIdentity {
  name: string;
  description?: string;
  authors: readonly string[];
  dependencies: readonly ContentPackIdentity[];
  conflicts: readonly { packageId: string; reason?: string }[];
  rulesCompatibility?: ContentPack['rulesCompatibility'];
  source: 'native' | 'personal';
  namespace: ContentNamespace;
  available: boolean;
  selected: boolean;
  active: boolean;
  activationStatus: ActiveContentActivationStatus;
  defaultActive: boolean;
  editable: boolean;
  derivationAllowed: boolean;
  mechanicallyExecutable: false;
  diagnostics: readonly ContentPackDiagnostic[];
}

export interface ActiveContentSetSnapshot {
  status: ActiveContentSetStatus;
  persistence: ActiveContentPersistenceStatus;
  accountScope: string | null;
  selectedPackages: readonly ContentPackIdentity[];
  activePackages: readonly ContentPackIdentity[];
  loadOrder: readonly ContentPackIdentity[];
  availablePackages: readonly ActiveContentPackageView[];
  requestedPlan?: ContentPackResolutionPlan;
  activePlan?: ContentPackResolutionPlan;
  mechanicallyExecutable: false;
  diagnostics: readonly ContentPackDiagnostic[];
}

export type ActiveContentSetOperationResult =
  | { status: 'applied'; state: ActiveContentSetSnapshot }
  | { status: 'rejected'; state: ActiveContentSetSnapshot; diagnostics: readonly ContentPackDiagnostic[] };

interface ParsedSelection { ok: true; value: ActiveContentSelectionV1; }
interface InvalidSelection { ok: false; status: 'invalid' | 'incompatible'; diagnostic: ContentPackDiagnostic; }
type SelectionParseResult = ParsedSelection | InvalidSelection;

/**
 * Account-scoped, transactional selection of exact content-pack releases. The SRD remains
 * mandatory and active because the current character and rules consumers still use it.
 */
@Injectable({ providedIn: 'root' })
export class ActiveContentSetService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);
  private readonly mutationLocks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);
  private readonly catalogs = inject(CatalogDataService);
  private readonly snapshotSignal = signal<ActiveContentSetSnapshot>(emptySnapshot());
  private readonly inventoryByScope = new Map<string, readonly ContentPack[]>();
  private adapter?: SrdCatalogAdapter;
  private generation = 0;
  private readonly removeSessionListener: () => void;

  readonly state = this.snapshotSignal.asReadonly();

  constructor() {
    this.removeSessionListener = this.accounts.onSessionChange(() => {
      if (!this.accounts.signedIn) this.inventoryByScope.clear();
      void this.refresh();
    });
    void this.refresh();
  }

  ngOnDestroy(): void {
    this.generation++;
    this.removeSessionListener();
  }

  /** Reloads the persisted selection without deleting malformed or incompatible bytes. */
  async refresh(): Promise<ActiveContentSetSnapshot> {
    const generation = ++this.generation;
    const scope = this.activeScope();
    this.snapshotSignal.set({ ...emptySnapshot(), status: 'loading', accountScope: scope });

    try {
      this.adapter = await this.catalogs.loadSrdAdapter();
    } catch {
      if (generation === this.generation && scope === this.activeScope()) {
        this.snapshotSignal.set({
          ...emptySnapshot(), status: 'unavailable', persistence: scope ? 'unavailable' : 'default', accountScope: scope,
          diagnostics: [diagnostic('package.srd-unavailable', 'error', '$',
            'O pacote nativo D&D — SRD 5.2.1 não pôde ser carregado; nenhum pacote foi ativado.',
            'Tente recarregar os catálogos oficiais. A seleção persistida foi preservada.')],
        });
      }
      return this.snapshotSignal();
    }

    if (generation !== this.generation || scope !== this.activeScope()) return this.snapshotSignal();
    const available = this.personalFor(scope);
    if (!scope) {
      const plan = this.resolve(DEFAULT_SELECTION, available);
      const next = plan.ready
        ? this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan, 'ready', 'default', [])
        : this.makeSnapshot(scope, DEFAULT_SELECTION, plan, undefined, 'unavailable', 'default', plan.diagnostics);
      this.snapshotSignal.set(next);
      return next;
    }

    const key = this.storageKey(scope);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'missing') {
      const plan = this.resolve(DEFAULT_SELECTION, available);
      if (!plan.ready) {
        const next = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, undefined, 'unavailable', 'default', plan.diagnostics);
        this.snapshotSignal.set(next);
        return next;
      }
      let persistence: ActiveContentPersistenceStatus = 'persisted';
      const writeDiagnostics: ContentPackDiagnostic[] = [];
      try { this.storage.set(key, makeSelection(DEFAULT_SELECTION)); }
      catch {
        persistence = 'write-failed';
        writeDiagnostics.push(diagnostic('selection.persist-failed', 'warning', '$',
          'A configuração padrão está ativa nesta sessão, mas não pôde ser salva.',
          'Verifique o armazenamento local do navegador; o SRD continua ativo e a configuração poderá ser salva novamente.'));
      }
      const next = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan, 'ready', persistence, writeDiagnostics);
      this.snapshotSignal.set(next);
      return next;
    }

    if (inspected.status === 'unavailable') {
      const plan = this.resolve(DEFAULT_SELECTION, available);
      const next = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan.ready ? plan : undefined, 'recovery-required', 'unavailable', [
        diagnostic('selection.storage-unavailable', 'error', '$',
          'A configuração de pacotes não pôde ser lida; os bytes existentes foram preservados.',
          'Restaure o armazenamento local do navegador. O conjunto em memória mantém apenas o SRD obrigatório.'),
      ]);
      this.snapshotSignal.set(next);
      return next;
    }

    if (inspected.status === 'invalid' || inspected.status === 'incompatible') {
      const plan = this.resolve(DEFAULT_SELECTION, available);
      const severity = 'error' as const;
      const code = inspected.status === 'invalid' ? 'selection.data-invalid' : 'selection.storage-incompatible';
      const message = inspected.status === 'invalid'
        ? 'A configuração persistida está malformada e foi preservada.'
        : 'A configuração usa uma versão de envelope incompatível e foi preservada.';
      const next = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan.ready ? plan : undefined, 'recovery-required', inspected.status, [
        diagnostic(code, severity, '$', message, 'Use “Restaurar configuração padrão” para arquivar os bytes atuais e gravar somente o SRD.'),
      ]);
      this.snapshotSignal.set(next);
      return next;
    }

    const parsed = parseSelection(inspected);
    if (!parsed.ok) {
      const plan = this.resolve(DEFAULT_SELECTION, available);
      const next = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan.ready ? plan : undefined, 'recovery-required', parsed.status, [parsed.diagnostic]);
      this.snapshotSignal.set(next);
      return next;
    }

    const requestedPlan = this.resolve(parsed.value.selectedPackages, available);
    if (!requestedPlan.ready) {
      const fallback = this.resolve(DEFAULT_SELECTION, available);
      const diagnostics = [diagnostic('selection.packages-blocked', 'warning', '$.selectedPackages',
          'A seleção foi preservada, mas uma ou mais dependências estão indisponíveis ou incompatíveis. Somente o SRD permanece efetivamente ativo.',
          'Disponibilize as versões exatas selecionadas ou desative os pacotes bloqueados depois de revisar suas dependências.')];
      const next = this.makeSnapshot(scope, parsed.value.selectedPackages, requestedPlan, fallback.ready ? fallback : undefined,
        'blocked', 'persisted', diagnostics);
      this.snapshotSignal.set(next);
      return next;
    }

    const next = this.makeSnapshot(scope, parsed.value.selectedPackages, requestedPlan, requestedPlan, 'ready', 'persisted', []);
    this.snapshotSignal.set(next);
    return next;
  }

  /** Pure, account-scoped package resolution for owner bindings and compatibility previews. */
  previewPackages(requests: readonly ContentPackIdentity[]): ContentPackResolutionPlan {
    if (!this.adapter) return resolveContentPackSet({
      requestedPackages: [DEFAULT_SELECTION[0]], availablePackages: [],
    });
    return this.resolve(requests, this.personalFor(this.activeScope()));
  }

  /** Returns only a release already available to this account or the trusted native registry. */
  getAvailablePackageRelease(identity: ContentPackIdentity): ContentPack | undefined {
    return this.allAvailableFor(this.activeScope()).find((pack) => pack.id === identity.packageId && pack.version === identity.version);
  }

  /** Makes a validated personal inventory available to this account in memory. Package bytes are not persisted in V02-07. */
  async updateAvailablePackages(packages: readonly unknown[]): Promise<ActiveContentSetOperationResult> {
    const unavailable = await this.ensureLoaded();
    if (unavailable) return this.reject([unavailable]);
    const scope = this.activeScope();
    if (!scope) return this.reject([diagnostic('selection.sign-in-required', 'error', '$',
      'Entre na conta local para disponibilizar pacotes pessoais.', 'Entre na conta proprietária dos pacotes e tente novamente.')]);

    let snapshot: readonly ContentPack[];
    try {
      snapshot = Object.freeze(packages.map((candidate) => freezeDeep(validateContentPackStructure(cloneJson(candidate)))));
    } catch {
      return this.reject([diagnostic('inventory.package-invalid', 'error', '$.availablePackages',
        'O inventário não foi alterado porque pelo menos um pacote não passou pelo schema.',
        'Corrija a estrutura dos pacotes com o validador V02 antes de disponibilizá-los.')]);
    }
    if (scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);
    const current = this.snapshotSignal();
    if (current.status === 'recovery-required') return this.reject([recoveryRequiredDiagnostic()]);
    const candidatePlan = this.resolve(current.selectedPackages, snapshot);
    if (!candidatePlan.ready) return this.reject(candidatePlan.diagnostics);
    this.inventoryByScope.set(scope, snapshot);
    const state = this.makeSnapshot(scope, current.selectedPackages, candidatePlan, candidatePlan, 'ready', current.persistence, []);
    this.snapshotSignal.set(state);
    return { status: 'applied', state };
  }

  /** Requests activation of one exact package release; conflicting releases are never substituted. */
  async activate(packageId: string, version: string): Promise<ActiveContentSetOperationResult> {
    const ready = await this.ensureLoaded();
    if (ready) return this.reject([ready]);
    const current = this.snapshotSignal();
    if (current.status === 'recovery-required') return this.reject([recoveryRequiredDiagnostic()]);
    if (!this.activeScope()) return this.reject([diagnostic('selection.sign-in-required', 'error', '$',
      'Entre na conta local para selecionar pacotes pessoais.', 'Entre na conta proprietária dos pacotes e tente novamente.')]);
    const identity = { packageId, version };
    const requests = current.selectedPackages.some((item) => sameIdentity(item, identity))
      ? current.selectedPackages
      : [...current.selectedPackages, identity];
    return this.commitSelection(requests);
  }

  /** Removes an explicit selection only when no remaining selected root requires that release. */
  async deactivate(identity: ContentPackIdentity): Promise<ActiveContentSetOperationResult> {
    const ready = await this.ensureLoaded();
    if (ready) return this.reject([ready]);
    const current = this.snapshotSignal();
    if (current.status === 'recovery-required') return this.reject([recoveryRequiredDiagnostic()]);
    if (identity.packageId === SRD_CONTENT_PACKAGE_ID) return this.reject([diagnostic('package.srd-required', 'error', '$.selectedPackages',
      'D&D — SRD 5.2.1 permanece selecionado e ativo nesta versão porque os consumidores atuais dependem dele.',
      'O pacote SRD nativo não pode ser desativado enquanto esta política estiver vigente.')]);
    if (!this.activeScope()) return this.reject([diagnostic('selection.sign-in-required', 'error', '$',
      'Entre na conta local para alterar a seleção de pacotes.', 'Entre na conta proprietária da seleção e tente novamente.')]);
    if (!current.selectedPackages.some((item) => sameIdentity(item, identity))) {
      return this.reject([diagnostic('package.not-selected', 'warning', '$.selectedPackages',
        `O pacote ${identity.packageId}@${identity.version} não é uma seleção direta.`,
        'Selecione a versão exata antes de solicitar sua desativação.')]);
    }

    const requests = current.selectedPackages.filter((item) => !sameIdentity(item, identity));
    const candidate = this.resolve(requests, this.personalFor(current.accountScope));
    if (candidate.ready && candidate.resolvedPackages.some((item) => sameIdentity(item, identity))) {
      return this.reject([diagnostic('package.still-required', 'error', '$.selectedPackages',
        `O pacote ${identity.packageId}@${identity.version} continua necessário para outra seleção e permaneceria ativo.`,
        'Desative primeiro os pacotes que dependem dele; nenhum pacote foi desativado.')]);
    }
    return this.commitSelection(requests, candidate);
  }

  /** Archives the current raw selection, then resets to the trusted SRD-only default. */
  async restoreDefault(): Promise<ActiveContentSetOperationResult> {
    const ready = await this.ensureLoaded();
    if (ready) return this.reject([ready]);
    const scope = this.activeScope();
    const plan = this.resolve(DEFAULT_SELECTION, this.personalFor(scope));
    if (!plan.ready) return this.reject(plan.diagnostics);
    if (!scope) {
      const state = this.makeSnapshot(null, DEFAULT_SELECTION, plan, plan, 'ready', 'default', []);
      this.snapshotSignal.set(state);
      return { status: 'applied', state };
    }
    try {
      return await this.mutationLocks.request(`amandoka-magicka.migration.${scope}`, () => {
        if (scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);
        const key = this.storageKey(scope);
        const raw = this.storage.readRaw(key);
        if (raw.status === 'unavailable') return this.reject([diagnostic('selection.storage-unavailable', 'error', '$',
          'A configuração atual não pôde ser arquivada; nenhum dado foi alterado.',
          'Verifique o acesso ao armazenamento local e tente restaurar novamente.')]);
        if (raw.status === 'available') {
          try { this.archiveRawSelection(key, raw.value); }
          catch { return this.reject([diagnostic('selection.backup-failed', 'error', '$',
            'Não foi possível arquivar a configuração anterior; ela foi preservada sem substituição.',
            'Libere espaço no armazenamento local e tente restaurar novamente.')]); }
        }
        const latestRaw = this.storage.readRaw(key);
        if (latestRaw.status !== raw.status || (latestRaw.status === 'available' && raw.status === 'available' && latestRaw.value !== raw.value)) {
          return this.reject([diagnostic('selection.concurrent-change', 'error', '$',
            'A configuração mudou durante a recuperação; a solicitação não substituiu o valor atual.',
            'Atualize a seleção e repita a restauração depois de revisar os dados arquivados.')]);
        }
        try { this.storage.set(key, makeSelection(DEFAULT_SELECTION)); }
        catch { return this.reject([diagnostic('selection.persist-failed', 'error', '$',
          'A configuração padrão não pôde ser gravada; a configuração anterior foi preservada.',
          'Verifique o armazenamento local. A cópia de recuperação, quando criada, permanece disponível.')]); }
        if (scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);
        const state = this.makeSnapshot(scope, DEFAULT_SELECTION, plan, plan, 'ready', 'persisted', []);
        this.snapshotSignal.set(state);
        return { status: 'applied', state };
      });
    } catch {
      return this.reject([diagnostic('selection.lock-unavailable', 'error', '$',
        'Não foi possível serializar a restauração com outras operações desta conta.',
        'Tente novamente quando o armazenamento local estiver disponível.')]);
    }
  }

  private async commitSelection(
    requests: readonly ContentPackIdentity[],
    precomputedPlan?: ContentPackResolutionPlan,
  ): Promise<ActiveContentSetOperationResult> {
    const current = this.snapshotSignal();
    const scope = current.accountScope;
    if (!scope || scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);
    const normalized = normalizeSelection(requests);
    const plan = precomputedPlan ?? this.resolve(normalized, this.personalFor(scope));
    if (!plan.ready) return this.reject(plan.diagnostics);

    try {
      return await this.mutationLocks.request(`amandoka-magicka.migration.${scope}`, () => {
        if (scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);
        const key = this.storageKey(scope);
        const existing = this.storage.inspect<unknown>(key);
        if (existing.status === 'unavailable') return this.reject([diagnostic('selection.storage-unavailable', 'error', '$',
          'A seleção não foi alterada porque o armazenamento está indisponível.',
          'Verifique o armazenamento local; o conjunto ativo anterior foi mantido.')]);
        if (existing.status === 'invalid' || existing.status === 'incompatible') return this.reject([recoveryRequiredDiagnostic()]);
        if (existing.status === 'valid') {
          const persisted = parseSelection(existing);
          if (!persisted.ok) return this.reject([persisted.diagnostic]);
          if (!sameSelection(persisted.value.selectedPackages, current.selectedPackages)) {
            return this.reject([diagnostic('selection.concurrent-change', 'error', '$',
              'A seleção persistida mudou em outra janela; a solicitação atual não foi gravada.',
              'Atualize o conjunto ativo e revise novamente a alteração.')]);
          }
        } else if (current.persistence !== 'write-failed' && current.persistence !== 'memory-only') {
          return this.reject([diagnostic('selection.concurrent-change', 'error', '$',
            'A configuração persistida desapareceu desde a última leitura; a solicitação atual não foi gravada.',
            'Atualize o conjunto ativo antes de tentar novamente.')]);
        }
        try { this.storage.set(key, makeSelection(normalized)); }
        catch { return this.reject([diagnostic('selection.persist-failed', 'error', '$',
          'A alteração não foi persistida; o conjunto ativo anterior continua válido.',
          'Verifique o armazenamento local e tente novamente.')]); }
        if (scope !== this.activeScope()) return this.reject([accountChangedDiagnostic()]);

        const state = this.makeSnapshot(scope, normalized, plan, plan, 'ready', 'persisted', []);
        this.snapshotSignal.set(state);
        return { status: 'applied', state };
      });
    } catch {
      return this.reject([diagnostic('selection.lock-unavailable', 'error', '$',
        'Não foi possível serializar a alteração com outras operações desta conta.',
        'Atualize o conjunto ativo e tente novamente.')]);
    }
  }

  private async ensureLoaded(): Promise<ContentPackDiagnostic | null> {
    if (this.adapter && this.snapshotSignal().status !== 'loading' && this.snapshotSignal().status !== 'unavailable') return null;
    const state = await this.refresh();
    return state.status === 'unavailable'
      ? state.diagnostics[0] ?? diagnostic('package.srd-unavailable', 'error', '$', 'O pacote SRD não está disponível.', 'Tente novamente após carregar os catálogos oficiais.')
      : null;
  }

  private resolve(requests: readonly ContentPackIdentity[], available: readonly unknown[]): ContentPackResolutionPlan {
    const adapter = this.adapter;
    if (!adapter) return resolveContentPackSet({ requestedPackages: [], availablePackages: [] });
    return resolveContentPackSet({
      requestedPackages: normalizeSelection(requests),
      availablePackages: available,
      builtinPackages: [adapter.contentPack],
      legacyIdResolver: adapter.legacyIdResolver,
    });
  }

  private makeSnapshot(
    scope: string | null,
    selected: readonly ContentPackIdentity[],
    requestedPlan: ContentPackResolutionPlan,
    activePlan: ContentPackResolutionPlan | undefined,
    status: ActiveContentSetStatus,
    persistence: ActiveContentPersistenceStatus,
    extraDiagnostics: readonly ContentPackDiagnostic[],
  ): ActiveContentSetSnapshot {
    const activePackages = activePlan?.ready ? activePlan.selectedVersions : [];
    const packages = this.allAvailableFor(scope).map((pack) => this.describePackage(pack, selected, activePackages, requestedPlan));
    const known = new Set(packages.map(identityKey));
    for (const identity of selected) if (!known.has(identityKey(identity))) {
      const matchingDiagnostics = requestedPlan.diagnostics.filter((item) => item.dependencyChain?.some((entry) => entry.startsWith(`${identity.packageId}@`)));
      const selectedBlocked = requestedPlan.blockedPackages.some((item) => sameIdentity(item, identity));
      const incompatible = matchingDiagnostics.some((item) => item.code.includes('incompatible') || item.code.includes('version-conflict'));
      packages.push({
        ...identity, name: identity.packageId, authors: [], dependencies: [], conflicts: [], source: 'personal', namespace: 'homebrew',
        available: false, selected: true, active: false,
        activationStatus: incompatible ? 'incompatible' : selectedBlocked ? 'unavailable' : 'selected-blocked', defaultActive: false,
        editable: false, derivationAllowed: false, mechanicallyExecutable: false,
        diagnostics: matchingDiagnostics,
      });
    }
    packages.sort(comparePackageViews);
    const diagnostics = [...extraDiagnostics];
    if (requestedPlan.status === 'blocked') diagnostics.push(...requestedPlan.diagnostics);
    return Object.freeze({
      status, persistence, accountScope: scope,
      selectedPackages: Object.freeze(normalizeSelection(selected).map((item) => Object.freeze({ ...item }))),
      activePackages: Object.freeze((activePlan?.ready ? [...activePlan.selectedVersions] : []).map((item) => Object.freeze({ ...item }))),
      loadOrder: Object.freeze(activePlan?.ready ? [...activePlan.loadOrder].map((item) => Object.freeze({ ...item })) : []),
      availablePackages: Object.freeze(packages.map((item) => Object.freeze(item))),
      requestedPlan, activePlan, mechanicallyExecutable: false, diagnostics: Object.freeze(diagnostics),
    });
  }

  private describePackage(
    pack: ContentPack,
    selected: readonly ContentPackIdentity[],
    active: readonly ContentPackIdentity[],
    requestedPlan: ContentPackResolutionPlan,
  ): ActiveContentPackageView {
    const identity = { packageId: pack.id, version: pack.version };
    const isSelected = selected.some((item) => sameIdentity(item, identity));
    const isActive = active.some((item) => sameIdentity(item, identity));
    const compatibility = getContentPackCompatibilityIssues(pack, CURRENT_CONTENT_PACK_COMPATIBILITY);
    const isCompatible = compatibility.length === 0;
    const blockedDiagnostics = requestedPlan.diagnostics.filter((item) => item.dependencyChain?.some((entry) => entry.includes(pack.id))
      || item.path.includes(pack.id));
    return {
      ...identity, name: pack.name, ...(pack.description ? { description: pack.description } : {}),
      authors: [...pack.authors], dependencies: pack.dependencies.map((item) => ({ ...item })),
      conflicts: (pack.conflicts ?? []).map((item) => ({ ...item })), rulesCompatibility: { ...pack.rulesCompatibility, engineApi: { ...pack.rulesCompatibility.engineApi } },
      source: classifyContentNamespace(pack.id) === 'homebrew' ? 'personal' : 'native',
      namespace: classifyContentNamespace(pack.id), available: true, selected: isSelected, active: isActive,
      activationStatus: isActive ? 'active' : isSelected ? (isCompatible ? 'selected-blocked' : 'incompatible') : isCompatible ? 'available' : 'incompatible',
      defaultActive: pack.id === SRD_CONTENT_PACKAGE_ID && pack.version === SRD_CONTENT_PACKAGE_DESCRIPTOR.version,
      editable: pack.id !== SRD_CONTENT_PACKAGE_ID,
      derivationAllowed: pack.id === SRD_CONTENT_PACKAGE_ID,
      mechanicallyExecutable: false,
      diagnostics: [...compatibility.map((item) => diagnostic(item.code, 'error', item.path, item.message,
        'Use uma versão de pacote compatível com a versão das regras e a API do engine.')), ...blockedDiagnostics],
    };
  }

  private personalFor(scope: string | null): readonly ContentPack[] { return scope ? this.inventoryByScope.get(scope) ?? [] : []; }

  private allAvailableFor(scope: string | null): readonly ContentPack[] {
    const personal = this.personalFor(scope);
    return this.adapter ? [this.adapter.contentPack, ...personal] : personal;
  }

  private activeScope(): string | null {
    return contentAccountScope(this.accounts.account);
  }

  private storageKey(scope: string): string { return activeContentSelectionStorageKey(scope); }

  private archiveRawSelection(key: string, rawValue: string): void {
    const prefix = `${key}.recovery.${Date.now()}`;
    let backupKey = prefix;
    let suffix = 0;
    while (this.storage.readRaw(backupKey).status !== 'missing') {
      backupKey = `${prefix}.${++suffix}`;
      if (suffix > 20) throw new Error('recovery-key-limit');
    }
    this.storage.set(backupKey, { format: 'amandoka-magicka.active-content-selection-recovery', capturedAt: new Date().toISOString(), rawValue });
  }

  private reject(diagnostics: readonly ContentPackDiagnostic[]): ActiveContentSetOperationResult {
    return { status: 'rejected', state: this.snapshotSignal(), diagnostics: Object.freeze([...diagnostics]) };
  }
}

function parseSelection(inspection: Extract<StorageInspection<unknown>, { status: 'valid' }>): SelectionParseResult {
  const value = inspection.payload;
  if (!isRecord(value) || value['format'] !== ACTIVE_SELECTION_FORMAT || !Number.isSafeInteger(value['formatVersion'])) {
    return { ok: false, status: 'invalid', diagnostic: diagnostic('selection.data-invalid', 'error', '$',
      'O conteúdo persistido não corresponde ao contrato da seleção de pacotes.',
      'Restaure a configuração padrão para arquivar o conteúdo atual antes de substituí-lo.') };
  }
  if ((value['formatVersion'] as number) > ACTIVE_SELECTION_VERSION) {
    return { ok: false, status: 'incompatible', diagnostic: diagnostic('selection.format-incompatible', 'error', '$.formatVersion',
      `A seleção usa a versão ${value['formatVersion']} do contrato; esta aplicação suporta a versão ${ACTIVE_SELECTION_VERSION}.`,
      'Atualize a aplicação compatível ou restaure a configuração padrão, que arquivará os bytes atuais.') };
  }
  const requests = value['selectedPackages'];
  if (value['formatVersion'] !== ACTIVE_SELECTION_VERSION || !Array.isArray(requests) || requests.length < 1 || requests.length > 256
    || !exactKeys(value, ['format', 'formatVersion', 'selectedPackages']) || !requests.every((item) => isIdentity(item)
      && exactKeys(item as unknown as Record<string, unknown>, ['packageId', 'version']))) {
    return { ok: false, status: 'invalid', diagnostic: diagnostic('selection.data-invalid', 'error', '$.selectedPackages',
      'A lista de pacotes selecionados está malformada ou excede o limite de 256 entradas.',
      'Restaure a configuração padrão para arquivar os bytes atuais e recriar o conjunto com SRD.') };
  }
  const canonical = normalizeSelection(requests);
  const duplicateIdentity = new Set(requests.map(identityKey)).size !== requests.length;
  const duplicatePackage = new Set(requests.map((item) => item.packageId)).size !== requests.length;
  const srdPins = canonical.filter((item) => item.packageId === SRD_CONTENT_PACKAGE_ID);
  if (duplicateIdentity || duplicatePackage || srdPins.length !== 1 || srdPins[0]?.version !== SRD_CONTENT_PACKAGE_DESCRIPTOR.version) {
    return { ok: false, status: 'invalid', diagnostic: diagnostic('selection.data-invalid', 'error', '$.selectedPackages',
      'A seleção contém identidades duplicadas ou não fixa exatamente a release obrigatória do SRD.',
      'Restaure a configuração padrão; pacotes pessoais não podem substituir ou desativar o SRD.') };
  }
  return { ok: true, value: makeSelection(canonical) };
}

function makeSelection(requests: readonly ContentPackIdentity[]): ActiveContentSelectionV1 {
  return Object.freeze({ format: ACTIVE_SELECTION_FORMAT, formatVersion: ACTIVE_SELECTION_VERSION,
    selectedPackages: Object.freeze(normalizeSelection(requests).map((item) => Object.freeze({ ...item }))) });
}

function normalizeSelection(requests: readonly ContentPackIdentity[]): ContentPackIdentity[] {
  return requests.map((item) => ({ packageId: item.packageId, version: item.version }))
    .sort((left, right) => left.packageId === SRD_CONTENT_PACKAGE_ID ? -1 : right.packageId === SRD_CONTENT_PACKAGE_ID ? 1
      : left.packageId.localeCompare(right.packageId) || left.version.localeCompare(right.version));
}

function isIdentity(value: unknown): value is ContentPackIdentity {
  if (!isRecord(value) || typeof value['packageId'] !== 'string' || typeof value['version'] !== 'string') return false;
  return isContentPackId(value['packageId']) && isContentPackSemVer(value['version']);
}

function sameIdentity(left: ContentPackIdentity, right: ContentPackIdentity): boolean {
  return left.packageId === right.packageId && left.version === right.version;
}

function sameSelection(left: readonly ContentPackIdentity[], right: readonly ContentPackIdentity[]): boolean {
  const a = normalizeSelection(left); const b = normalizeSelection(right);
  return a.length === b.length && a.every((item, index) => sameIdentity(item, b[index]));
}

function identityKey(value: ContentPackIdentity): string { return `${value.packageId}\u0000${value.version}`; }

function comparePackageViews(left: ActiveContentPackageView, right: ActiveContentPackageView): number {
  return left.packageId.localeCompare(right.packageId) || left.version.localeCompare(right.version);
}

function diagnostic(code: string, severity: ContentPackDiagnostic['severity'], path: string, message: string, remedy: string): ContentPackDiagnostic {
  return { code, severity, path, message, remedy };
}

function accountChangedDiagnostic(): ContentPackDiagnostic {
  return diagnostic('selection.account-changed', 'error', '$',
    'A conta ativa mudou durante a operação; nenhuma configuração foi gravada na outra conta.',
    'Atualize o conjunto ativo da conta atual e repita a alteração se ainda for necessária.');
}

function recoveryRequiredDiagnostic(): ContentPackDiagnostic {
  return diagnostic('selection.recovery-required', 'error', '$',
    'A seleção atual está inválida ou incompatível e foi preservada.',
    'Restaure a configuração padrão para arquivar os dados atuais antes de escolher pacotes novamente.');
}

function emptySnapshot(): ActiveContentSetSnapshot {
  return Object.freeze({ status: 'loading', persistence: 'default', accountScope: null,
    selectedPackages: [], activePackages: [], loadOrder: [], availablePackages: [], mechanicallyExecutable: false, diagnostics: [] });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function cloneJson(value: unknown): unknown {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error('package-not-json');
  return JSON.parse(serialized) as unknown;
}

function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => freezeDeep(child));
  }
  return value;
}

