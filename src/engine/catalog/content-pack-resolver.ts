import {
  ContentPack, ContentPackAddress, ContentPackCompatibilityPolicy, ContentPackReference,
  ContentPackValidationError, CURRENT_CONTENT_PACK_COMPATIBILITY, getContentPackCompatibilityIssues,
  isContentPackId, isContentPackSemVer, validateContentPackStructure,
} from './content-pack-schema';
import {
  classifyContentNamespace, LegacyAliasRegistrationError, LegacyIdAliasResolver,
  PersonalLegacyAliasDefinition, SRD_CONTENT_PACKAGE_ID,
} from './legacy-id-aliases';
import {
  collectContentPackReferences, ContentPackDiagnostic, ContentPackDiagnosticSeverity,
} from './content-pack-validation';

export const CONTENT_PACK_RESOLUTION_LIMITS = {
  packages: 256,
  roots: 256,
  dependencyEdges: 16_384,
  aliases: 4_096,
} as const;

export interface ContentPackResolutionRequest {
  packageId: string;
  /** Schema v1 uses exact SemVer pins; ranges are deliberately not inferred or selected. */
  version: string;
}

export interface PersonalPackageAliasSet {
  packageId: string;
  aliases: readonly PersonalLegacyAliasDefinition[];
}

export interface ContentPackResolutionInput {
  requestedPackages: readonly ContentPackResolutionRequest[];
  /** Account-scoped inventory supplied by the caller; this resolver never reads or writes storage. */
  availablePackages: readonly unknown[];
  /** Trusted application releases only; personal candidates must always use availablePackages. */
  builtinPackages?: readonly unknown[];
  compatibilityPolicy?: ContentPackCompatibilityPolicy;
  legacyIdResolver?: LegacyIdAliasResolver;
  /** Compatibility aliases for external legacy importers; aliases are not a field in package schema v1. */
  personalAliases?: readonly PersonalPackageAliasSet[];
}

export interface ContentPackIdentity {
  packageId: string;
  version: string;
}

export interface ContentPackResolvedEntry extends ContentPackIdentity {
  name: string;
  kind: ContentPack['kind'];
  namespace: 'srd' | 'amandoka' | 'homebrew';
  requested: boolean;
  blocked: boolean;
  requiredBy: readonly ContentPackIdentity[];
}

export interface ContentPackResolvedReference {
  source: ContentPackIdentity & Pick<ContentPackAddress, 'category' | 'recordId' | 'revision'>;
  path: string;
  reference: ContentPackReference;
  status: 'resolved' | 'unresolved' | 'unverified';
  target?: ContentPackAddress;
}

export interface ContentPackBlockedEntry extends ContentPackIdentity {
  reasonCodes: readonly string[];
}

export interface ContentPackResolutionPlan {
  status: 'resolved' | 'blocked';
  ready: boolean;
  mechanicallyExecutable: false;
  requestedPackages: readonly ContentPackResolutionRequest[];
  resolvedPackages: readonly ContentPackResolvedEntry[];
  selectedVersions: readonly ContentPackIdentity[];
  loadOrder: readonly ContentPackIdentity[];
  transitiveDependencies: readonly ContentPackIdentity[];
  referencedRecords: readonly ContentPackResolvedReference[];
  conflicts: readonly ContentPackDiagnostic[];
  blockedPackages: readonly ContentPackBlockedEntry[];
  diagnostics: readonly ContentPackDiagnostic[];
}

interface RawCandidate {
  value: unknown;
  index: number;
}

interface CandidateIndex {
  byIdentity: Map<string, RawCandidate[]>;
  ids: Set<string>;
}

interface SelectedNode {
  pack: ContentPack;
  key: string;
  dependencies: Set<string>;
  requiredBy: Set<string>;
  requested: boolean;
}

interface PackageLookupSuccess { node: SelectedNode; }
interface PackageLookupFailure { code: string; packageId: string; version: string; }
type PackageLookup = PackageLookupSuccess | PackageLookupFailure;

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;
const identityKey = (packageId: string, version: string): string => `${packageId}\u0000${version}`;
const identityLabel = ({ packageId, version }: ContentPackIdentity): string => `${packageId}@${version}`;

/**
 * Resolves a requested package set into a deterministic, read-only plan. Package releases and
 * dependencies are exact SemVer pins in schema v1; this function never guesses a replacement.
 */
