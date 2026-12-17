import {
  CONTENT_PACK_LIMITS, ContentPack, ContentPackAddress, ContentPackCompatibilityPolicy,
  ContentPackIssue, ContentPackReference, ContentPackValidationError, CURRENT_CONTENT_PACK_COMPATIBILITY,
  getContentPackCompatibilityIssues, validateContentPackStructure,
} from './content-pack-schema';
import {
  classifyContentNamespace, inspectPersonalPackageIdentity, LegacyIdAliasResolver, SRD_CONTENT_PACKAGE_ID,
} from './legacy-id-aliases';

export type ContentPackDiagnosticSeverity = 'error' | 'warning' | 'limitation';
export interface ContentPackDiagnostic {
  code: string;
  severity: ContentPackDiagnosticSeverity;
  path: string;
  message: string;
  remedy: string;
  recordId?: string;
  dependencyChain?: readonly string[];
}

export type ContentPackDependencyStatus =
  | 'not-evaluated' | 'not-required' | 'satisfied' | 'unverified' | 'missing' | 'incompatible' | 'ambiguous' | 'cyclic' | 'invalid';
export type ContentPackCompatibilityStatus = 'not-evaluated' | 'compatible' | 'incompatible';
export type ContentPackReferenceStatus = 'not-evaluated' | 'resolved' | 'unverified' | 'unresolved';
export type ContentPackMechanicsStatus = 'not-evaluated' | 'descriptive-only' | 'declared-unsupported';

export interface ContentPackValidationReport {
  structuralStatus: 'valid' | 'invalid';
  compatibilityStatus: ContentPackCompatibilityStatus;
  dependencyStatus: ContentPackDependencyStatus;
  referenceStatus: ContentPackReferenceStatus;
  mechanicsStatus: ContentPackMechanicsStatus;
  structurallyValid: boolean;
  dependenciesSatisfied: boolean | null;
  referencesResolved: boolean | null;
  mechanicallyExecutable: false;
  validatedPackage?: ContentPack;
  diagnostics: readonly ContentPackDiagnostic[];
}

export interface ContentPackValidationContext {
  compatibilityPolicy?: ContentPackCompatibilityPolicy;
  /** Installed package IDs that may not be replaced by this candidate. */
  installedPackageIds?: readonly string[];
  /** Validated package inventory available for dependency and reference checks; never modified. */
  availablePackages?: readonly unknown[];
  /** The V02-03 immutable resolver for qualified SRD addresses. */
  legacyIdResolver?: LegacyIdAliasResolver;
}

export interface ContentPackReferenceOccurrence {
  reference: ContentPackReference;
  path: string;
  recordId: string;
  source: ContentPackAddress;
}
interface AvailablePackageIndex {
  byIdentity: Map<string, ContentPack[]>;
  identityCount: Map<string, number>;
  versionsById: Map<string, Set<string>>;
  invalidIds: Set<string>;
  reservedIds: Set<string>;
  incompatibleIdentities: Set<string>;
  tooLarge: boolean;
}

const packageKey = (packageId: string, version: string): string => `${packageId}\u0000${version}`;
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

