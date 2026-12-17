import {
  CONTENT_PACK_CATEGORIES, ContentPackAddress, ContentPackCategory, isContentPackId,
  isContentPackLocalId, isContentPackSemVer,
} from './content-pack-schema';
import { ContentPackIdentity } from './content-pack-resolver';

export const CONTENT_USAGE_BINDING_FORMAT = 'amandoka-magicka.content-usage-binding' as const;
export const CONTENT_USAGE_BINDING_STORE_FORMAT = 'amandoka-magicka.content-usage-binding-store' as const;
export const CONTENT_USAGE_BINDING_EXPORT_FORMAT = 'amandoka-magicka.content-usage-binding-export' as const;
export const CONTENT_USAGE_BINDING_SCHEMA_VERSION = 1 as const;

export const CONTENT_USAGE_BINDING_LIMITS = Object.freeze({
  bindingsPerAccount: 2_000,
  packagesPerBinding: 256,
  recordsPerBinding: 5_000,
  legacyReferencesPerBinding: 5_000,
  ownerIdLength: 160,
  rulesVersionLength: 64,
  legacyIdLength: 128,
  referencePathLength: 256,
  serializedBytes: 1_048_576,
} as const);

export type ContentUsageOwnerKind = 'character' | 'campaign';
export type ContentUsagePinRole = 'direct' | 'dependency';

export interface ContentUsageOwner {
  kind: ContentUsageOwnerKind;
  id: string;
}

/** The complete exact-version dependency closure captured from V02-05. */
export interface ContentUsagePackagePin extends ContentPackIdentity {
  role: ContentUsagePinRole;
  requiredBy: readonly ContentPackIdentity[];
}

/** Original v1 catalog identifiers are kept only as compatibility evidence. */
export interface ContentUsageLegacyReference {
  id: string;
  category: ContentPackCategory;
  path?: string;
}

/** Resolution is deliberately not persisted: availability changes and must be recalculated. */
export interface ContentUsageBindingV1 {
  format: typeof CONTENT_USAGE_BINDING_FORMAT;
  schemaVersion: typeof CONTENT_USAGE_BINDING_SCHEMA_VERSION;
  owner: ContentUsageOwner;
  rulesCompatibility: { systemId: string; rulesVersion: string };
  packages: readonly ContentUsagePackagePin[];
  records: readonly ContentPackAddress[];
  legacyReferences: readonly ContentUsageLegacyReference[];
}

export interface ContentUsageBindingStoreV1 {
  format: typeof CONTENT_USAGE_BINDING_STORE_FORMAT;
  schemaVersion: typeof CONTENT_USAGE_BINDING_SCHEMA_VERSION;
  bindings: readonly ContentUsageBindingV1[];
}

export interface ContentUsageBindingExportV1 {
  format: typeof CONTENT_USAGE_BINDING_EXPORT_FORMAT;
  schemaVersion: typeof CONTENT_USAGE_BINDING_SCHEMA_VERSION;
  binding: ContentUsageBindingV1;
}

export interface ContentUsageBindingIssue {
  code: string;
  path: string;
  message: string;
  remedy: string;
}