export function resolveContentPackSet(input: ContentPackResolutionInput): ContentPackResolutionPlan {
  const diagnostics: ContentPackDiagnostic[] = [];
  const requestedPackages: ContentPackResolutionRequest[] = [];
  const requestedKeys = new Set<string>();
  const nodes = new Map<string, SelectedNode>();
  const selectedVersionsById = new Map<string, Set<string>>();
  const blockedReasons = new Map<string, Set<string>>();
  const blockedRequested = new Map<string, Set<string>>();
  const compatibilityPolicy = input.compatibilityPolicy ?? CURRENT_CONTENT_PACK_COMPATIBILITY;

  const addDiagnostic = (
    code: string,
    severity: ContentPackDiagnosticSeverity,
    path: string,
    message: string,
    remedy: string,
    dependencyChain?: readonly string[],
    recordId?: string,
  ): void => {
    diagnostics.push({ code, severity, path, message, remedy,
      ...(dependencyChain ? { dependencyChain: [...dependencyChain] } : {}),
      ...(recordId ? { recordId } : {}),
    });
  };

  const markBlocked = (key: string, code: string): void => {
    const reasons = blockedReasons.get(key) ?? new Set<string>();
    reasons.add(code);
    blockedReasons.set(key, reasons);
  };

  const markRequestedBlocked = (key: string, code: string): void => {
    const reasons = blockedRequested.get(key) ?? new Set<string>();
    reasons.add(code);
    blockedRequested.set(key, reasons);
  };

  const normalizedRequests = normalizeRequests(input.requestedPackages, requestedPackages, requestedKeys, addDiagnostic);
  if (input.requestedPackages.length > CONTENT_PACK_RESOLUTION_LIMITS.roots) {
    addDiagnostic('resolution.root-limit', 'error', '$.requestedPackages',
      `Foram solicitados mais de ${CONTENT_PACK_RESOLUTION_LIMITS.roots} pacotes.`,
      'Reduza a seleção inicial e resolva os pacotes em conjuntos menores.');
    normalizedRequests.forEach((request) => markRequestedBlocked(identityKey(request.packageId, request.version), 'resolution.root-limit'));
    return finalizePlan(requestedPackages, nodes, selectedVersionsById, blockedReasons, blockedRequested, [], diagnostics);
  }
  const builtinPackages = input.builtinPackages ?? [];
  if (input.availablePackages.length + builtinPackages.length > CONTENT_PACK_RESOLUTION_LIMITS.packages) {
    addDiagnostic('resolution.graph-limit', 'error', '$.availablePackages',
      `O inventário excede o limite de ${CONTENT_PACK_RESOLUTION_LIMITS.packages} pacotes.`,
      'Forneça somente os candidatos pessoais necessários e os pacotes nativos registrados pela aplicação.');
    for (const request of normalizedRequests) {
      const key = identityKey(request.packageId, request.version);
      markRequestedBlocked(key, 'resolution.graph-limit');
    }
    return finalizePlan(requestedPackages, nodes, selectedVersionsById, blockedReasons, blockedRequested, [], diagnostics);
  }

  const candidateIndex = indexCandidates(input.availablePackages);
  const builtinCandidateIndex = indexCandidates(builtinPackages);
  const validatedPackages = new Map<string, ContentPack | PackageLookupFailure>();
  const visitState = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const cycleKeys = new Set<string>();
  let edgeCount = 0;

  const lookup = (packageId: string, version: string, path: string, chain: readonly string[]): PackageLookup => {
    const key = identityKey(packageId, version);
    const cached = validatedPackages.get(key);
    if (cached) return isLookupFailure(cached) ? cached : { node: getOrCreateNode(cached, key, nodes) };

    if (!isContentPackId(packageId)) {
      const failure: PackageLookupFailure = { code: 'package.id-invalid', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', path, `O ID de pacote ${packageId} não usa o formato URN UUID v4 do schema v1.`,
        'Use o ID estável declarado no pacote, sem derivá-lo do nome.', chain);
      return failure;
    }
    if (!isContentPackSemVer(version)) {
      const failure: PackageLookupFailure = { code: 'package.version-invalid', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', path, `A versão ${version} de ${packageId} não é uma release SemVer exata válida.`,
        'Use MAJOR.MINOR.PATCH; o schema v1 não aceita faixas ou seleção automática de versões.', chain);
      return failure;
    }
    const namespace = classifyContentNamespace(packageId);
    if (namespace !== 'homebrew' && packageId !== SRD_CONTENT_PACKAGE_ID) {
      const failure: PackageLookupFailure = { code: 'package.builtin-unavailable', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', path,
        `A identidade oficial reservada ${packageId} ainda não possui uma release nativa registrada.`,
        'Solicite somente pacotes oficiais registrados pela aplicação; pacotes pessoais não podem reivindicar este namespace.', chain);
      return failure;
    }

    const isBuiltin = namespace !== 'homebrew';
    if (isBuiltin && candidateIndex.ids.has(packageId)) {
      const failure: PackageLookupFailure = { code: 'package.builtin-collision', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', path,
        `O inventário pessoal contém uma tentativa de usar a identidade oficial reservada ${packageId}.`,
        'Remova a cópia pessoal. A resolução oficial usa exclusivamente o registro nativo confiável da aplicação.', chain);
      return failure;
    }

    const sourceIndex = isBuiltin ? builtinCandidateIndex : candidateIndex;
    const sourceName = isBuiltin ? 'builtinPackages' : 'availablePackages';
    const candidates = sourceIndex.byIdentity.get(key) ?? [];
    if (candidates.length > 1) {
      const failure: PackageLookupFailure = { code: isBuiltin ? 'package.builtin-duplicate' : 'package.identity-duplicate', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', path,
        `${isBuiltin ? 'O registro nativo' : 'O inventário'} contém ${candidates.length} entradas com a mesma identidade ${identityLabel({ packageId, version })}.`,
        'Corrija o registro duplicado; o resolver não escolhe uma cópia pela ordem de entrada.', chain);
      return failure;
    }
    if (!candidates.length) {
      const failure: PackageLookupFailure = {
        code: isBuiltin
          ? builtinCandidateIndex.ids.has(packageId) ? 'dependency.version-incompatible' : 'package.builtin-unavailable'
          : candidateIndex.ids.has(packageId) ? 'dependency.version-incompatible' : 'dependency.missing',
        packageId, version,
      };
      validatedPackages.set(key, failure);
      const versionMismatch = failure.code === 'dependency.version-incompatible';
      addDiagnostic(failure.code, 'error', path,
        versionMismatch
          ? `O pacote ${packageId} existe no inventário nativo ou pessoal, mas não há a release exata ${version}.`
          : isBuiltin
            ? `A release nativa exata ${identityLabel({ packageId, version })} não está registrada pela aplicação.`
            : `O pacote exigido ${identityLabel({ packageId, version })} não está disponível.`,
        versionMismatch
          ? 'Use a release exata disponível ou atualize explicitamente o pin; versões não são substituídas automaticamente.'
          : isBuiltin
            ? 'Use uma versão nativa registrada; um pacote pessoal não pode fornecer nem substituir o ID SRD.'
            : 'Inclua a release exata no inventário fornecido; esta função não instala pacotes.', chain);
      return failure;
    }

    const raw = candidates[0];
    const candidatePath = `$.${sourceName}[${raw.index}]`;
    let pack: ContentPack;
    try {
      pack = validateContentPackStructure(raw.value);
    } catch (error) {
      const failure: PackageLookupFailure = { code: 'package.invalid', packageId, version };
      validatedPackages.set(key, failure);
      const issues = error instanceof ContentPackValidationError ? error.issues : [];
      if (issues.length) {
        issues.forEach((issue) => addDiagnostic('package.invalid', 'error', `${candidatePath}${issue.path.slice(1)}`,
          `${issue.code}: ${issue.message}`, 'Corrija o campo indicado e valide o pacote novamente antes de incluí-lo.', chain));
      } else {
        addDiagnostic(failure.code, 'error', candidatePath,
          `O pacote ${identityLabel({ packageId, version })} não passou pelo schema v1.`,
          'Corrija o pacote e valide-o pelo pipeline V02-04 antes de incluí-lo.', chain);
      }
      return failure;
    }
    if (pack.id !== packageId || pack.version !== version) {
      const failure: PackageLookupFailure = { code: 'package.identity-mismatch', packageId, version };
      validatedPackages.set(key, failure);
      addDiagnostic(failure.code, 'error', candidatePath,
        `A entrada não corresponde à identidade solicitada ${identityLabel({ packageId, version })}.`,
        'Corrija os dados da entrada; identidade e versão não são inferidas pelo nome.', chain);
      return failure;
    }
    const compatibilityIssues = getContentPackCompatibilityIssues(pack, compatibilityPolicy);
    if (compatibilityIssues.length) {
      const failure: PackageLookupFailure = { code: 'package.incompatible', packageId, version };
      validatedPackages.set(key, failure);
      compatibilityIssues.forEach((issue) => addDiagnostic(issue.code, 'error', `${candidatePath}${issue.path.slice(1)}`,
        issue.message, 'Use uma release compatível com as regras e a Engine API da aplicação.', chain));
      return failure;
    }

    validatedPackages.set(key, pack);
    return { node: getOrCreateNode(pack, key, nodes) };
  };

  const visit = (packageId: string, version: string, path: string, chain: readonly string[], requested: boolean, parentKey?: string): void => {
    const key = identityKey(packageId, version);
    const result = lookup(packageId, version, path, chain);
    if ('code' in result) {
      markBlocked(key, result.code);
      if (parentKey) markBlocked(parentKey, result.code);
      else markRequestedBlocked(key, result.code);
      return;
    }

    const node = result.node;
    if (requested) node.requested = true;
    const versions = selectedVersionsById.get(packageId) ?? new Set<string>();
    for (const otherVersion of [...versions].sort(compareText)) {
      if (otherVersion === version) continue;
      const otherKey = identityKey(packageId, otherVersion);
      const pair = [otherKey, key].sort(compareText);
      if (!cycleKeys.has(`version:${pair.join('|')}`)) {
        cycleKeys.add(`version:${pair.join('|')}`);
        addDiagnostic('package.version-conflict', 'error', path,
          `O conjunto exige versões incompatíveis do mesmo pacote: ${identityLabel({ packageId, version: otherVersion })} e ${identityLabel({ packageId, version })}.`,
          'Escolha releases cujas dependências concordem na mesma versão exata; o resolver não instala duas versões do mesmo packageId.',
          [...chain, identityLabel({ packageId, version })]);
      }
      markBlocked(otherKey, 'package.version-conflict');
      markBlocked(key, 'package.version-conflict');
      if (parentKey) markBlocked(parentKey, 'package.version-conflict');
    }
    versions.add(version);
    selectedVersionsById.set(packageId, versions);

    if (parentKey) {
      const parent = nodes.get(parentKey);
      parent?.dependencies.add(key);
      node.requiredBy.add(parentKey);
      edgeCount += 1;
      if (edgeCount > CONTENT_PACK_RESOLUTION_LIMITS.dependencyEdges) {
        addDiagnostic('resolution.edge-limit', 'error', '$.dependencies',
          `O grafo excedeu ${CONTENT_PACK_RESOLUTION_LIMITS.dependencyEdges} arestas.`,
          'Reduza o número de pacotes e dependências antes de resolver novamente.', chain);
        markBlocked(key, 'resolution.edge-limit');
        markBlocked(parentKey, 'resolution.edge-limit');
        return;
      }
    }

    const state = visitState.get(key);
    if (state === 1) {
      const start = stack.indexOf(key);
      const cycle = [...stack.slice(start), key];
      const canonical = canonicalCycle(cycle);
      const cycleTag = `cycle:${canonical.join('|')}`;
      if (!cycleKeys.has(cycleTag)) {
        cycleKeys.add(cycleTag);
        addDiagnostic('dependency.cycle', 'error', path,
          `As dependências formam um ciclo: ${cycle.map((entry) => identityLabel(parseIdentity(entry))).join(' → ')}.`,
          'Remova uma aresta do ciclo ou separe os pacotes para formar um grafo acíclico.',
          cycle.map((entry) => identityLabel(parseIdentity(entry))));
      }
      cycle.slice(0, -1).forEach((cycleKey) => markBlocked(cycleKey, 'dependency.cycle'));
      if (parentKey) markBlocked(parentKey, 'dependency.cycle');
      return;
    }
    if (state === 2) return;

    visitState.set(key, 1);
    stack.push(key);
    const dependencies = node.pack.dependencies.map((dependency, index) => ({ dependency, index }))
      .sort((left, right) => compareText(left.dependency.packageId, right.dependency.packageId)
        || compareText(left.dependency.version, right.dependency.version));
    dependencies.forEach(({ dependency, index }) => {
      const dependencyIdentity = identityLabel(dependency);
      const parentCandidates = classifyContentNamespace(node.pack.id) === 'homebrew'
        ? candidateIndex.byIdentity.get(key)
        : builtinCandidateIndex.byIdentity.get(key);
      const parentCollection = classifyContentNamespace(node.pack.id) === 'homebrew' ? 'availablePackages' : 'builtinPackages';
      visit(dependency.packageId, dependency.version, `$.${parentCollection}[${parentCandidates?.[0]?.index ?? 0}].dependencies[${index}]`,
        [...chain, dependencyIdentity], false, key);
    });
    stack.pop();
    visitState.set(key, 2);
  };

  for (const request of normalizedRequests) {
    visit(request.packageId, request.version, '$.requestedPackages', [identityLabel(request)], true);
  }

  detectDeclaredConflicts(nodes, markBlocked, addDiagnostic);
  const references = validateSelectedReferences(nodes, input.legacyIdResolver, candidateIndex, markBlocked, addDiagnostic);
  validatePersonalAliases(input.personalAliases ?? [], input.legacyIdResolver, nodes, markBlocked, addDiagnostic);
  propagateBlockedDependencies(nodes, blockedReasons);

  const allDiagnostics = sortDiagnostics(diagnostics);
  const hasErrors = allDiagnostics.some((diagnostic) => diagnostic.severity === 'error');
  const loadOrder = hasErrors ? [] : topologicalLoadOrder(nodes);
  if (!hasErrors && loadOrder.length !== nodes.size) {
    addDiagnostic('dependency.cycle', 'error', '$.dependencies',
      'O grafo não pode ser ordenado completamente porque contém um ciclo.',
      'Remova uma dependência circular e tente novamente.');
  }
  return finalizePlan(requestedPackages, nodes, selectedVersionsById, blockedReasons, blockedRequested,
    references, diagnostics);
}