/** Runs schema, identity, dependency, reference, file-path and execution-capability checks without mutation or installation. */
export function validateContentPackPipeline(value: unknown, context: ContentPackValidationContext = {}): ContentPackValidationReport {
  const diagnostics: ContentPackDiagnostic[] = [];
  const policy = context.compatibilityPolicy ?? CURRENT_CONTENT_PACK_COMPATIBILITY;
  let pack: ContentPack;

  try {
    pack = validateContentPackStructure(value);
  } catch (error) {
    if (!(error instanceof ContentPackValidationError)) throw error;
    diagnostics.push(...error.issues.map((issue) => fromSchemaIssue(issue, value)));
    return makeReport('invalid', 'not-evaluated', 'not-evaluated', 'not-evaluated', 'not-evaluated', null, null, undefined, diagnostics);
  }

  const compatibilityIssues = getContentPackCompatibilityIssues(pack, policy);
  diagnostics.push(...compatibilityIssues.map((issue) => fromSchemaIssue(issue)));
  const compatibilityStatus: ContentPackCompatibilityStatus = compatibilityIssues.length ? 'incompatible' : 'compatible';

  const availableIds = (context.availablePackages ?? []).flatMap((item) => {
    const id = readOwnString(item, 'id');
    return id ? [id] : [];
  });
  const identityIssue = inspectPersonalPackageIdentity(pack.id, [...(context.installedPackageIds ?? []), ...availableIds]);
  if (identityIssue) {
    diagnostics.push({
      code: identityIssue.code,
      severity: 'error',
      path: '$.id',
      message: identityIssue.message,
      remedy: identityIssue.code === 'package-id.collision'
        ? 'Use uma identidade nova para duplicar o pacote; não substitua a versão já instalada.'
        : 'Gere um UUID v4 novo para o pacote pessoal; identidades oficiais são reservadas.',
    });
    return makeReport('invalid', compatibilityStatus, 'not-evaluated', 'not-evaluated', 'not-evaluated', null, null, pack, diagnostics);
  }

  const hasDependencyContext = context.availablePackages !== undefined;
  const available = hasDependencyContext
    ? buildAvailablePackageIndex(context.availablePackages ?? [], policy, diagnostics)
    : undefined;
  const resolvedDependencies = new Map<string, ContentPack>();
  let dependencyStatus: ContentPackDependencyStatus = pack.dependencies.length ? 'unverified' : 'not-required';

  if (pack.dependencies.length && !hasDependencyContext) {
    pack.dependencies.forEach((dependency, index) => diagnostics.push({
      code: 'dependency.context-required',
      severity: 'warning',
      path: `$.dependencies[${index}]`,
      message: `A dependência ${dependency.packageId}@${dependency.version} foi declarada, mas o inventário disponível não foi informado.`,
      remedy: 'Passe o inventário local validado para confirmar a versão e as referências; esta prévia não instala o pacote.',
      dependencyChain: [pack.id, dependency.packageId],
    }));
  } else if (available && pack.dependencies.length) {
    const visited = new Set<string>();
    const visiting: string[] = [];
    const walk = (current: ContentPack): void => {
      const currentKey = packageKey(current.id, current.version);
      if (visiting.includes(currentKey)) return;
      if (visited.has(currentKey)) return;
      visiting.push(currentKey);

      const dependencies = current.dependencies
        .map((dependency, index) => ({ dependency, index }))
        .sort((left, right) => compareText(left.dependency.packageId, right.dependency.packageId)
          || compareText(left.dependency.version, right.dependency.version));
      for (const { dependency, index } of dependencies) {
        const resolution = resolveAvailableDependency(dependency.packageId, dependency.version, available, pack);
        const direct = current.id === pack.id && current.version === pack.version;
        const path = direct ? `$.dependencies[${index}]` : '$.dependencies';
        const chain = [...visiting.map((key) => key.slice(0, key.indexOf('\u0000'))), dependency.packageId];

        if ('failure' in resolution) {
          const issue = dependencyFailure(resolution.failure, dependency.packageId, dependency.version, path, chain);
          diagnostics.push(issue);
          continue;
        }

        const dependencyPack = resolution.pack;
        if (direct) resolvedDependencies.set(dependency.packageId, dependencyPack);
        const dependencyKey = packageKey(dependencyPack.id, dependencyPack.version);
        const cycleStart = visiting.indexOf(dependencyKey);
        if (cycleStart >= 0) {
          const cycleKeys = [...visiting.slice(cycleStart), dependencyKey];
          diagnostics.push({
            code: 'dependency.cycle',
            severity: 'error',
            path,
            message: `As dependências formam um ciclo: ${cycleKeys.map((key) => key.slice(0, key.indexOf('\u0000'))).join(' → ')}.`,
            remedy: 'Remova uma dependência do ciclo ou divida os pacotes para que o grafo fique acíclico.',
            dependencyChain: cycleKeys.map((key) => `${key.slice(0, key.indexOf('\u0000'))}@${key.slice(key.indexOf('\u0000') + 1)}`),
          });
          continue;
        }
        walk(dependencyPack);
      }

      visiting.pop();
      visited.add(currentKey);
    };

    if (available.tooLarge) {
      diagnostics.push({
        code: 'dependency.graph-limit', severity: 'error', path: '$.dependencies',
        message: `O inventário contém mais de ${CONTENT_PACK_LIMITS.dependencyGraphPackages} pacotes; a resolução foi interrompida dentro do limite seguro.`,
        remedy: 'Reduza o inventário de validação ao conjunto de pacotes candidatos e suas dependências.',
      });
      dependencyStatus = 'unverified';
    } else {
      walk(pack);
      dependencyStatus = pack.dependencies.length ? dependencyStatusFromDiagnostics(diagnostics) : 'not-required';
    }
  }

  const referenceStatus = validateExternalReferences(pack, context, available, resolvedDependencies, diagnostics);
  const declaredEffects = pack.records.filter((record) => record.behavior === 'declarative');
  declaredEffects.forEach((record) => diagnostics.push({
    code: 'mechanics.no-consumer',
    severity: 'limitation',
    path: `$.records[${pack.records.indexOf(record)}].effects`,
    message: `O registro ${record.id} declara operações mecânicas, mas a versão atual não possui consumidor Homebrew para executá-las.`,
    remedy: 'Mantenha o registro como descritivo ou aguarde um consumidor tipado e compatível antes de apresentá-lo como regra ativa.',
    recordId: record.id,
  }));
  const files = pack.files ?? [];
  if (files.length) files.forEach((file, index) => diagnostics.push({
    code: 'file.bytes-unavailable',
    severity: 'limitation',
    path: `$.files[${index}]`,
    message: `O manifesto declara ${file.path}, mas não inclui os bytes para comparar tamanho ou SHA-256.`,
    remedy: 'Use este relatório apenas como validação do manifesto; a futura importação deve conferir os bytes antes de gravar ou exibir a mídia.',
  }));

  return makeReport(
    'valid',
    compatibilityStatus,
    dependencyStatus,
    referenceStatus,
    declaredEffects.length ? 'declared-unsupported' : 'descriptive-only',
    dependencyStatus === 'unverified' ? null : dependencyStatus === 'not-required' || dependencyStatus === 'satisfied',
    referenceStatus === 'not-evaluated' || referenceStatus === 'unverified' ? null : referenceStatus === 'resolved',
    pack,
    diagnostics,
  );
}

