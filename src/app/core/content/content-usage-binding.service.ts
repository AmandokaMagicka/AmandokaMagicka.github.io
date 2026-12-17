import { inject, Injectable } from '@angular/core';
import {
  ContentPackAddress, ContentPack, ContentPackCategory, CURRENT_CONTENT_PACK_COMPATIBILITY,
} from '../../../engine/catalog/content-pack-schema';
import { ContentPackIdentity, ContentPackResolutionPlan } from '../../../engine/catalog/content-pack-resolver';
import { ContentPackDiagnostic } from '../../../engine/catalog/content-pack-validation';
import {
  ContentUsageBindingExportV1, ContentUsageBindingIssue, ContentUsageBindingStoreV1, ContentUsageBindingV1,
  ContentUsageLegacyReference, ContentUsageOwner, ContentUsageOwnerKind, ContentUsagePackagePin,
  CONTENT_USAGE_BINDING_EXPORT_FORMAT, CONTENT_USAGE_BINDING_FORMAT, CONTENT_USAGE_BINDING_SCHEMA_VERSION,
  CONTENT_USAGE_BINDING_STORE_FORMAT, contentUsageOwnerKey, createContentUsageBinding,
  createContentUsageBindingExport, createContentUsageBindingStore, readContentUsageBindingExport,
} from '../../../engine/catalog/content-usage-bindings';
import { CATALOG_CATEGORIES, CatalogCategory } from '../../../engine/catalog/catalog-types';
import { CharacterCatalogReference, CharacterRecord } from '../../../engine/characters/character';
import { LEGACY_SKILL_ENGINE_BINDINGS } from '../../../engine/catalog/catalog-adapters';
import { LegacyAliasResolution, SRD_CONTENT_PACKAGE_ID, SRD_RULES_VERSION } from '../../../engine/catalog/legacy-id-aliases';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService, StorageInspection } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { ActiveContentSetService } from './active-content-set.service';
import { contentAccountScope, contentUsageBindingsStorageKey } from './content-storage-keys';

const DEFAULT_RULES = Object.freeze({ systemId: 'dnd-2024', rulesVersion: SRD_RULES_VERSION });

export type BindingReadResult =
  | { status: 'valid'; binding: ContentUsageBindingV1 }
  | { status: 'missing' }
  | { status: 'invalid' | 'incompatible' | 'unavailable'; diagnostics: readonly ContentPackDiagnostic[] };

export interface ContentUsageBindingResolution {
  status: 'resolved' | 'blocked' | 'incompatible';
  binding: ContentUsageBindingV1 | null;
  plan: ContentPackResolutionPlan;
  diagnostics: readonly ContentPackDiagnostic[];
  mechanicallyExecutable: false;
}

export interface CharacterCampaignCompatibility {
  status: 'compatible' | 'blocked' | 'incompatible';
  character: ContentUsageBindingV1;
  campaign: ContentUsageBindingV1;
  combinedResolution: ContentUsageBindingResolution;
  diagnostics: readonly ContentPackDiagnostic[];
  mechanicallyExecutable: false;
}

export interface ContentBindingVersionChange {
  kind: 'package-added' | 'package-removed' | 'package-version-changed' | 'record-added' | 'record-revision-changed' | 'record-removed' | 'record-content-changed';
  packageId: string;
  fromVersion?: string;
  toVersion?: string;
  category?: string;
  recordId?: string;
  fromRevision?: number;
  toRevision?: number;
}

export interface ContentBindingUpdatePreview {
  status: 'ready' | 'blocked';
  current: ContentUsageBindingV1;
  proposed?: ContentUsageBindingV1;
  changes: readonly ContentBindingVersionChange[];
  diagnostics: readonly ContentPackDiagnostic[];
  migrationApplied: false;
  mechanicallyExecutable: false;
}

export type ContentBindingOperationResult =
  | { status: 'applied'; binding: ContentUsageBindingV1; diagnostics: readonly ContentPackDiagnostic[] }
  | { status: 'rejected'; diagnostics: readonly ContentPackDiagnostic[] };

export interface CharacterBindingOptions {
  /** Explicit roots for future creators that can represent qualified Homebrew selections. */
  packagePins?: readonly ContentPackIdentity[];
  /** Qualified Homebrew records not representable in CharacterRecord v1. */
  records?: readonly ContentPackAddress[];
  rulesCompatibility?: { systemId: string; rulesVersion: string };
}

export interface CampaignBindingOptions {
  /** Required campaign roots only; account-wide active preferences are intentionally ignored. */
  packagePins?: readonly ContentPackIdentity[];
  records?: readonly ContentPackAddress[];
  characterBindings?: readonly ContentUsageBindingV1[];
  rulesCompatibility?: { systemId: string; rulesVersion: string };
  legacyReferences?: readonly ContentUsageLegacyReference[];
}

interface CharacterReferenceSource { id: string; category: ContentPackCategory; path: string; }
interface StoreRead { scope: string; key: string; store: ContentUsageBindingStoreV1; }
interface StoreFailure {
  status: 'invalid' | 'incompatible' | 'unavailable';
  diagnostics: readonly ContentPackDiagnostic[];
}

/**
 * Stores exact content pins beside, never inside, the v1 character/save contracts. Resolution
 * is always recomputed against packages currently available to the same local account.
 */