function normalizeRequests(
  requests: readonly ContentPackResolutionRequest[],
  output: ContentPackResolutionRequest[],
  seen: Set<string>,
  addDiagnostic: (code: string, severity: ContentPackDiagnosticSeverity, path: string, message: string, remedy: string, chain?: readonly string[]) => void,
): ContentPackResolutionRequest[] {
  const ordered = [...requests].sort((left, right) => compareText(left.packageId, right.packageId) || compareText(left.version, right.version));
  ordered.forEach((request, index) => {
    const clean = { packageId: request.packageId, version: request.version };
    const key = identityKey(clean.packageId, clean.version);
    if (seen.has(key)) return;
    seen.add(key);
    output.push(clean);
    if (!isContentPackId(clean.packageId) || !isContentPackSemVer(clean.version)) {
      addDiagnostic('request.invalid', 'error', `$.requestedPackages[${index}]`,
        `A solicitação ${clean.packageId}@${clean.version} não é uma identidade de pacote e versão SemVer exata válidas.`,
        'Informe packageId UUID v4 e versão MAJOR.MINOR.PATCH exata; schema v1 não aceita intervalos.');
    }
  });
  return output;
}

function indexCandidates(values: readonly unknown[]): CandidateIndex {
  const byIdentity = new Map<string, RawCandidate[]>();
  const ids = new Set<string>();
  values.forEach((value, index) => {
    const id = readOwnString(value, 'id');
    const version = readOwnString(value, 'version');
    if (!id) return;
    ids.add(id);
    if (!version || !isContentPackSemVer(version)) return;
    const key = identityKey(id, version);
    const candidates = byIdentity.get(key) ?? [];
    candidates.push({ value, index });
    byIdentity.set(key, candidates);
  });
  return { byIdentity, ids };
}