function buildAvailablePackageIndex(values: readonly unknown[], policy: ContentPackCompatibilityPolicy, diagnostics: ContentPackDiagnostic[]): AvailablePackageIndex {
  const index: AvailablePackageIndex = {
    byIdentity: new Map(), identityCount: new Map(), versionsById: new Map(), invalidIds: new Set(),
    reservedIds: new Set(), incompatibleIdentities: new Set(), tooLarge: false,
  };
  if (values.length > CONTENT_PACK_LIMITS.dependencyGraphPackages) {
    index.tooLarge = true;
    return index;
  }

  values.forEach((value, itemIndex) => {
    const id = readOwnString(value, 'id');
    const version = readOwnString(value, 'version');
    try {
      const pack = validateContentPackStructure(value);
      if (classifyContentNamespace(pack.id) !== 'homebrew') {
        index.reservedIds.add(pack.id);
        return;
      }
      const versions = index.versionsById.get(pack.id) ?? new Set<string>();
      versions.add(pack.version);
      index.versionsById.set(pack.id, versions);
      const key = packageKey(pack.id, pack.version);
      index.identityCount.set(key, (index.identityCount.get(key) ?? 0) + 1);
      if (getContentPackCompatibilityIssues(pack, policy).length) {
        index.incompatibleIdentities.add(key);
        return;
      }
      const matches = index.byIdentity.get(key) ?? [];
      matches.push(pack);
      index.byIdentity.set(key, matches);
    } catch {
      if (id) index.invalidIds.add(id);
      diagnostics.push({
        code: 'dependency.inventory-invalid', severity: 'warning', path: `$.availablePackages[${itemIndex}]`,
        message: `O pacote disponível ${id ?? '(ID ilegível)'}${version ? `@${version}` : ''} não passou pelo schema atual e não pode satisfazer dependências.`,
        remedy: 'Corrija ou exporte o pacote inválido; o validador não o usa como destino e não sobrescreve dados.',
      });
    }
  });
  return index;
}