@Injectable({ providedIn: 'root' })
export class ContentUsageBindingService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);
  private readonly mutationLocks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);
  private readonly activeContent = inject(ActiveContentSetService);
  private readonly catalogs = inject(CatalogDataService);

  activeScope(): string | null {
    return contentAccountScope(this.accounts.account);
  }

  /** Returns a persisted owner binding without interpreting missing data as an empty store. */
  read(owner: ContentUsageOwner): BindingReadResult {
    const loaded = this.readStore();
    if ('diagnostics' in loaded) return loaded;
    const binding = loaded.store.bindings.find((candidate) => contentUsageOwnerKey(candidate.owner) === contentUsageOwnerKey(owner));
    return binding ? { status: 'valid', binding } : { status: 'missing' };
  }

  /** Existing v1 characters default logically to SRD and are not migrated until an explicit bind. */
  async readCharacter(character: CharacterRecord): Promise<BindingReadResult & { source?: 'persisted' | 'legacy-default' }> {
    const stored = this.read({ kind: 'character', id: character.id });
    if (stored.status === 'valid') return { ...stored, source: 'persisted' };
    if (stored.status !== 'missing') return stored;
    try {
      const binding = await this.legacyCharacterBinding(character);
      return { status: 'valid', binding, source: 'legacy-default' };
    } catch (error) {
      return { status: 'invalid', diagnostics: [diagnostic('binding.legacy-default-failed', 'error', '$',
        error instanceof Error ? error.message : 'Não foi possível calcular a vinculação SRD legada.',
        'Preserve o personagem v1 e revise as referências de catálogo sem salvar uma migração automática.')] };
    }
  }

  /** Legacy campaign/adventure records also receive an in-memory SRD default, never an automatic write. */
  readCampaign(campaignId: string): BindingReadResult & { source?: 'persisted' | 'legacy-default' } {
    const stored = this.read({ kind: 'campaign', id: campaignId });
    if (stored.status !== 'missing') return stored.status === 'valid' ? { ...stored, source: 'persisted' } : stored;
    const binding = createContentUsageBinding({
      format: CONTENT_USAGE_BINDING_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
      owner: { kind: 'campaign', id: campaignId }, rulesCompatibility: DEFAULT_RULES,
      packages: [directPin({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' })], records: [], legacyReferences: [],
    });
    return { status: 'valid', binding, source: 'legacy-default' };
  }

  /** Captures a character's exact catalog sources; callers pass qualified Homebrew refs separately from v1. */
  async bindCharacter(character: CharacterRecord, options: CharacterBindingOptions = {}): Promise<ContentBindingOperationResult> {
    const scope = this.activeScope();
    if (!scope) return rejected('binding.sign-in-required', 'Entre na conta local para vincular pins ao personagem.',
      'Entre na conta proprietária do personagem e repita a operação.');
    try {
      await this.activeContent.refresh();
      const adapter = await this.catalogs.loadSrdAdapter();
      const sources = collectCharacterReferences(character);
      const qualified: ContentPackAddress[] = [...(options.records ?? [])].map(copyAddress);
      const legacyReferences: ContentUsageLegacyReference[] = [];
      const issues: ContentPackDiagnostic[] = [];
      for (const source of sources) {
        legacyReferences.push({ id: source.id, category: source.category, path: source.path });
        if (!isCatalogCategory(source.category)) {
          issues.push(diagnostic('binding.legacy-category-unmapped', 'warning', source.path,
            `A categoria ${source.category} ainda não tem alias legado no adaptador SRD.`,
            'Preserve o identificador e adicione um endereço qualificado quando houver um pacote compatível.'));
          continue;
        }
        const resolution = adapter.resolveLegacyId(source.id, source.category);
        if (resolution.status === 'resolved') qualified.push(copyAddress(resolution.target));
        else issues.push(legacyResolutionDiagnostic(resolution, source.path));
      }

      const roots = uniqueIdentities([...(options.packagePins ?? []), ...qualified.map(({ packageId }) => {
        if (packageId === SRD_CONTENT_PACKAGE_ID) return { packageId, version: '1.0.0' };
        const selected = this.activeContent.state().activePackages.filter((item) => item.packageId === packageId);
        return selected.length === 1 ? selected[0] : undefined;
      }).filter((item): item is ContentPackIdentity => !!item)]);
      if (!roots.length) roots.push({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' });
      if (qualified.some((record) => !roots.some((pin) => pin.packageId === record.packageId))) {
        issues.push(diagnostic('binding.package-version-required', 'error', '$.records',
          'Uma referência personalizada não tem pin de versão exato no conjunto usado pelo personagem.',
          'Passe packagePins com a release exata utilizada; não use o conjunto ativo atual para inferir uma versão antiga.'));
      }

      const plan = this.activeContent.previewPackages(roots);
      if (!plan.ready) return { status: 'rejected', diagnostics: plan.diagnostics };
      const pins = pinsFromPlan(plan);
      const rulesCompatibility = options.rulesCompatibility ?? {
        systemId: DEFAULT_RULES.systemId,
        rulesVersion: character.catalogSnapshot?.sourceVersion || DEFAULT_RULES.rulesVersion,
      };
      const binding = createContentUsageBinding({
        format: CONTENT_USAGE_BINDING_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
        owner: { kind: 'character', id: character.id }, rulesCompatibility,
        packages: pins, records: uniqueAddresses(qualified), legacyReferences: uniqueLegacyReferences(legacyReferences),
      });
      if (scope !== this.activeScope()) return rejected('binding.account-changed', 'A conta ativa mudou antes da gravação.',
        'Atualize a conta e repita a vinculação; o personagem v1 não foi alterado.');
      const saved = await this.save(binding);
      if (saved.status === 'rejected') return saved;
      const resolution = await this.resolveBinding(binding);
      return { status: 'applied', binding, diagnostics: Object.freeze([...issues, ...resolution.diagnostics]) };
    } catch (error) {
      return rejectedFromError(error, 'binding.character-invalid');
    }
  }

  /**
   * Captures only campaign-required packages plus pins inherited from its characters. The account's
   * general active selection is not copied into a campaign.
   */
  async bindCampaign(campaignId: string, options: CampaignBindingOptions = {}): Promise<ContentBindingOperationResult> {
    const scope = this.activeScope();
    if (!scope) return rejected('binding.sign-in-required', 'Entre na conta local para vincular pins à campanha.',
      'Entre na conta proprietária da campanha e repita a operação.');
    try {
      await this.activeContent.refresh();
      const children = (options.characterBindings ?? []).map((binding) => createContentUsageBinding(binding));
      const roots = uniqueIdentities([
        ...(options.packagePins ?? []),
        ...children.flatMap((binding) => binding.packages.filter((pin) => pin.role === 'direct')),
      ]);
      if (!roots.length) roots.push({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' });
      const plan = this.activeContent.previewPackages(roots);
      if (!plan.ready) return { status: 'rejected', diagnostics: plan.diagnostics };
      const resolvedPins = pinsFromPlan(plan);
      const childPins = mergePins(children.flatMap((binding) => binding.packages));
      const resolvedById = groupPinsById(resolvedPins);
      const incompatibleChildPins = childPins.filter((pin) =>
        !(resolvedById.get(pin.packageId) ?? []).some((resolved) => resolved.version === pin.version));
      if (incompatibleChildPins.length) return rejected('binding.character-campaign-pin-conflict',
        `A campanha exige releases que diferem dos pins dos personagens: ${incompatibleChildPins.map(({ packageId, version }) => `${packageId}@${version}`).join(', ')}.`,
        'Mantenha as versões dos personagens ou faça uma prévia explícita de atualização antes de vincular a campanha.');
      const changedChildEdges = childPins.filter((pin) => {
        const resolved = (resolvedById.get(pin.packageId) ?? []).find((candidate) => candidate.version === pin.version);
        return resolved && !sameSet(new Set(pin.requiredBy.map(identityKey)), new Set(resolved.requiredBy.map(identityKey)));
      });
      if (changedChildEdges.length) return rejected('binding.character-campaign-dependency-snapshot-changed',
        `As arestas de dependência disponíveis diferem dos pins salvos dos personagens: ${changedChildEdges.map(({ packageId, version }) => `${packageId}@${version}`).join(', ')}.`,
        'Restaure as releases originais ou valide uma prévia explícita antes de vincular a campanha.');
      const pins = resolvedPins;
      const records = uniqueAddresses([...(options.records ?? []), ...children.flatMap((binding) => binding.records)]);
      const legacyReferences = uniqueLegacyReferences([...(options.legacyReferences ?? []), ...children.flatMap((binding) => binding.legacyReferences)]);
      const rulesCompatibility = options.rulesCompatibility ?? children[0]?.rulesCompatibility ?? DEFAULT_RULES;
      if (children.some((child) => child.rulesCompatibility.systemId !== rulesCompatibility.systemId
        || child.rulesCompatibility.rulesVersion !== rulesCompatibility.rulesVersion)) {
        return rejected('binding.character-campaign-rules-conflict',
          'Os personagens usam regras incompatíveis com as regras requeridas pela campanha.',
          'Mantenha os personagens e a campanha em regras compatíveis; nenhuma vinculação foi gravada.');
      }
      const binding = createContentUsageBinding({
        format: CONTENT_USAGE_BINDING_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
        owner: { kind: 'campaign', id: campaignId }, rulesCompatibility,
        packages: pins, records, legacyReferences,
      });
      if (scope !== this.activeScope()) return rejected('binding.account-changed', 'A conta ativa mudou antes da gravação.',
        'Atualize a conta e repita a vinculação; a campanha não foi alterada.');
      const saved = await this.save(binding);
      if (saved.status === 'rejected') return saved;
      const resolution = await this.resolveBinding(binding);
      return { status: 'applied', binding, diagnostics: resolution.diagnostics };
    } catch (error) {
      return rejectedFromError(error, 'binding.campaign-invalid');
    }
  }

  /** Saves a validated sidecar in one account-scoped envelope; malformed existing data is never overwritten. */
  async save(bindingValue: unknown): Promise<ContentBindingOperationResult> {
    const scope = this.activeScope();
    if (!scope) return rejected('binding.sign-in-required', 'Entre na conta local para salvar a vinculação.',
      'Entre na conta proprietária dos dados e tente novamente.');
    let binding: ContentUsageBindingV1;
    try { binding = createContentUsageBinding(bindingValue); }
    catch (error) { return rejectedFromError(error, 'binding.invalid'); }
    try {
      return await this.mutationLocks.request(`amandoka-magicka.migration.${scope}`, () => {
        if (scope !== this.activeScope()) return rejected('binding.account-changed', 'A conta ativa mudou antes da gravação.',
          'Atualize os dados da conta e repita a operação.');
        const loaded = this.readStore();
        if ('diagnostics' in loaded) return { status: 'rejected', diagnostics: loaded.diagnostics };
        const bindings = loaded.store.bindings.filter((item) => contentUsageOwnerKey(item.owner) !== contentUsageOwnerKey(binding.owner));
        bindings.push(binding);
        let candidate: ContentUsageBindingStoreV1;
        try {
          candidate = createContentUsageBindingStore({
            format: CONTENT_USAGE_BINDING_STORE_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION, bindings,
          });
        } catch (error) { return rejectedFromError(error, 'binding.store-invalid'); }
        try { this.storage.set(loaded.key, candidate); }
        catch { return rejected('binding.persist-failed', 'A vinculação não foi gravada; o sidecar anterior foi preservado.',
          'Verifique o armazenamento local e tente novamente.'); }
        return { status: 'applied', binding, diagnostics: [] };
      });
    } catch {
      return rejected('binding.lock-failed', 'A gravação foi recusada porque não pôde ser serializada com outras operações desta conta.',
        'Restaure o armazenamento local e tente novamente.');
    }
  }

  /** Recomputes package/dependency/reference status without changing bindings or catalog records. */
  async resolveBinding(bindingValue: unknown): Promise<ContentUsageBindingResolution> {
    let binding: ContentUsageBindingV1;
    try { binding = createContentUsageBinding(bindingValue); }
    catch (error) {
      const invalidDiagnostics = diagnosticsFromError(error, 'binding.invalid');
      return { status: 'blocked', binding: null, plan: this.activeContent.previewPackages([]),
        diagnostics: invalidDiagnostics, mechanicallyExecutable: false };
    }
    await this.activeContent.refresh();
    const diagnostics: ContentPackDiagnostic[] = [];
    const supportedRules = CURRENT_CONTENT_PACK_COMPATIBILITY.rulesets[binding.rulesCompatibility.systemId] ?? [];
    let incompatibleRules = false;
    if (!supportedRules.includes(binding.rulesCompatibility.rulesVersion)) {
      incompatibleRules = true;
      diagnostics.push(diagnostic('binding.rules-incompatible', 'error', '$.rulesCompatibility',
        `As regras ${binding.rulesCompatibility.systemId}@${binding.rulesCompatibility.rulesVersion} não são compatíveis com esta versão do engine.`,
        'Mantenha a vinculação original e carregue uma aplicação/engine compatível; não atualize o pin automaticamente.'));
    }
    const direct = binding.packages.filter((pin) => pin.role === 'direct').map(({ packageId, version }) => ({ packageId, version }));
    const plan = this.activeContent.previewPackages(direct);
    diagnostics.push(...plan.diagnostics);
    for (const [packageId, pins] of groupPinsById(binding.packages)) {
      const versions = [...new Set(pins.map(({ version }) => version))].sort(compareText);
      if (versions.length > 1) diagnostics.push(diagnostic('binding.package-version-conflict', 'error', '$.packages',
        `A vinculação fixa versões incompatíveis do mesmo pacote ${packageId}: ${versions.join(', ')}.`,
        'Mantenha uma única versão exata por packageId ou prepare uma prévia explícita de atualização.'));
    }
    if (plan.ready) {
      const resolvedKeys = new Set(plan.selectedVersions.map(identityKey));
      const pinnedKeys = new Set(binding.packages.map(identityKey));
      if (!sameSet(resolvedKeys, pinnedKeys)) diagnostics.push(diagnostic('binding.dependency-snapshot-mismatch', 'error', '$.packages',
        'O fecho de dependências disponível difere dos pins persistidos para esta vinculação.',
        'Recupere as releases exatas ou prepare uma prévia explícita de atualização; nenhum pin foi substituído.'));
      const planById = new Map(plan.resolvedPackages.map((entry) => [identityKey(entry), entry]));
      for (const pin of binding.packages) {
        const entry = planById.get(identityKey(pin));
        if (entry && !sameSet(new Set(pin.requiredBy.map(identityKey)), new Set(entry.requiredBy.map(identityKey)))) {
          diagnostics.push(diagnostic('binding.dependency-edge-changed', 'warning', '$.packages',
            `A relação de dependência de ${pin.packageId}@${pin.version} difere do snapshot gravado.`,
            'Revise a nova cadeia antes de aceitar uma atualização.'));
        }
      }
    }
    for (const reference of binding.records) diagnostics.push(...this.checkRecordReference(binding, reference));
    let srdAdapter: Awaited<ReturnType<CatalogDataService['loadSrdAdapter']>> | undefined;
    try { srdAdapter = await this.catalogs.loadSrdAdapter(); }
    catch { /* Preserve legacy references and report the alias index as temporarily unavailable. */ }
    for (const reference of binding.legacyReferences) {
      if (!isCatalogCategory(reference.category)) {
        diagnostics.push(diagnostic('binding.legacy-category-unmapped', 'warning', `$.legacyReferences[${reference.id}]`,
          `A categoria ${reference.category} ainda não tem alias no adaptador SRD; a referência foi preservada.`,
          'Adicione uma referência qualificada quando um pacote compatível estiver disponível.'));
        continue;
      }
      const resolution = isCatalogCategory(reference.category) ? srdAdapter?.resolveLegacyId(reference.id, reference.category) : undefined;
      if (!resolution || resolution.status !== 'resolved') {
        diagnostics.push(resolution
          ? legacyResolutionDiagnostic(resolution, `$.legacyReferences[${reference.id}]`)
          : diagnostic('binding.aliases-unavailable', 'warning', `$.legacyReferences[${reference.id}]`,
            `O alias oficial para ${reference.id} não pôde ser verificado agora.`, 'Recarregue o catálogo SRD; o identificador legado foi preservado.'));
      }
    }
    const hasErrors = diagnostics.some((item) => item.severity === 'error');
    return Object.freeze({ status: incompatibleRules ? 'incompatible' : hasErrors ? 'blocked' : 'resolved', binding, plan,
      diagnostics: Object.freeze(diagnostics), mechanicallyExecutable: false });
  }

  /** Checks one character against one campaign, including package-release and rules conflicts. */
  async checkCharacterCampaignCompatibility(
    character: ContentUsageBindingV1,
    campaign: ContentUsageBindingV1,
  ): Promise<CharacterCampaignCompatibility> {
    const characterBinding = createContentUsageBinding(character);
    const campaignBinding = createContentUsageBinding(campaign);
    const diagnostics: ContentPackDiagnostic[] = [];
    if (characterBinding.rulesCompatibility.systemId !== campaignBinding.rulesCompatibility.systemId
      || characterBinding.rulesCompatibility.rulesVersion !== campaignBinding.rulesCompatibility.rulesVersion) {
      diagnostics.push(diagnostic('campaign.rules-mismatch', 'error', '$.rulesCompatibility',
        `O personagem usa ${characterBinding.rulesCompatibility.systemId}@${characterBinding.rulesCompatibility.rulesVersion}, mas a campanha exige ${campaignBinding.rulesCompatibility.systemId}@${campaignBinding.rulesCompatibility.rulesVersion}.`,
        'Mantenha os pins e as regras originais; prepare uma migração explícita antes de permitir a sessão.'));
    }
    const packages = mergePins([...characterBinding.packages, ...campaignBinding.packages]);
    const combined = createContentUsageBinding({
      format: CONTENT_USAGE_BINDING_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
      owner: campaignBinding.owner, rulesCompatibility: campaignBinding.rulesCompatibility, packages,
      records: uniqueAddresses([...characterBinding.records, ...campaignBinding.records]),
      legacyReferences: uniqueLegacyReferences([...characterBinding.legacyReferences, ...campaignBinding.legacyReferences]),
    });
    const resolution = await this.resolveBinding(combined);
    diagnostics.push(...resolution.diagnostics);
    const status = diagnostics.some((item) => item.code === 'campaign.rules-mismatch' || item.code === 'binding.rules-incompatible')
      ? 'incompatible' : diagnostics.some((item) => item.severity === 'error') ? 'blocked' : 'compatible';
    return Object.freeze({ status, character: characterBinding, campaign: campaignBinding, combinedResolution: resolution,
      diagnostics: Object.freeze(diagnostics), mechanicallyExecutable: false });
  }

  /** Compares a proposed exact version set and referenced records. It never saves or migrates the candidate. */
  async previewUpdate(bindingValue: unknown, proposedDirectPackages: readonly ContentPackIdentity[]): Promise<ContentBindingUpdatePreview> {
    const binding = createContentUsageBinding(bindingValue);
    await this.activeContent.refresh();
    const plan = this.activeContent.previewPackages(proposedDirectPackages);
    const diagnostics: ContentPackDiagnostic[] = [...plan.diagnostics];
    const changes: ContentBindingVersionChange[] = [];
    if (!plan.ready) return Object.freeze({ status: 'blocked', current: binding, changes: Object.freeze(changes),
      diagnostics: Object.freeze(diagnostics), migrationApplied: false, mechanicallyExecutable: false });

    const proposedPins = pinsFromPlan(plan);
    const proposed = createContentUsageBinding({ ...binding, packages: proposedPins });
    const oldByPackageId = groupPinsById(binding.packages);
    const nextByPackageId = groupPinsById(proposed.packages);
    for (const [packageId, oldPins] of oldByPackageId) {
      const nextPins = nextByPackageId.get(packageId) ?? [];
      if (!nextPins.length) {
        for (const old of oldPins) changes.push({ kind: 'package-removed', packageId, fromVersion: old.version });
        diagnostics.push(diagnostic('update.package-removed', 'error', '$.packages',
          `A proposta remove ${packageId}, ainda pinado pelo conteúdo original.`, 'Preserve o pacote ou remapeie cada conteúdo em uma migração explícita.'));
      } else if (!nextPins.some((pin) => pin.version === oldPins[0].version)) {
        changes.push({ kind: 'package-version-changed', packageId, fromVersion: oldPins[0].version, toVersion: nextPins[0].version });
      }
    }
    for (const [packageId, nextPins] of nextByPackageId) if (!oldByPackageId.has(packageId)) {
      changes.push({ kind: 'package-added', packageId, toVersion: nextPins[0].version });
    }

    for (const reference of binding.records) {
      const oldPins = oldByPackageId.get(reference.packageId) ?? [];
      const newPins = nextByPackageId.get(reference.packageId) ?? [];
      const oldRelease = oldPins.length === 1 ? this.activeContent.getAvailablePackageRelease(oldPins[0]) : undefined;
      const newRelease = newPins.length === 1 ? this.activeContent.getAvailablePackageRelease(newPins[0]) : undefined;
      const oldRecord = oldRelease?.records.find((record) => record.category === reference.category
        && record.id === reference.recordId && record.revision === reference.revision);
      const newRecord = newRelease?.records.find((record) => record.category === reference.category
        && record.id === reference.recordId && record.revision === reference.revision);
      if (!newPins.length) continue;
      if (!newRecord) {
        const changedRevision = newRelease?.records.find((record) => record.category === reference.category && record.id === reference.recordId);
        if (changedRevision) {
          changes.push({ kind: 'record-revision-changed', packageId: reference.packageId, fromVersion: oldPins[0]?.version,
            toVersion: newPins[0].version, category: reference.category, recordId: reference.recordId,
            fromRevision: reference.revision, toRevision: changedRevision.revision });
          diagnostics.push(diagnostic('update.record-revision-changed', 'warning', '$.records',
            `A referência ${reference.category}/${reference.recordId} aponta para revisão ${reference.revision}, e a proposta oferece ${changedRevision.revision}.`,
            'Revise diferenças e referências dependentes; não altere a revisão automaticamente.'));
          continue;
        }
        changes.push({ kind: 'record-removed', packageId: reference.packageId, fromVersion: oldPins[0]?.version,
          toVersion: newPins[0]?.version, category: reference.category, recordId: reference.recordId, fromRevision: reference.revision });
        diagnostics.push(diagnostic('update.record-removed', 'error', '$.records',
          `A release proposta não contém ${reference.category}/${reference.recordId}, referenciado pela vinculação.`,
          'Mantenha a release antiga ou valide um remapeamento explícito antes de migrar.'));
      } else if (newRecord.revision !== reference.revision) {
        changes.push({ kind: 'record-revision-changed', packageId: reference.packageId, fromVersion: oldPins[0]?.version,
          toVersion: newPins[0]?.version, category: reference.category, recordId: reference.recordId,
          fromRevision: reference.revision, toRevision: newRecord.revision });
        diagnostics.push(diagnostic('update.record-revision-changed', 'warning', '$.records',
          `A referência ${reference.category}/${reference.recordId} aponta para revisão ${reference.revision}, e a proposta oferece ${newRecord.revision}.`,
          'Revise diferenças e referências dependentes; não altere a revisão automaticamente.'));
      } else if (oldRecord && JSON.stringify(oldRecord) !== JSON.stringify(newRecord)) {
        changes.push({ kind: 'record-content-changed', packageId: reference.packageId, fromVersion: oldPins[0]?.version,
          toVersion: newPins[0]?.version, category: reference.category, recordId: reference.recordId,
          fromRevision: reference.revision, toRevision: newRecord.revision });
        diagnostics.push(diagnostic('update.record-mutated-without-revision', 'error', '$.records',
          `O conteúdo de ${reference.category}/${reference.recordId} mudou sem alterar sua revisão.`,
          'Corrija a release para versionar o registro; não aplique esta atualização.'));
      } else if (!oldRecord) {
        diagnostics.push(diagnostic('update.previous-release-unavailable', 'warning', '$.records',
          `A release original de ${reference.category}/${reference.recordId} não está disponível para comparação completa.`,
          'Recupere a versão antiga para comparar o conteúdo antes de aceitar a proposta.'));
      }
    }
    const referencedRecords = new Set(binding.records.map((reference) =>
      `${reference.packageId}\u0000${reference.category}\u0000${reference.recordId}`));
    const comparedPackageIds = [...new Set([...oldByPackageId.keys(), ...nextByPackageId.keys()])].sort(compareText);
    for (const packageId of comparedPackageIds) {
      const oldPins = oldByPackageId.get(packageId) ?? [];
      const newPins = nextByPackageId.get(packageId) ?? [];
      if (oldPins.length > 1 || newPins.length > 1) continue;
      if (oldPins.length === 1 && newPins.length === 1 && oldPins[0].version === newPins[0].version) continue;
      const oldRelease = oldPins[0] ? this.activeContent.getAvailablePackageRelease(oldPins[0]) : undefined;
      const newRelease = newPins[0] ? this.activeContent.getAvailablePackageRelease(newPins[0]) : undefined;
      if (oldPins.length && !oldRelease || newPins.length && !newRelease) {
        diagnostics.push(diagnostic('update.release-unavailable-for-comparison', 'warning', '$.packages',
          `Não foi possível comparar todos os registros de ${packageId} entre as releases envolvidas.`,
          'Disponibilize as releases exatas para revisar as alterações antes de migrar.'));
        continue;
      }
      const oldRecords = new Map((oldRelease?.records ?? []).map((record) => [`${record.category}\u0000${record.id}`, record]));
      const newRecords = new Map((newRelease?.records ?? []).map((record) => [`${record.category}\u0000${record.id}`, record]));
      for (const key of [...new Set([...oldRecords.keys(), ...newRecords.keys()])].sort(compareText)) {
        const oldRecord = oldRecords.get(key);
        const newRecord = newRecords.get(key);
        const [category, recordId] = key.split('\u0000');
        if (referencedRecords.has(`${packageId}\u0000${category}\u0000${recordId}`)) continue;
        if (!oldRecord && newRecord) {
          changes.push({ kind: 'record-added', packageId, toVersion: newPins[0]?.version, category, recordId, toRevision: newRecord.revision });
        } else if (oldRecord && !newRecord) {
          changes.push({ kind: 'record-removed', packageId, fromVersion: oldPins[0]?.version, toVersion: newPins[0]?.version,
            category, recordId, fromRevision: oldRecord.revision });
          diagnostics.push(diagnostic('update.record-removed', 'warning', '$.records',
            `A release proposta remove o registro não pinado ${category}/${recordId}.`,
            'Revise o impacto em outros conteúdos antes de migrar.'));
        } else if (oldRecord && newRecord && oldRecord.revision !== newRecord.revision) {
          changes.push({ kind: 'record-revision-changed', packageId, fromVersion: oldPins[0]?.version, toVersion: newPins[0]?.version,
            category, recordId, fromRevision: oldRecord.revision, toRevision: newRecord.revision });
          diagnostics.push(diagnostic('update.record-revision-changed', 'warning', '$.records',
            `A revisão do registro não pinado ${category}/${recordId} mudou de ${oldRecord.revision} para ${newRecord.revision}.`,
            'Revise as diferenças antes de aceitar uma atualização futura.'));
        } else if (oldRecord && newRecord && JSON.stringify(oldRecord) !== JSON.stringify(newRecord)) {
          changes.push({ kind: 'record-content-changed', packageId, fromVersion: oldPins[0]?.version, toVersion: newPins[0]?.version,
            category, recordId, fromRevision: oldRecord.revision, toRevision: newRecord.revision });
          diagnostics.push(diagnostic('update.record-mutated-without-revision', 'error', '$.records',
            `O conteúdo de ${category}/${recordId} mudou sem alterar sua revisão.`,
            'Corrija a release para versionar o registro; não aplique esta atualização.'));
        }
      }
    }
    const candidateResolution = await this.resolveBinding(proposed);
    diagnostics.push(...candidateResolution.diagnostics);
    const blocked = diagnostics.some((item) => item.severity === 'error');
    return Object.freeze({ status: blocked ? 'blocked' : 'ready', current: binding, proposed,
      changes: Object.freeze(changes.sort(compareChanges)), diagnostics: Object.freeze(diagnostics),
      migrationApplied: false, mechanicallyExecutable: false });
  }

  exportBinding(bindingValue: unknown): string {
    const exportFile: ContentUsageBindingExportV1 = createContentUsageBindingExport(createContentUsageBinding(bindingValue));
    return JSON.stringify(exportFile);
  }

  /** Imports only the versioned pin sidecar. The caller supplies the new owner ID after legacy record import. */
  async importBindingExport(value: string | unknown, targetOwner: ContentUsageOwner): Promise<ContentBindingOperationResult> {
    try {
      const decoded = typeof value === 'string' ? JSON.parse(value) as unknown : value;
      const exported = readContentUsageBindingExport(decoded);
      const existing = this.read(targetOwner);
      if (existing.status === 'valid') return rejected('binding.import-owner-exists',
        `Já existe uma vinculação para ${targetOwner.kind} ${targetOwner.id}; a importação não a substituiu.`,
        'Escolha outro ID de destino ou exporte a vinculação existente antes de substituí-la explicitamente.');
      if (existing.status !== 'missing') return { status: 'rejected', diagnostics: existing.diagnostics };
      const binding = createContentUsageBinding({ ...exported.binding, owner: targetOwner });
      return await this.save(binding);
    } catch (error) { return rejectedFromError(error, 'binding-export.invalid'); }
  }

  private async legacyCharacterBinding(character: CharacterRecord): Promise<ContentUsageBindingV1> {
    const adapter = await this.catalogs.loadSrdAdapter();
    const sources = collectCharacterReferences(character);
    const records: ContentPackAddress[] = [];
    const legacyReferences: ContentUsageLegacyReference[] = [];
    for (const source of sources) {
      legacyReferences.push({ id: source.id, category: source.category, path: source.path });
      if (!isCatalogCategory(source.category)) continue;
      const resolution = adapter.resolveLegacyId(source.id, source.category);
      if (resolution.status === 'resolved') records.push(copyAddress(resolution.target));
    }
    return createContentUsageBinding({
      format: CONTENT_USAGE_BINDING_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
      owner: { kind: 'character', id: character.id },
      rulesCompatibility: { ...DEFAULT_RULES, rulesVersion: character.catalogSnapshot?.sourceVersion || DEFAULT_RULES.rulesVersion },
      packages: [directPin({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' })],
      records: uniqueAddresses(records), legacyReferences: uniqueLegacyReferences(legacyReferences),
    });
  }

  private checkRecordReference(binding: ContentUsageBindingV1, reference: ContentPackAddress): ContentPackDiagnostic[] {
    const matchingPins = binding.packages.filter((pin) => pin.packageId === reference.packageId);
    if (matchingPins.length !== 1) return [diagnostic('binding.reference-package-ambiguous', 'error', '$.records',
      `A referência ${reference.category}/${reference.recordId} não identifica uma única release pinada de ${reference.packageId}.`,
      'Fixe uma única versão por referência ou resolva o conflito antes de usar o conteúdo.')];
    const pin = matchingPins[0];
    const release = this.activeContent.getAvailablePackageRelease(pin);
    if (!release) return [diagnostic('binding.reference-package-unavailable', 'error', '$.records',
      `A release ${pin.packageId}@${pin.version} necessária por ${reference.recordId} está indisponível.`,
      'Recupere a release exata; a referência original permanece preservada.')];
    const record = release.records.find((candidate) => candidate.category === reference.category
      && candidate.id === reference.recordId && candidate.revision === reference.revision);
    if (!record) {
      const otherRevision = release.records.find((candidate) => candidate.category === reference.category && candidate.id === reference.recordId);
      return [diagnostic(otherRevision ? 'binding.reference-revision-unavailable' : 'binding.reference-unresolved', 'error', '$.records',
        otherRevision
          ? `A release contém ${reference.category}/${reference.recordId}, mas não na revisão ${reference.revision}.`
          : `A release não contém ${reference.category}/${reference.recordId}.`,
        'Restaure o registro/revisão referenciado ou faça um remapeamento explicitamente validado.')];
    }
    return record.behavior === 'declarative' && record.effects.length
      ? [diagnostic('binding.mechanics-unsupported', 'limitation', '$.records',
        `${reference.category}/${reference.recordId} declara efeitos sem consumidor mecânico Homebrew.`,
        'O registro pode ser inspecionado, mas seus efeitos não são executados nesta versão.')]
      : [];
  }

  private readStore(): StoreRead | StoreFailure {
    const scope = this.activeScope();
    if (!scope) return { status: 'unavailable', diagnostics: [diagnostic('binding.sign-in-required', 'error', '$',
      'Entre na conta local para consultar vinculações persistidas.', 'Use a conta proprietária dos personagens e campanhas.')] };
    const key = contentUsageBindingsStorageKey(scope);
    const inspected = this.storage.inspect<unknown>(key);
    if (inspected.status === 'unavailable') return { status: 'unavailable', diagnostics: [diagnostic('binding.storage-unavailable', 'error', '$',
      'O armazenamento de vinculações está indisponível; nenhum dado foi alterado.', 'Verifique as permissões locais e tente novamente.')] };
    if (inspected.status === 'invalid' || inspected.status === 'incompatible') return { status: inspected.status, diagnostics: [diagnostic(
      inspected.status === 'invalid' ? 'binding.store-invalid' : 'binding.store-incompatible', 'error', '$',
      'O sidecar de pins está inválido ou usa um envelope incompatível e foi preservado.',
      'Exporte/restaure uma cópia válida; o serviço não substituirá o armazenamento atual automaticamente.')] };
    if (inspected.status === 'missing') return { scope, key, store: createContentUsageBindingStore({
      format: CONTENT_USAGE_BINDING_STORE_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION, bindings: [],
    }) };
    try {
      return { scope, key, store: createContentUsageBindingStore(inspected.payload) };
    } catch (error) { return { status: 'invalid', diagnostics: Object.freeze(diagnosticsFromError(error, 'binding.store-invalid')) }; }
  }
}

function collectCharacterReferences(character: CharacterRecord): CharacterReferenceSource[] {
  const references: CharacterReferenceSource[] = [];
  const add = (reference: CharacterCatalogReference | undefined, path: string): void => {
    if (reference && typeof reference.id === 'string' && typeof reference.category === 'string') {
      references.push({ id: reference.id, category: reference.category, path });
    }
  };
  add(character.species, '$.species');
  add(character.background, '$.background');
  character.classProgression.forEach((progression, index) => {
    add({ id: progression.classId, category: 'classes' }, `$.classProgression[${index}].classId`);
    if (progression.subclassId) add({ id: progression.subclassId, category: 'subclasses' }, `$.classProgression[${index}].subclassId`);
  });
  character.feats.forEach((reference, index) => add(reference, `$.feats[${index}]`));
  character.languages.forEach((reference, index) => add(reference, `$.languages[${index}]`));
  character.inventory.forEach((item, index) => add(item.item, `$.inventory[${index}].item`));
  for (const [slot, reference] of Object.entries(character.equipment)) add(reference, `$.equipment.${slot}`);
  character.spells.forEach((reference, index) => add(reference, `$.spells[${index}]`));
  character.spellSelections?.forEach((selection, index) => add(selection.spell, `$.spellSelections[${index}].spell`));
  for (const [choice, reference] of Object.entries(character.startingEquipment?.classItemChoices ?? {})) add(reference, `$.startingEquipment.classItemChoices.${choice}`);
  for (const [choice, reference] of Object.entries(character.startingEquipment?.backgroundItemChoices ?? {})) add(reference, `$.startingEquipment.backgroundItemChoices.${choice}`);
  for (const [legacyId, binding] of Object.entries(LEGACY_SKILL_ENGINE_BINDINGS)) {
    if (character.selectedSkills.includes(binding.id)) references.push({ id: legacyId, category: 'skills', path: `$.selectedSkills.${binding.id}` });
  }
  return references;
}

function isCatalogCategory(category: ContentPackCategory): category is CatalogCategory {
  return (CATALOG_CATEGORIES as readonly string[]).includes(category);
}

function pinsFromPlan(plan: ContentPackResolutionPlan): ContentUsagePackagePin[] {
  return plan.resolvedPackages.map((entry) => ({
    packageId: entry.packageId, version: entry.version, role: entry.requested ? 'direct' : 'dependency',
    requiredBy: entry.requiredBy.map(({ packageId, version }) => ({ packageId, version })),
  }));
}

function directPin(identity: ContentPackIdentity): ContentUsagePackagePin {
  return { packageId: identity.packageId, version: identity.version, role: 'direct', requiredBy: [] };
}

function mergePins(pins: readonly ContentUsagePackagePin[]): ContentUsagePackagePin[] {
  const merged = new Map<string, ContentUsagePackagePin>();
  for (const pin of pins) {
    const key = identityKey(pin);
    const current = merged.get(key);
    if (!current) merged.set(key, { ...pin, requiredBy: [...pin.requiredBy] });
    else merged.set(key, { ...current, role: current.role === 'direct' || pin.role === 'direct' ? 'direct' : 'dependency',
      requiredBy: uniqueIdentities([...current.requiredBy, ...pin.requiredBy]) });
  }
  return [...merged.values()].sort(comparePins);
}

function uniqueIdentities(values: readonly ContentPackIdentity[]): ContentPackIdentity[] {
  const identities = new Map(values.map((value) => [identityKey(value), { packageId: value.packageId, version: value.version }]));
  return [...identities.values()].sort(compareIdentity);
}

function uniqueAddresses(values: readonly ContentPackAddress[]): ContentPackAddress[] {
  const result = new Map(values.map((value) => [addressKey(value), copyAddress(value)]));
  return [...result.values()].sort(compareAddress);
}

function uniqueLegacyReferences(values: readonly ContentUsageLegacyReference[]): ContentUsageLegacyReference[] {
  const result = new Map(values.map((value) => [`${value.category}\u0000${value.id}\u0000${value.path ?? ''}`, { ...value }]));
  return [...result.values()].sort((left, right) => compareText(left.category, right.category) || compareText(left.id, right.id)
    || compareText(left.path ?? '', right.path ?? ''));
}

function copyAddress(value: ContentPackAddress): ContentPackAddress {
  return { packageId: value.packageId, category: value.category, recordId: value.recordId, revision: value.revision };
}

function identityKey(value: ContentPackIdentity): string { return `${value.packageId}\u0000${value.version}`; }
function addressKey(value: ContentPackAddress): string { return `${value.packageId}\u0000${value.category}\u0000${value.recordId}\u0000${value.revision}`; }
function compareText(left: string, right: string): number { return left < right ? -1 : left > right ? 1 : 0; }
function compareIdentity(left: ContentPackIdentity, right: ContentPackIdentity): number {
  return compareText(left.packageId, right.packageId) || compareText(left.version, right.version);
}
function comparePins(left: ContentUsagePackagePin, right: ContentUsagePackagePin): number {
  return compareIdentity(left, right) || compareText(left.role, right.role);
}
function compareAddress(left: ContentPackAddress, right: ContentPackAddress): number {
  return compareText(left.packageId, right.packageId) || compareText(left.category, right.category)
    || compareText(left.recordId, right.recordId) || left.revision - right.revision;
}
function compareChanges(left: ContentBindingVersionChange, right: ContentBindingVersionChange): number {
  return compareText(left.packageId, right.packageId) || compareText(left.category ?? '', right.category ?? '')
    || compareText(left.recordId ?? '', right.recordId ?? '') || compareText(left.kind, right.kind);
}
function groupPinsById(pins: readonly ContentUsagePackagePin[]): Map<string, ContentUsagePackagePin[]> {
  const groups = new Map<string, ContentUsagePackagePin[]>();
  for (const pin of pins) groups.set(pin.packageId, [...(groups.get(pin.packageId) ?? []), pin]);
  return groups;
}
function sameSet(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function legacyResolutionDiagnostic(resolution: LegacyAliasResolution, path: string): ContentPackDiagnostic {
  if (resolution.status === 'resolved') return diagnostic('binding.legacy-reference-resolved', 'warning', path,
    `O alias ${resolution.legacyId} foi resolvido, mas a referência continua legada.`, 'Use o endereço qualificado na próxima exportação versionada.');
  const code = resolution.status === 'unknown' ? 'binding.legacy-reference-unknown'
    : resolution.status === 'ambiguous' ? 'binding.legacy-reference-ambiguous'
      : resolution.status === 'cycle' ? 'binding.legacy-reference-cycle'
        : `binding.legacy-reference-${resolution.status}`;
  return diagnostic(code, 'warning', path, resolution.message,
    'Mantenha o identificador original e corrija a resolução explicitamente; nenhum substituto foi escolhido.');
}

function diagnostic(code: string, severity: ContentPackDiagnostic['severity'], path: string, message: string, remedy: string): ContentPackDiagnostic {
  return { code, severity, path, message, remedy };
}

function rejected(code: string, message: string, remedy: string): ContentBindingOperationResult {
  return { status: 'rejected', diagnostics: [diagnostic(code, 'error', '$', message, remedy)] };
}

function diagnosticsFromError(error: unknown, fallbackCode: string): ContentPackDiagnostic[] {
  if (error instanceof Error && 'issues' in error && Array.isArray((error as { issues?: unknown }).issues)) {
    return ((error as { issues: ContentUsageBindingIssue[] }).issues).map((item) => diagnostic(item.code || fallbackCode, 'error', item.path, item.message, item.remedy));
  }
  return [diagnostic(fallbackCode, 'error', '$', error instanceof Error ? error.message : 'A vinculação não passou pela validação.',
    'Revise o contrato de pins sem alterar o personagem ou a campanha original.')];
}

function rejectedFromError(error: unknown, fallbackCode: string): ContentBindingOperationResult {
  return { status: 'rejected', diagnostics: diagnosticsFromError(error, fallbackCode) };
}