function getOrCreateNode(pack: ContentPack, key: string, nodes: Map<string, SelectedNode>): SelectedNode {
  const existing = nodes.get(key);
  if (existing) return existing;
  const node: SelectedNode = { pack, key, dependencies: new Set(), requiredBy: new Set(), requested: false };
  nodes.set(key, node);
  return node;
}

function detectDeclaredConflicts(
  nodes: Map<string, SelectedNode>,
  markBlocked: (key: string, code: string) => void,
  addDiagnostic: (code: string, severity: ContentPackDiagnosticSeverity, path: string, message: string, remedy: string, chain?: readonly string[]) => void,
): void {
  const declared = new Map<string, { left: string; right: string; path: string; reason?: string }>();
  for (const node of [...nodes.values()].sort((left, right) => compareText(left.key, right.key))) {
    (node.pack.conflicts ?? []).forEach((conflict, index) => {
      const targets = [...nodes.values()].filter((candidate) => candidate.pack.id === conflict.packageId);
      for (const target of targets) {
        if (target.key === node.key) continue;
        const [left, right] = [node.key, target.key].sort(compareText);
        const pairKey = `${left}\u0000${right}`;
        if (!declared.has(pairKey)) declared.set(pairKey, { left, right, path: `$.resolvedPackages[${node.key}].conflicts[${index}]`, reason: conflict.reason });
      }
    });
  }
  for (const conflict of declared.values()) {
    const leftIdentity = parseIdentity(conflict.left);
    const rightIdentity = parseIdentity(conflict.right);
    markBlocked(conflict.left, 'package.conflict');
    markBlocked(conflict.right, 'package.conflict');
    const reason = conflict.reason ? ` Motivo declarado: ${conflict.reason}` : '';
    addDiagnostic('package.conflict', 'error', conflict.path,
      `${identityLabel(leftIdentity)} e ${identityLabel(rightIdentity)} declaram conflito e não podem coexistir.${reason}`,
      'Remova um dos pacotes ou publique releases compatíveis; não há override automático no schema v1.',
      [identityLabel(leftIdentity), identityLabel(rightIdentity)]);
  }
}