type DependencyResolution = { pack: ContentPack } | { failure: 'missing' | 'incompatible' | 'compatibility' | 'ambiguous' | 'invalid' | 'reserved' };
function resolveAvailableDependency(packageId: string, version: string, index: AvailablePackageIndex, rootPackage?: ContentPack): DependencyResolution {
  if (rootPackage?.id === packageId) return rootPackage.version === version ? { pack: rootPackage } : { failure: 'incompatible' };
  if (classifyContentNamespace(packageId) !== 'homebrew' || index.reservedIds.has(packageId)) return { failure: 'reserved' };
  if (index.invalidIds.has(packageId)) return { failure: 'invalid' };
  const identity = packageKey(packageId, version);
  const exact = index.byIdentity.get(identity) ?? [];
  if ((index.identityCount.get(identity) ?? 0) > 1) return { failure: 'ambiguous' };
  if (index.incompatibleIdentities.has(identity)) return { failure: 'compatibility' };
  if (exact.length > 1) return { failure: 'ambiguous' };
  if (exact.length === 1) return { pack: exact[0] };
  if (index.versionsById.has(packageId)) return { failure: 'incompatible' };
  return { failure: 'missing' };
}

function dependencyFailure(
  failure: Exclude<DependencyResolution, { pack: ContentPack }>['failure'],
  packageId: string,
  version: string,
  path: string,
  chain: readonly string[],
): ContentPackDiagnostic {
  const messages: Record<typeof failure, { code: string; message: string; remedy: string }> = {
    missing: { code: 'dependency.missing', message: `O pacote exigido ${packageId}@${version} não está disponível.`, remedy: 'Inclua a release exata no conjunto de validação; esta etapa não a instala automaticamente.' },
    incompatible: { code: 'dependency.incompatible', message: `O pacote ${packageId} existe, mas a release ${version} exigida não está disponível.`, remedy: 'Disponibilize a versão exata declarada ou publique uma nova versão do pacote que atualize a dependência.' },
    compatibility: { code: 'dependency.compatibility', message: `O pacote ${packageId}@${version} existe, mas declara regras ou Engine API incompatíveis com esta aplicação.`, remedy: 'Use uma release compatível com a política atual ou valide-a em uma aplicação que suporte a faixa declarada.' },
    ambiguous: { code: 'dependency.ambiguous', message: `Há mais de um pacote ${packageId}@${version} no inventário; não é possível escolher um destino determinístico.`, remedy: 'Remova a colisão de identidade/release do inventário antes de validar novamente.' },
    invalid: { code: 'dependency.invalid-package', message: `O pacote ${packageId}@${version} está presente, mas é inválido e não pode satisfazer a dependência.`, remedy: 'Corrija o pacote dependido e valide-o pelo mesmo schema antes de incluí-lo no inventário.' },
    reserved: { code: 'dependency.builtin-unavailable', message: `A identidade oficial ${packageId} é reservada, mas ainda não existe uma release oficial de pacote disponível para resolver ${version}.`, remedy: 'Não importe um pacote pessoal com essa identidade; a ponte do catálogo oficial será definida na V02-06.' },
  };
  const result = messages[failure];
  return { ...result, severity: 'error', path, dependencyChain: chain };
}