export class ContentUsageBindingValidationError extends Error {
  constructor(readonly issues: readonly ContentUsageBindingIssue[]) {
    super(issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
    this.name = 'ContentUsageBindingValidationError';
  }
}

const categories = new Set<string>(CONTENT_PACK_CATEGORIES);
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;
const identityKey = (value: ContentPackIdentity): string => `${value.packageId}\u0000${value.version}`;
const addressKey = (value: ContentPackAddress): string => `${value.packageId}\u0000${value.category}\u0000${value.recordId}\u0000${value.revision}`;
const ownerKey = (value: ContentUsageOwner): string => `${value.kind}\u0000${value.id}`;

export function createContentUsageBinding(value: unknown): ContentUsageBindingV1 {
  const issues = inspectContentUsageBinding(value);
  if (issues.length) throw new ContentUsageBindingValidationError(issues);
  const source = value as Record<string, unknown>;
  const owner = source['owner'] as Record<string, unknown>;
  const rules = source['rulesCompatibility'] as Record<string, unknown>;
  const binding: ContentUsageBindingV1 = {
    format: CONTENT_USAGE_BINDING_FORMAT,
    schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
    owner: { kind: owner['kind'] as ContentUsageOwnerKind, id: owner['id'] as string },
    rulesCompatibility: { systemId: rules['systemId'] as string, rulesVersion: rules['rulesVersion'] as string },
    packages: (source['packages'] as unknown[]).map((raw) => {
      const pin = raw as Record<string, unknown>;
      return {
        packageId: pin['packageId'] as string,
        version: pin['version'] as string,
        role: pin['role'] as ContentUsagePinRole,
        requiredBy: (pin['requiredBy'] as unknown[]).map((rawParent) => ({ ...(rawParent as ContentPackIdentity) }))
          .sort(compareIdentity),
      };
    }).sort(comparePins),
    records: (source['records'] as unknown[]).map((raw) => ({ ...(raw as ContentPackAddress) })).sort(compareAddress),
    legacyReferences: (source['legacyReferences'] as unknown[]).map((raw) => ({ ...(raw as ContentUsageLegacyReference) }))
      .sort((left, right) => compareText(left.category, right.category) || compareText(left.id, right.id)
        || compareText(left.path ?? '', right.path ?? '')),
  };
  return freezeDeep(binding);
}

export function inspectContentUsageBinding(value: unknown): ContentUsageBindingIssue[] {
  const issues: ContentUsageBindingIssue[] = [];
  if (!isRecord(value) || !hasExactKeys(value, ['format', 'schemaVersion', 'owner', 'rulesCompatibility', 'packages', 'records', 'legacyReferences'])
    || value['format'] !== CONTENT_USAGE_BINDING_FORMAT || value['schemaVersion'] !== CONTENT_USAGE_BINDING_SCHEMA_VERSION) {
    return [issue('binding.format-invalid', '$', 'A vinculação não segue o contrato versionado esperado.',
      'Exporte novamente a vinculação na versão suportada; o payload original será preservado.')];
  }

  const owner = value['owner'];
  if (!isRecord(owner) || !hasExactKeys(owner, ['kind', 'id']) || !['character', 'campaign'].includes(String(owner['kind']))
    || typeof owner['id'] !== 'string' || !owner['id'].trim() || owner['id'].length > CONTENT_USAGE_BINDING_LIMITS.ownerIdLength
    || /[\u0000-\u001f]/.test(String(owner['id']))) {
    issues.push(issue('binding.owner-invalid', '$.owner', 'O tipo ou ID do personagem/campanha é inválido.',
      'Use o ID estável do registro existente, sem derivá-lo do nome de exibição.'));
  }

  const rules = value['rulesCompatibility'];
  if (!isRecord(rules) || !hasExactKeys(rules, ['systemId', 'rulesVersion'])
    || typeof rules['systemId'] !== 'string' || !/^[a-z][a-z0-9-]{1,62}$/.test(rules['systemId'])
    || typeof rules['rulesVersion'] !== 'string' || !rules['rulesVersion'].trim()
    || rules['rulesVersion'].length > CONTENT_USAGE_BINDING_LIMITS.rulesVersionLength) {
    issues.push(issue('binding.rules-invalid', '$.rulesCompatibility', 'Sistema ou versão exata das regras estão inválidos.',
      'Informe o systemId e a rulesVersion usados ao criar o conteúdo.'));
  }

  const pins = value['packages'];
  const pinKeys = new Set<string>();
  const pinIdentities = new Set<string>();
  const pinParents = new Map<string, string[]>();
  if (!Array.isArray(pins) || pins.length < 1 || pins.length > CONTENT_USAGE_BINDING_LIMITS.packagesPerBinding) {
    issues.push(issue('binding.packages-invalid', '$.packages', `A vinculação precisa ter de 1 a ${CONTENT_USAGE_BINDING_LIMITS.packagesPerBinding} pins.`,
      'Preserve os pins exatos do conjunto que originou o personagem ou campanha.'));
  } else pins.forEach((raw, index) => {
    const path = `$.packages[${index}]`;
    if (!isRecord(raw) || !hasExactKeys(raw, ['packageId', 'version', 'role', 'requiredBy'])
      || !isContentPackId(raw['packageId']) || !isContentPackSemVer(raw['version'])
      || !['direct', 'dependency'].includes(String(raw['role'])) || !Array.isArray(raw['requiredBy']) || raw['requiredBy'].length > 256) {
      issues.push(issue('binding.package-pin-invalid', path, 'O pin exige packageId, versão SemVer exata, papel e pais válidos.',
        'Use a identidade qualificada e a versão exata; não selecione outra release automaticamente.'));
      return;
    }
    const identity = { packageId: raw['packageId'], version: raw['version'] } as ContentPackIdentity;
    const key = identityKey(identity);
    if (pinKeys.has(key)) issues.push(issue('binding.package-duplicate', path, `O pin ${identity.packageId}@${identity.version} aparece mais de uma vez.`,
      'Mantenha uma entrada por identidade e release.'));
    pinKeys.add(key);
    pinIdentities.add(identity.packageId);
    const parents = new Set<string>();
    const parentKeys: string[] = [];
    raw['requiredBy'].forEach((parent, parentIndex) => {
      if (!isIdentity(parent)) {
        issues.push(issue('binding.dependency-invalid', `${path}.requiredBy[${parentIndex}]`, 'A dependência exige uma identidade e versão exatas.',
          'Copie o packageId e a versão SemVer declarados pela release dependente.'));
        return;
      }
      const parentKey = identityKey(parent);
      if (parentKey === key || parents.has(parentKey)) issues.push(issue('binding.dependency-duplicate', `${path}.requiredBy[${parentIndex}]`,
        'A dependência repete a própria release ou um pai já declarado.', 'Remova a aresta duplicada ou o ciclo antes de confirmar a vinculação.'));
      parents.add(parentKey);
      parentKeys.push(parentKey);
    });
    pinParents.set(key, parentKeys);
    if (raw['role'] === 'dependency' && parentKeys.length === 0) issues.push(issue('binding.dependency-orphan', path,
      'Um pin de dependência precisa apontar para ao menos um pacote que o exige.',
      'Declare a aresta `requiredBy` ou marque a release como pacote direto.'));
  });
  if (Array.isArray(pins)) {
    if (!pins.some((item) => isRecord(item) && item['role'] === 'direct')) issues.push(issue('binding.direct-package-required', '$.packages',
      'Ao menos um pacote raiz direto é necessário para reproduzir a vinculação.', 'Marque como direto o pacote selecionado na criação.'));
    pins.forEach((raw, index) => {
      if (!isRecord(raw) || !Array.isArray(raw['requiredBy'])) return;
      raw['requiredBy'].forEach((parent, parentIndex) => {
        if (isIdentity(parent) && !pinKeys.has(identityKey(parent))) issues.push(issue('binding.dependency-missing',
          `$.packages[${index}].requiredBy[${parentIndex}]`, `A release dependente ${parent.packageId}@${parent.version} não está pinada.`,
          'Inclua a release que declara essa dependência para manter o grafo verificável.'));
      });
    });
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visitPin = (key: string, chain: readonly string[]): void => {
      if (visiting.has(key)) {
        issues.push(issue('binding.dependency-cycle', '$.packages',
          `O grafo dos pins contém um ciclo: ${[...chain, key].join(' → ')}.`,
          'Corrija as dependências circulares no conjunto de pacotes antes de salvar o vínculo.'));
        return;
      }
      if (visited.has(key)) return;
      visiting.add(key);
      for (const parent of pinParents.get(key) ?? []) if (pinKeys.has(parent)) visitPin(parent, [...chain, key]);
      visiting.delete(key);
      visited.add(key);
    };
    for (const key of [...pinParents.keys()].sort(compareText)) visitPin(key, []);
  }

  const records = value['records'];
  const recordKeys = new Set<string>();
  if (!Array.isArray(records) || records.length > CONTENT_USAGE_BINDING_LIMITS.recordsPerBinding) {
    issues.push(issue('binding.records-invalid', '$.records', `O limite é ${CONTENT_USAGE_BINDING_LIMITS.recordsPerBinding} referências qualificadas.`,
      'Reduza duplicatas sem descartar referências ainda usadas.'));
  } else records.forEach((raw, index) => {
    const path = `$.records[${index}]`;
    if (!isRecord(raw) || !hasExactKeys(raw, ['packageId', 'category', 'recordId', 'revision'])
      || !isContentPackId(raw['packageId']) || typeof raw['category'] !== 'string' || !categories.has(raw['category'])
      || !isContentPackLocalId(raw['recordId']) || !Number.isInteger(raw['revision']) || Number(raw['revision']) < 1 || Number(raw['revision']) > 1_000_000) {
      issues.push(issue('binding.record-reference-invalid', path, 'A referência precisa de packageId, categoria, recordId local e revisão.',
        'Use o endereço qualificado exato definido pelo schema de pacotes.'));
      return;
    }
    const reference = raw as unknown as ContentPackAddress;
    const key = addressKey(reference);
    if (recordKeys.has(key)) issues.push(issue('binding.record-reference-duplicate', path, 'A referência qualificada já está presente.',
      'Mantenha uma entrada por pacote, categoria, recordId e revisão.'));
    recordKeys.add(key);
    // The exact package version is checked by resolution because ContentPackAddress has no package version.
    if (!pinIdentities.has(reference.packageId)) issues.push(issue('binding.record-package-unpinned', path,
      `O pacote ${reference.packageId} da referência não aparece nos pins.`, 'Inclua o pacote exato usado por esse registro.'));
  });

  const legacy = value['legacyReferences'];
  const legacyKeys = new Set<string>();
  if (!Array.isArray(legacy) || legacy.length > CONTENT_USAGE_BINDING_LIMITS.legacyReferencesPerBinding) {
    issues.push(issue('binding.legacy-references-invalid', '$.legacyReferences',
      `O limite é ${CONTENT_USAGE_BINDING_LIMITS.legacyReferencesPerBinding} referências legadas.`, 'Preserve os IDs originais do personagem sem converter nomes.'));
  } else legacy.forEach((raw, index) => {
    const path = `$.legacyReferences[${index}]`;
    if (!isRecord(raw) || !hasExactKeys(raw, raw['path'] === undefined ? ['id', 'category'] : ['id', 'category', 'path'])
      || typeof raw['id'] !== 'string' || !raw['id'].trim() || raw['id'].length > CONTENT_USAGE_BINDING_LIMITS.legacyIdLength
      || typeof raw['category'] !== 'string' || !categories.has(raw['category'])
      || raw['path'] !== undefined && (typeof raw['path'] !== 'string' || raw['path'].length > CONTENT_USAGE_BINDING_LIMITS.referencePathLength)) {
      issues.push(issue('binding.legacy-reference-invalid', path, 'A referência legada não tem ID/categoria válidos.',
        'Mantenha o ID e a categoria originais para diagnóstico e exportação.'));
      return;
    }
    const key = `${raw['category']}\u0000${raw['id']}\u0000${raw['path'] ?? ''}`;
    if (legacyKeys.has(key)) issues.push(issue('binding.legacy-reference-duplicate', path, 'A referência legada foi repetida.',
      'Remova apenas a duplicata; preserve qualquer ID cuja resolução não seja conhecida.'));
    legacyKeys.add(key);
  });

  try {
    const serialized = JSON.stringify(value);
    if (!serialized || new TextEncoder().encode(serialized).byteLength > CONTENT_USAGE_BINDING_LIMITS.serializedBytes) {
      issues.push(issue('binding.too-large', '$', 'A vinculação excede 1 MiB.', 'Reduza referências redundantes sem remover pins ou conteúdo ainda referenciado.'));
    }
  } catch {
    issues.push(issue('binding.not-json', '$', 'A vinculação precisa ser composta somente de dados JSON.', 'Remova valores não serializáveis antes de persistir.'));
  }
  return issues;
}

export function createContentUsageBindingStore(value: unknown): ContentUsageBindingStoreV1 {
  if (!isRecord(value) || !hasExactKeys(value, ['format', 'schemaVersion', 'bindings'])
    || value['format'] !== CONTENT_USAGE_BINDING_STORE_FORMAT || value['schemaVersion'] !== CONTENT_USAGE_BINDING_SCHEMA_VERSION
    || !Array.isArray(value['bindings']) || value['bindings'].length > CONTENT_USAGE_BINDING_LIMITS.bindingsPerAccount) {
    throw new ContentUsageBindingValidationError([issue('binding-store.invalid', '$', 'O índice de vinculações está inválido ou incompatível.',
      'Preserve o armazenamento atual e importe uma cópia exportada válida para recuperação.')]);
  }
  const bindings = value['bindings'].map((binding) => createContentUsageBinding(binding));
  const owners = new Set<string>();
  bindings.forEach((binding, index) => {
    const key = ownerKey(binding.owner);
    if (owners.has(key)) throw new ContentUsageBindingValidationError([issue('binding.owner-duplicate', `$.bindings[${index}].owner`,
      `Já existe uma vinculação para ${binding.owner.kind} ${binding.owner.id}.`, 'Atualize a vinculação existente em uma única operação.')]);
    owners.add(key);
  });
  return freezeDeep({
    format: CONTENT_USAGE_BINDING_STORE_FORMAT,
    schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
    bindings: bindings.sort((left, right) => compareText(ownerKey(left.owner), ownerKey(right.owner))),
  });
}

export function createContentUsageBindingExport(binding: ContentUsageBindingV1): ContentUsageBindingExportV1 {
  const normalized = createContentUsageBinding(binding);
  return freezeDeep({ format: CONTENT_USAGE_BINDING_EXPORT_FORMAT, schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION, binding: normalized });
}

export function readContentUsageBindingExport(value: unknown): ContentUsageBindingExportV1 {
  if (!isRecord(value) || !hasExactKeys(value, ['format', 'schemaVersion', 'binding'])
    || value['format'] !== CONTENT_USAGE_BINDING_EXPORT_FORMAT || value['schemaVersion'] !== CONTENT_USAGE_BINDING_SCHEMA_VERSION) {
    throw new ContentUsageBindingValidationError([issue('binding-export.invalid', '$', 'O arquivo de vinculação não usa o formato compatível.',
      'Use a exportação versionada de pins, sem alterar o arquivo de personagem/save v1.')]);
  }
  return createContentUsageBindingExport(createContentUsageBinding(value['binding']));
}

export function contentUsageOwnerKey(owner: ContentUsageOwner): string { return ownerKey(owner); }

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
function isIdentity(value: unknown): value is ContentPackIdentity {
  return isRecord(value) && isContentPackId(value['packageId']) && isContentPackSemVer(value['version'])
    && hasExactKeys(value, ['packageId', 'version']);
}
function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort(compareText);
  const expected = [...keys].sort(compareText);
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function issue(code: string, path: string, message: string, remedy: string): ContentUsageBindingIssue {
  return { code, path, message, remedy };
}
function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => freezeDeep(child));
  }
  return value;
}