function validateSelectedReferences(
  nodes: Map<string, SelectedNode>,
  legacyIdResolver: LegacyIdAliasResolver | undefined,
  candidateIndex: CandidateIndex,
  markBlocked: (key: string, code: string) => void,
  addDiagnostic: (code: string, severity: ContentPackDiagnosticSeverity, path: string, message: string, remedy: string, chain?: readonly string[], recordId?: string) => void,
): ContentPackResolvedReference[] {
  const output: ContentPackResolvedReference[] = [];
  const nodeByPackageVersion = new Map([...nodes.values()].map((node) => [identityKey(node.pack.id, node.pack.version), node]));
  const nodesByPackageId = new Map<string, SelectedNode[]>();
  for (const node of nodes.values()) {
    const versions = nodesByPackageId.get(node.pack.id) ?? [];
    versions.push(node);
    nodesByPackageId.set(node.pack.id, versions);
  }

  for (const node of [...nodes.values()].sort((left, right) => compareText(left.key, right.key))) {
    const occurrences = collectContentPackReferences(node.pack).sort((left, right) => compareText(left.path, right.path));
    for (const occurrence of occurrences) {
      const reference = occurrence.reference;
      const source = { version: node.pack.version, ...occurrence.source };
      if (reference.packageId === node.pack.id) {
        const target = node.pack.records.find((record) => record.id === reference.recordId);
        if (target && target.category === reference.category && target.revision === reference.revision) {
          output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'resolved', target: addressOf(node.pack.id, target.category, target.id, target.revision) });
        } else {
          output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unresolved' });
        }
        continue;
      }

      if (reference.packageId === SRD_CONTENT_PACKAGE_ID) {
        const alias = legacyIdResolver?.resolve(reference.recordId, { category: reference.category, packageId: SRD_CONTENT_PACKAGE_ID });
        if (alias && (alias.status !== 'resolved' || !sameAddress(reference, alias.target))) {
          output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unresolved' });
          const code = alias.status === 'resolved' ? 'reference.revision-mismatch' : `reference.official-${alias.status}`;
          addDiagnostic(code, 'error', occurrence.path,
            alias.status === 'resolved'
              ? `O endereço oficial esperado é ${alias.target.category}/${alias.target.recordId}@${alias.target.revision}.`
              : `A referência oficial não resolve: ${alias.message}`,
            'Use o alias SRD exato, categoria e revisão do mapa V02-03; não altere o namespace oficial.', [identityLabel(identityOf(node.pack))], occurrence.recordId);
          markBlocked(node.key, code);
          continue;
        }
        const dependency = node.pack.dependencies.find((entry) => entry.packageId === SRD_CONTENT_PACKAGE_ID);
        const dependencyNode = dependency ? nodeByPackageVersion.get(identityKey(dependency.packageId, dependency.version)) : undefined;
        const targetRecord = dependencyNode?.pack.records.find((record) => record.id === reference.recordId
          && record.category === reference.category && record.revision === reference.revision);
        if (targetRecord) {
          const target = addressOf(SRD_CONTENT_PACKAGE_ID, targetRecord.category, targetRecord.id, targetRecord.revision);
          output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'resolved', target });
          continue;
        }
        if (dependencyNode) {
          output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unresolved' });
          addDiagnostic('reference.target-missing', 'error', occurrence.path,
            `A release SRD resolvida não contém ${reference.category}/${reference.recordId}@${reference.revision}.`,
            'Confira o endereço qualificado contra a release nativa fixada e mantenha o valor original até corrigir a referência.',
            [identityLabel(identityOf(node.pack)), identityLabel(identityOf(dependencyNode.pack))], occurrence.recordId);
          markBlocked(node.key, 'reference.target-missing');
          continue;
        }
        output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unverified', ...(alias?.status === 'resolved' ? { target: { ...alias.target } } : {}) });
        addDiagnostic(alias ? 'reference.official-pack-unavailable' : 'reference.official-unverified', 'warning', occurrence.path,
          alias
            ? 'O alias oficial foi conferido, mas a release SRD não está no conjunto resolvido.'
            : `A referência oficial ${reference.category}/${reference.recordId}@${reference.revision} não pôde ser conferida sem o resolver SRD.`,
          'Inclua a dependência SRD nativa na release exata para verificar e resolver esta referência; o endereço original é preservado.', [identityLabel(identityOf(node.pack))], occurrence.recordId);
        continue;
      }

      const dependency = node.pack.dependencies.find((entry) => entry.packageId === reference.packageId);
      const dependencyNode = dependency ? nodeByPackageVersion.get(identityKey(dependency.packageId, dependency.version)) : undefined;
      if (!dependencyNode) {
        const dependencyKey = dependency ? identityKey(dependency.packageId, dependency.version) : '';
        const ambiguous = (nodesByPackageId.get(reference.packageId)?.length ?? 0) > 1
          || (candidateIndex.byIdentity.get(dependencyKey)?.length ?? 0) > 1;
        const code = ambiguous ? 'reference.ambiguous' : 'reference.package-unresolved';
        output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unresolved' });
        addDiagnostic(code, 'error', occurrence.path,
          ambiguous
            ? `Mais de uma release de ${reference.packageId} foi selecionada; a referência não escolhe uma delas.`
            : `O pacote de destino ${reference.packageId} não foi resolvido para esta referência.`,
          'Resolva a dependência em uma única release exata e preserve o endereço qualificado original.', [identityLabel(identityOf(node.pack)), `${reference.packageId}@${dependency?.version ?? '?'}`], occurrence.recordId);
        markBlocked(node.key, code);
        continue;
      }
      const target = dependencyNode.pack.records.find((record) => record.id === reference.recordId);
      if (!target || target.category !== reference.category || target.revision !== reference.revision) {
        const code = !target ? 'reference.record-missing' : target.category !== reference.category ? 'reference.category-mismatch' : 'reference.revision-mismatch';
        output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'unresolved' });
        addDiagnostic(code, 'error', occurrence.path,
          !target
            ? `A release ${identityLabel({ packageId: dependencyNode.pack.id, version: dependencyNode.pack.version })} não contém o registro ${reference.category}/${reference.recordId}@${reference.revision}.`
            : target.category !== reference.category
              ? `O ID ${reference.recordId} pertence a ${target.category}, não a ${reference.category}.`
              : `O registro ${reference.recordId} tem revisão ${target.revision}; a referência exige ${reference.revision}.`,
          'Ajuste categoria, ID e revisão para o destino exato; referências não são remapeadas automaticamente.', [identityLabel(identityOf(node.pack)), identityLabel(identityOf(dependencyNode.pack))], occurrence.recordId);
        markBlocked(node.key, code);
        continue;
      }
      output.push({ source, path: occurrence.path, reference: { ...reference }, status: 'resolved', target: addressOf(dependencyNode.pack.id, target.category, target.id, target.revision) });
    }
  }

  detectRecordIdentityCollisions(nodes, markBlocked, addDiagnostic);
  return output;
}