function validateExternalReferences(
  pack: ContentPack,
  context: ContentPackValidationContext,
  available: AvailablePackageIndex | undefined,
  resolvedDependencies: ReadonlyMap<string, ContentPack>,
  diagnostics: ContentPackDiagnostic[],
): ContentPackReferenceStatus {
  let status: Exclude<ContentPackReferenceStatus, 'not-evaluated'> = 'resolved';
  for (const occurrence of collectContentPackReferences(pack)) {
    const reference = occurrence.reference;
    if (reference.packageId === pack.id) continue; // The schema validator already checks local identity, category and revision.

    if (reference.packageId === SRD_CONTENT_PACKAGE_ID) {
      if (!context.legacyIdResolver) {
        if (status === 'resolved') status = 'unverified';
        diagnostics.push({
          code: 'reference.official-unverified', severity: 'warning', path: occurrence.path,
          message: `A referência SRD ${reference.category}/${reference.recordId}@${reference.revision} exige o resolver oficial da V02-03.`,
          remedy: 'Passe LegacyIdAliasResolver.fromOfficialCatalogs(...) para verificar o alias, a categoria e a revisão sem procurar por nome.',
          recordId: occurrence.recordId,
        });
        continue;
      }
      const resolved = context.legacyIdResolver.resolve(reference.recordId, { category: reference.category, packageId: SRD_CONTENT_PACKAGE_ID });
      if (resolved.status !== 'resolved') {
        status = 'unresolved';
        diagnostics.push({
          code: `reference.official-${resolved.status}`, severity: 'error', path: occurrence.path,
          message: `O alias SRD ${reference.recordId} não resolve: ${resolved.message}`,
          remedy: 'Use o ID legado exato, a categoria e a revisão do mapa oficial V02-03; aliases oficiais não podem ser sobrescritos.',
          recordId: occurrence.recordId,
        });
      } else if (!sameAddress(reference, resolved.target)) {
        status = 'unresolved';
        diagnostics.push({
          code: 'reference.revision-mismatch', severity: 'error', path: occurrence.path,
          message: `A referência não corresponde ao endereço oficial resolvido ${resolved.target.category}/${resolved.target.recordId}@${resolved.target.revision}.`,
          remedy: 'Atualize categoria, ID e revisão para o endereço qualificado do catálogo oficial.',
          recordId: occurrence.recordId,
        });
      }
      continue;
    }

    if (!available) {
      if (status === 'resolved') status = 'unverified';
      diagnostics.push({
        code: 'reference.context-required', severity: 'warning', path: occurrence.path,
        message: `O alvo ${reference.packageId}/${reference.category}/${reference.recordId}@${reference.revision} não foi verificado porque o inventário disponível não foi informado.`,
        remedy: 'Passe os pacotes já validados que compõem o contexto; a validação não os instala nem altera.',
        recordId: occurrence.recordId,
      });
      continue;
    }

    const dependencyPack = resolvedDependencies.get(reference.packageId);
    if (!dependencyPack) { status = 'unresolved'; continue; } // The dependency diagnostic already describes the unresolved package/version.
    const target = dependencyPack.records.find((record) => record.id === reference.recordId);
    if (!target) {
      status = 'unresolved';
      diagnostics.push({
        code: 'reference.target-missing', severity: 'error', path: occurrence.path,
        message: `O pacote dependido não contém o registro ${reference.category}/${reference.recordId}.`,
        remedy: 'Corrija a referência ou use uma release dependida que contenha o registro esperado.',
        recordId: occurrence.recordId,
      });
    } else if (target.category !== reference.category) {
      status = 'unresolved';
      diagnostics.push({
        code: 'reference.category-mismatch', severity: 'error', path: occurrence.path,
        message: `O registro ${reference.recordId} pertence à categoria ${target.category}, não ${reference.category}.`,
        remedy: 'Use a categoria exata do registro dependido; não resolva a referência por nome.',
        recordId: occurrence.recordId,
      });
    } else if (target.revision !== reference.revision) {
      status = 'unresolved';
      diagnostics.push({
        code: 'reference.revision-mismatch', severity: 'error', path: occurrence.path,
        message: `O registro dependido está na revisão ${target.revision}, mas a referência exige ${reference.revision}.`,
        remedy: 'Atualize a revisão da referência ou escolha uma release que preserve a revisão pinada.',
        recordId: occurrence.recordId,
      });
    }
  }
  return status;
}

/** Extracts qualified references from record relations, derivation and typed effect fields without changing the package. */
export function collectContentPackReferences(pack: ContentPack): ContentPackReferenceOccurrence[] {
  const occurrences: ContentPackReferenceOccurrence[] = [];
  pack.records.forEach((record, recordIndex) => {
    const add = (reference: ContentPackReference | undefined, path: string): void => {
      if (reference) occurrences.push({ reference, path, recordId: record.id,
        source: { packageId: pack.id, category: record.category, recordId: record.id, revision: record.revision },
      });
    };
    record.references.forEach((reference, index) => add(reference, `$.records[${recordIndex}].references[${index}]`));
    add(record.derivedFrom, `$.records[${recordIndex}].derivedFrom`);
    record.effects.forEach((effect, effectIndex) => {
      const data = effect as unknown as Record<string, unknown>;
      for (const field of ['reference', 'skill']) {
        const value = data[field];
        if (isContentPackReference(value)) add(value, `$.records[${recordIndex}].effects[${effectIndex}].${field}`);
      }
      for (const field of ['options', 'grants']) {
        const values = data[field];
        if (Array.isArray(values)) values.forEach((value, index) => {
          if (isContentPackReference(value)) add(value, `$.records[${recordIndex}].effects[${effectIndex}].${field}[${index}]`);
        });
      }
    });
  });
  return occurrences;
}