function detectRecordIdentityCollisions(
  nodes: Map<string, SelectedNode>,
  markBlocked: (key: string, code: string) => void,
  addDiagnostic: (code: string, severity: ContentPackDiagnosticSeverity, path: string, message: string, remedy: string, chain?: readonly string[], recordId?: string) => void,
): void {
  const addresses = new Map<string, { node: SelectedNode; record: ContentPack['records'][number] }[]>();
  for (const node of nodes.values()) {
    for (const record of node.pack.records) {
      const key = `${node.pack.id}\u0000${record.category}\u0000${record.id}\u0000${record.revision}`;
      const matches = addresses.get(key) ?? [];
      matches.push({ node, record });
      addresses.set(key, matches);
    }
  }
  for (const matches of addresses.values()) {
    if (matches.length < 2) continue;
    const ordered = matches.sort((left, right) => compareText(left.node.key, right.node.key));
    const distinctPayloads = new Set(ordered.map(({ record }) => stableJson(record)));
    if (distinctPayloads.size < 2) continue;
    ordered.forEach(({ node }) => markBlocked(node.key, 'record.identity-conflict'));
    const first = ordered[0];
    addDiagnostic('record.identity-conflict', 'error', `$.resolvedPackages[${first.node.key}].records`,
      `O endereço qualificado ${first.node.pack.id}/${first.record.category}/${first.record.id}@${first.record.revision} tem payloads diferentes na mesma revisão.`,
      'Remova a duplicata ou atribua uma identidade/revisão própria sem modificar o registro oficial.',
      ordered.map(({ node }) => identityLabel(identityOf(node.pack))), first.record.id);
  }
}

function validatePersonalAliases(
  aliasSets: readonly PersonalPackageAliasSet[],
  officialResolver: LegacyIdAliasResolver | undefined,
  nodes: Map<string, SelectedNode>,
  markBlocked: (key: string, code: string) => void,
  addDiagnostic: (code: string, severity: ContentPackDiagnosticSeverity, path: string, message: string, remedy: string, chain?: readonly string[]) => void,
): void {
  if (!aliasSets.length) return;
  const selectedPackageIds = new Set([...nodes.values()].map((node) => node.pack.id));
  const activeAliasSets = [...aliasSets].filter((set) => selectedPackageIds.has(set.packageId))
    .map((set) => ({ packageId: set.packageId, aliases: [...set.aliases] }));
  aliasSets.filter((set) => !selectedPackageIds.has(set.packageId) && set.aliases.length > 0).forEach((set) => addDiagnostic('alias.package-unselected', 'warning', '$.personalAliases',
    `Aliases do pacote ${set.packageId} foram ignorados porque essa identidade não está no fecho resolvido.`,
    'Associe aliases somente a uma release selecionada; não há ativação de pacotes nesta etapa.'));
  if (!activeAliasSets.some((set) => set.aliases.length > 0)) return;
  activeAliasSets.forEach((set) => set.aliases.sort((left, right) => compareText(left.category, right.category)
    || compareText(left.legacyId, right.legacyId) || compareText(stableJson(left.target), stableJson(right.target))));
  activeAliasSets.sort((left, right) => compareText(left.packageId, right.packageId)
    || compareText(stableJson(left.aliases), stableJson(right.aliases)));
  const aliasCount = activeAliasSets.reduce((count, set) => count + set.aliases.length, 0);
  if (aliasCount > CONTENT_PACK_RESOLUTION_LIMITS.aliases) {
    addDiagnostic('alias.limit', 'error', '$.personalAliases',
      `A lista de aliases excede o limite de ${CONTENT_PACK_RESOLUTION_LIMITS.aliases}.`,
      'Reduza as definições de compatibilidade a aliases realmente necessários para o fecho atual.');
    activeAliasSets.forEach((set) => [...nodes.values()].filter((node) => node.pack.id === set.packageId)
      .forEach((node) => markBlocked(node.key, 'alias.limit')));
    return;
  }
  if (!officialResolver) {
    addDiagnostic('alias.resolver-required', 'error', '$.personalAliases',
      'Aliases pessoais não podem ser verificados contra o namespace oficial sem o resolver V02-03.',
      'Forneça o resolver oficial; pacotes do schema v1 não podem declarar aliases próprios.');
    return;
  }

  const aliasOwners = new Map<string, { packageId: string; alias: PersonalLegacyAliasDefinition }[]>();
  for (const set of activeAliasSets.sort((left, right) => compareText(left.packageId, right.packageId))) {
    set.aliases.forEach((alias, index) => {
      const key = `${alias.category}\u0000${alias.legacyId}`;
      const owners = aliasOwners.get(key) ?? [];
      owners.push({ packageId: set.packageId, alias });
      aliasOwners.set(key, owners);
      try {
        // The V02-03 resolver is immutable; the returned instance is only a temporary validation view.
        const next = officialResolver.withPersonalPackageAliases(set.packageId, [alias]);
        void next;
      } catch (error) {
        const code = error instanceof LegacyAliasRegistrationError ? error.code : 'alias.invalid';
        addDiagnostic(code.startsWith('alias.') ? code : 'alias.invalid', 'error', `$.personalAliases.${set.packageId}[${index}]`,
          error instanceof Error ? error.message : 'A definição de alias é inválida.',
          'Use um alias pessoal único e fora do mapa reservado SRD V02-03.');
        [...nodes.values()].filter((node) => node.pack.id === set.packageId).forEach((node) => markBlocked(node.key, code));
      }
    });
  }

  const combinedOwners = new Map<string, string[]>();
  for (const [key, owners] of aliasOwners) {
    const distinctPackages = [...new Set(owners.map((owner) => owner.packageId))].sort(compareText);
    if (owners.length > 1 || distinctPackages.length > 1) {
      const [category, legacyId] = key.split('\u0000');
      const code = distinctPackages.length > 1 ? 'alias.ambiguous' : 'alias.duplicate';
      addDiagnostic(code, 'error', '$.personalAliases',
        `O alias ${legacyId} na categoria ${category} é declarado mais de uma vez${distinctPackages.length > 1 ? ` pelos pacotes ${distinctPackages.join(', ')}` : ` pelo pacote ${distinctPackages[0]}`}.`,
        'Mantenha um único destino para cada par categoria/alias; nomes de exibição não devem ser aliases permanentes.', distinctPackages);
      distinctPackages.forEach((packageId) => [...nodes.values()].filter((node) => node.pack.id === packageId)
        .forEach((node) => markBlocked(node.key, code)));
      combinedOwners.set(key, distinctPackages);
    }
  }

  let combined = officialResolver;
  for (const set of [...activeAliasSets].sort((left, right) => compareText(left.packageId, right.packageId))) {
    try {
      combined = combined.withPersonalPackageAliases(set.packageId, set.aliases);
    } catch {
      // A specific actionable registration diagnostic was already emitted above.
    }
  }
  for (const set of activeAliasSets) {
    for (const alias of set.aliases) {
      const key = `${alias.category}\u0000${alias.legacyId}`;
      if (combinedOwners.has(key)) continue;
      const targetPackageId = alias.target.kind === 'record' ? alias.target.address.packageId : undefined;
      const resolution = combined.resolve(alias.legacyId, { category: alias.category, ...(targetPackageId ? { packageId: targetPackageId } : {}) });
      if (resolution.status !== 'resolved') {
        const code = resolution.status === 'cycle' ? 'alias.cycle' : resolution.status === 'ambiguous' ? 'alias.ambiguous' : `alias.${resolution.status}`;
        addDiagnostic(code, 'error', '$.personalAliases',
          `O alias ${alias.legacyId} não resolve de forma determinística: ${resolution.message}`,
          'Corrija o destino ou a cadeia de aliases; ciclos e destinos ambíguos bloqueiam o conjunto.', resolution.chain);
        [...nodes.values()].filter((node) => node.pack.id === set.packageId).forEach((node) => markBlocked(node.key, code));
        continue;
      }
      const targetNodes = [...nodes.values()].filter((node) => node.pack.id === resolution.target.packageId).sort((left, right) => compareText(left.key, right.key));
      const targetNode = targetNodes.length === 1 ? targetNodes[0] : undefined;
      const targetRecord = targetNode?.pack.records.find((record) => record.id === resolution.target.recordId);
      if (targetNodes.length > 1) {
        addDiagnostic('alias.target-ambiguous', 'error', '$.personalAliases',
          `O pacote de destino ${resolution.target.packageId} aparece em mais de uma release selecionada e o alias não fixa uma versão.`,
          'Resolva uma única release por packageId antes de registrar o alias.', targetNodes.map((node) => identityLabel(identityOf(node.pack))));
        [...nodes.values()].filter((node) => node.pack.id === set.packageId).forEach((node) => markBlocked(node.key, 'alias.target-ambiguous'));
      } else if (!targetNode || !targetRecord || targetRecord.category !== resolution.target.category || targetRecord.revision !== resolution.target.revision) {
        const sourceNode = [...nodes.values()].filter((node) => node.pack.id === set.packageId).sort((left, right) => compareText(left.key, right.key))[0];
        addDiagnostic('alias.target-unresolved', 'error', '$.personalAliases',
          `O alias ${alias.legacyId} aponta para ${resolution.target.packageId}/${resolution.target.category}/${resolution.target.recordId}@${resolution.target.revision}, que não está no conjunto.`,
          'Aponte o alias para um registro e revisão presentes numa dependência resolvida.', sourceNode ? [identityLabel(identityOf(sourceNode.pack))] : [set.packageId]);
        [...nodes.values()].filter((node) => node.pack.id === set.packageId).forEach((node) => markBlocked(node.key, 'alias.target-unresolved'));
      }
    }
  }
}

function propagateBlockedDependencies(nodes: Map<string, SelectedNode>, blockedReasons: Map<string, Set<string>>): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes.values()) {
      if (blockedReasons.has(node.key)) continue;
      const blockedDependency = [...node.dependencies].find((dependency) => blockedReasons.has(dependency));
      if (blockedDependency) {
        blockedReasons.set(node.key, new Set(['dependency.blocked']));
        changed = true;
      }
    }
  }
}

function topologicalLoadOrder(nodes: Map<string, SelectedNode>): ContentPackIdentity[] {
  const incoming = new Map<string, number>();
  const dependents = new Map<string, Set<string>>();
  for (const node of nodes.values()) {
    incoming.set(node.key, node.dependencies.size);
    for (const dependency of node.dependencies) {
      const values = dependents.get(dependency) ?? new Set<string>();
      values.add(node.key);
      dependents.set(dependency, values);
    }
  }
  const ready = [...nodes.keys()].filter((key) => incoming.get(key) === 0).sort(compareText);
  const result: ContentPackIdentity[] = [];
  while (ready.length) {
    const key = ready.shift() as string;
    result.push(parseIdentity(key));
    for (const dependent of [...(dependents.get(key) ?? [])].sort(compareText)) {
      const next = (incoming.get(dependent) ?? 0) - 1;
      incoming.set(dependent, next);
      if (next === 0) {
        ready.push(dependent);
        ready.sort(compareText);
      }
    }
  }
  return result;
}