function isContentPackReference(value: unknown): value is ContentPackReference {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>)['packageId'] === 'string'
    && typeof (value as Record<string, unknown>)['recordId'] === 'string';
}

function dependencyStatusFromDiagnostics(diagnostics: readonly ContentPackDiagnostic[]): ContentPackDependencyStatus {
  const codes = new Set(diagnostics.map((item) => item.code));
  if (codes.has('dependency.cycle')) return 'cyclic';
  if (codes.has('dependency.ambiguous')) return 'ambiguous';
  if (codes.has('dependency.incompatible') || codes.has('dependency.compatibility')) return 'incompatible';
  if (codes.has('dependency.invalid-package') || codes.has('dependency.graph-limit')) return 'invalid';
  if (codes.has('dependency.missing') || codes.has('dependency.builtin-unavailable')) return 'missing';
  if ([...codes].some((code) => code.startsWith('dependency.') && code !== 'dependency.inventory-invalid')) return 'unverified';
  return 'satisfied';
}

function fromSchemaIssue(issue: ContentPackIssue, source?: unknown): ContentPackDiagnostic {
  const remedy = issue.code.startsWith('file.') || issue.path.startsWith('$.files')
    ? 'Revise o manifesto de mídia: use caminho relativo permitido, metadados coerentes e limites do schema.'
    : issue.code.startsWith('compat.')
      ? 'Ajuste systemId, versão das regras e faixa de Engine API para uma combinação suportada.'
      : issue.code.startsWith('dependency.') || issue.code.startsWith('reference.')
        ? 'Corrija a dependência ou referência qualificada; mantenha packageId, categoria, recordId e revisão exatos.'
        : issue.code.startsWith('effect.') || issue.code.startsWith('json.executable')
          ? 'Remova a operação/campo não suportado ou mantenha o conteúdo descritivo; não inclua scripts ou código.'
          : 'Corrija o campo indicado de acordo com o schema v1 e valide novamente antes de qualquer gravação.';
  const recordId = recordIdForIssue(source, issue.path);
  return { ...issue, severity: 'error', remedy, ...(recordId ? { recordId } : {}) };
}

function recordIdForIssue(source: unknown, path: string): string | undefined {
  const match = /^\$\.records\[(\d+)\](?:\.|$)/.exec(path);
  if (!match || typeof source !== 'object' || source === null) return undefined;
  const recordsDescriptor = Object.getOwnPropertyDescriptor(source, 'records');
  if (!recordsDescriptor || !('value' in recordsDescriptor) || !Array.isArray(recordsDescriptor.value)) return undefined;
  const recordDescriptor = Object.getOwnPropertyDescriptor(recordsDescriptor.value, match[1]);
  return recordDescriptor && 'value' in recordDescriptor ? readOwnString(recordDescriptor.value, 'id') : undefined;
}

function makeReport(
  structuralStatus: 'valid' | 'invalid',
  compatibilityStatus: ContentPackCompatibilityStatus,
  dependencyStatus: ContentPackDependencyStatus,
  referenceStatus: ContentPackReferenceStatus,
  mechanicsStatus: ContentPackMechanicsStatus,
  dependenciesSatisfied: boolean | null,
  referencesResolved: boolean | null,
  validatedPackage: ContentPack | undefined,
  diagnostics: readonly ContentPackDiagnostic[],
): ContentPackValidationReport {
  const sorted = [...diagnostics].sort((left, right) => compareText(left.path, right.path)
    || compareText(left.code, right.code) || compareText(left.message, right.message));
  return {
    structuralStatus,
    compatibilityStatus,
    dependencyStatus,
    referenceStatus,
    mechanicsStatus,
    structurallyValid: structuralStatus === 'valid',
    dependenciesSatisfied,
    referencesResolved,
    mechanicallyExecutable: false,
    ...(validatedPackage ? { validatedPackage } : {}),
    diagnostics: sorted,
  };
}

function sameAddress(reference: ContentPackAddress, target: ContentPackAddress): boolean {
  return reference.packageId === target.packageId && reference.category === target.category
    && reference.recordId === target.recordId && reference.revision === target.revision;
}

function readOwnString(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && 'value' in descriptor && typeof descriptor.value === 'string' ? descriptor.value : undefined;
}