function finalizePlan(
  requestedPackages: readonly ContentPackResolutionRequest[],
  nodes: Map<string, SelectedNode>,
  selectedVersionsById: Map<string, Set<string>>,
  blockedReasons: Map<string, Set<string>>,
  blockedRequested: Map<string, Set<string>>,
  referencedRecords: readonly ContentPackResolvedReference[],
  diagnostics: readonly ContentPackDiagnostic[],
): ContentPackResolutionPlan {
  const sortedDiagnostics = sortDiagnostics(diagnostics);
  const ready = !sortedDiagnostics.some((item) => item.severity === 'error');
  const sortedNodes = [...nodes.values()].sort((left, right) => compareText(left.key, right.key));
  const resolvedPackages = sortedNodes.map((node): ContentPackResolvedEntry => ({
    packageId: node.pack.id,
    version: node.pack.version,
    name: node.pack.name,
    kind: node.pack.kind,
    namespace: classifyContentNamespace(node.pack.id),
    requested: node.requested,
    blocked: blockedReasons.has(node.key),
    requiredBy: [...node.requiredBy].map(parseIdentity).sort(compareIdentity),
  }));
  const selectedVersions: ContentPackIdentity[] = [];
  for (const [packageId, versions] of [...selectedVersionsById].sort(([left], [right]) => compareText(left, right))) {
    if (versions.size === 1) selectedVersions.push({ packageId, version: [...versions][0] });
  }
  const deterministicOrder = topologicalLoadOrder(nodes);
  const orderedKeys = new Set(deterministicOrder.map((identity) => identityKey(identity.packageId, identity.version)));
  const transitiveOrder = [
    ...deterministicOrder,
    ...sortedNodes.filter((node) => !orderedKeys.has(node.key)).map((node) => identityOf(node.pack)),
  ];
  const transitiveDependencies = transitiveOrder
    .filter((identity) => !nodes.get(identityKey(identity.packageId, identity.version))?.requested)
    .map((identity) => ({ ...identity }));
  const blockedPackages: ContentPackBlockedEntry[] = [];
  for (const node of sortedNodes) {
    const reasons = blockedReasons.get(node.key);
    if (reasons?.size) blockedPackages.push({ packageId: node.pack.id, version: node.pack.version, reasonCodes: [...reasons].sort(compareText) });
  }
  const unresolvedBlocked = new Map<string, Set<string>>();
  for (const [key, reasons] of blockedReasons) {
    if (nodes.has(key)) continue;
    unresolvedBlocked.set(key, new Set(reasons));
  }
  for (const [key, reasons] of blockedRequested) {
    if (nodes.has(key)) continue;
    const combined = unresolvedBlocked.get(key) ?? new Set<string>();
    reasons.forEach((reason) => combined.add(reason));
    unresolvedBlocked.set(key, combined);
  }
  for (const [key, reasons] of unresolvedBlocked) {
    blockedPackages.push({ ...parseIdentity(key), reasonCodes: [...reasons].sort(compareText) });
  }
  blockedPackages.sort(compareIdentity);
  const conflicts = sortedDiagnostics.filter((item) => item.code.startsWith('package.conflict')
    || item.code.startsWith('package.version-conflict') || item.code.startsWith('record.identity-conflict')
    || item.code === 'package.identity-duplicate' || item.code === 'package.builtin-unavailable'
    || item.code === 'package.builtin-collision' || item.code === 'package.builtin-duplicate'
    || item.code.startsWith('alias.') || item.code === 'reference.ambiguous');
  const loadOrder = ready && deterministicOrder.length === nodes.size ? deterministicOrder : [];
  const dedupedReferences = [...referencedRecords].sort((left, right) => compareText(left.source.packageId, right.source.packageId)
    || compareText(left.source.version, right.source.version) || compareText(left.path, right.path));
  return deepFreeze({
    status: ready ? 'resolved' : 'blocked', ready, mechanicallyExecutable: false,
    requestedPackages: [...requestedPackages].sort(compareIdentity),
    resolvedPackages,
    selectedVersions,
    loadOrder,
    transitiveDependencies,
    referencedRecords: dedupedReferences,
    conflicts,
    blockedPackages,
    diagnostics: sortedDiagnostics,
  });
}

function sortDiagnostics(diagnostics: readonly ContentPackDiagnostic[]): ContentPackDiagnostic[] {
  const unique = new Map<string, ContentPackDiagnostic>();
  for (const diagnostic of diagnostics) {
    const key = `${diagnostic.code}\u0000${diagnostic.path}\u0000${diagnostic.message}`;
    if (!unique.has(key)) unique.set(key, diagnostic);
  }
  return [...unique.values()].sort((left, right) => compareText(left.path, right.path)
    || compareText(left.code, right.code) || compareText(left.message, right.message));
}

function canonicalCycle(cycle: readonly string[]): string[] {
  const values = cycle.slice(0, -1);
  if (!values.length) return [];
  const start = values.reduce((min, value, index) => compareText(value, values[min]) < 0 ? index : min, 0);
  return [...values.slice(start), ...values.slice(0, start)];
}

function parseIdentity(key: string): ContentPackIdentity {
  const separator = key.indexOf('\u0000');
  return { packageId: key.slice(0, separator), version: key.slice(separator + 1) };
}

function compareIdentity(left: ContentPackIdentity, right: ContentPackIdentity): number {
  return compareText(left.packageId, right.packageId) || compareText(left.version, right.version);
}

function identityOf(pack: ContentPack): ContentPackIdentity {
  return { packageId: pack.id, version: pack.version };
}

function isLookupFailure(value: ContentPack | PackageLookupFailure): value is PackageLookupFailure {
  return 'code' in value;
}

function addressOf(packageId: string, category: ContentPackAddress['category'], recordId: string, revision: number): ContentPackAddress {
  return { packageId, category, recordId, revision };
}

function sameAddress(left: ContentPackAddress, right: ContentPackAddress): boolean {
  return left.packageId === right.packageId && left.category === right.category
    && left.recordId === right.recordId && left.revision === right.revision;
}

function readOwnString(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && 'value' in descriptor && typeof descriptor.value === 'string' ? descriptor.value : undefined;
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const entries = Object.entries(value).sort(([left], [right]) => compareText(left, right));
  return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(',')}}`;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => deepFreeze(child));
  }
  return value;
}
