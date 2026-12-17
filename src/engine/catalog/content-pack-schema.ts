import { CATALOG_CATEGORIES } from './catalog-types';
import { ABILITY_NAMES } from '../rules/abilities';
import { CONDITION_IDS } from '../rules/conditions';
import { DAMAGE_TYPES } from '../rules/hit-points-armor';

/**
 * V02-02 package contract. This small schema DSL is the single source used to
 * infer the TypeScript API, produce the published JSON Schema, and validate
 * imported values. Keep the DSL subset serializable as JSON Schema 2020-12.
 */
type StringSpec = { readonly type: 'string'; readonly minLength?: number; readonly maxLength?: number; readonly pattern?: string; readonly enum?: readonly string[]; readonly const?: string };
type NumberSpec = { readonly type: 'number' | 'integer'; readonly minimum?: number; readonly maximum?: number; readonly exclusiveMinimum?: number; readonly exclusiveMaximum?: number; readonly enum?: readonly number[]; readonly const?: number };
type BooleanSpec = { readonly type: 'boolean'; readonly const?: boolean };
type ArraySpec<S = any> = { readonly type: 'array'; readonly items: S; readonly minItems?: number; readonly maxItems?: number; readonly uniqueItems?: boolean };
type ObjectSpec<P = any, R extends readonly string[] = readonly string[]> = {
  readonly type: 'object'; readonly properties: P; readonly required: R; readonly additionalProperties: false;
};
type JsonObjectSpec = { readonly type: 'json-object'; readonly maxProperties: number };
type DiscriminatedSpec<D extends string, M extends Record<string, ObjectSpec<any, any>>> = { readonly type: 'discriminated-union'; readonly discriminator: D; readonly variants: M };
type SchemaSpec = StringSpec | NumberSpec | BooleanSpec | ArraySpec<any> | ObjectSpec<any, any> | JsonObjectSpec | DiscriminatedSpec<string, Record<string, ObjectSpec<any, any>>>;

type JsonPrimitive = string | number | boolean | null;
export type SafeJsonValue = JsonPrimitive | SafeJsonValue[] | { [key: string]: SafeJsonValue };
export type SafeJsonObject = { [key: string]: SafeJsonValue };

type InferSpec<S> = S extends StringSpec ? (S extends { readonly enum: readonly (infer E extends string)[] } ? E : S extends { readonly const: infer C extends string } ? C : string)
  : S extends NumberSpec ? (S extends { readonly enum: readonly (infer E extends number)[] } ? E : S extends { readonly const: infer C extends number } ? C : number)
  : S extends BooleanSpec ? (S extends { readonly const: infer C extends boolean } ? C : boolean)
  : S extends ArraySpec<infer I> ? InferSpec<I>[]
  : S extends JsonObjectSpec ? SafeJsonObject
  : S extends ObjectSpec<infer P, infer R> ? ({ [K in keyof P as K extends R[number] ? K : never]: InferSpec<P[K]> } & { [K in keyof P as K extends R[number] ? never : K]?: InferSpec<P[K]> })
  : S extends DiscriminatedSpec<string, infer M> ? InferSpec<M[keyof M]>
  : never;

const str = <const O extends Omit<StringSpec, 'type'>>(options: O = {} as O) => ({ type: 'string', ...options } as const);
const enumStr = <const V extends readonly string[]>(values: V) => ({ type: 'string', enum: values } as const);
const constStr = <const V extends string>(value: V) => ({ type: 'string', const: value } as const);
const int = <const O extends Omit<NumberSpec, 'type'>>(options: O = {} as O) => ({ type: 'integer', ...options } as const);
const enumNum = <const V extends readonly number[]>(values: V) => ({ type: 'integer', enum: values } as const);
const bool = () => ({ type: 'boolean' } as const);
const arr = <const S extends SchemaSpec, const O extends { minItems?: number; maxItems?: number; uniqueItems?: boolean }>(items: S, options: O = {} as O) => ({ type: 'array', items, ...options } as const);
const obj = <const P extends Record<string, SchemaSpec>, const R extends readonly (keyof P & string)[]>(properties: P, required: R) => ({ type: 'object', properties, required, additionalProperties: false } as const);
const jsonObject = (maxProperties = 128) => ({ type: 'json-object', maxProperties } as const);
const discriminated = <const D extends string, const M extends Record<string, ObjectSpec<any, any>>>(discriminator: D, variants: M) => ({ type: 'discriminated-union', discriminator, variants } as const);

const PACKAGE_ID_PATTERN = '^urn:amandoka:content-pack:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
const LOCAL_ID_PATTERN = '^[a-z0-9][a-z0-9._-]{0,63}$';
const SEMVER_PATTERN = '^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-(?:(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)(?:\\.(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$';
const SEMVER_EXACT_REGEX = new RegExp(`^(?:${SEMVER_PATTERN})$`);
const ABILITIES = ABILITY_NAMES;
const CONDITIONS = CONDITION_IDS;
export const CONTENT_PACK_CATEGORIES = [...CATALOG_CATEGORIES, 'npcs', 'conditions'] as const;
export type ContentPackCategory = typeof CONTENT_PACK_CATEGORIES[number];
const CATEGORIES: readonly ContentPackCategory[] = CONTENT_PACK_CATEGORIES;
const DIE_FACES = [4, 6, 8, 10, 12, 20] as const;

const addressProperties = {
  packageId: str({ minLength: 1, maxLength: 128 }),
  category: enumStr(CATEGORIES),
  recordId: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }),
  revision: int({ minimum: 1, maximum: 1_000_000 }),
} as const;
const referenceSpec = obj({
  ...addressProperties,
  relation: enumStr(['requires', 'grants', 'related'] as const),
}, ['packageId', 'category', 'recordId', 'revision', 'relation'] as const);
const skillReferenceSpec = obj({
  packageId: str({ pattern: PACKAGE_ID_PATTERN, maxLength: 128 }), category: constStr('skills'),
  recordId: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }), revision: int({ minimum: 1, maximum: 1_000_000 }),
  relation: enumStr(['requires', 'grants', 'related'] as const),
}, ['packageId', 'category', 'recordId', 'revision', 'relation'] as const);

const dieSpec = obj({ count: int({ minimum: 1, maximum: 20 }), faces: enumNum(DIE_FACES), bonus: int({ minimum: -30, maximum: 30 }) }, ['count', 'faces', 'bonus'] as const);
const targetSpec = enumStr(['self', 'chosen-creature', 'attacked-creature'] as const);
const effectSpecs = {
  modifier: obj({ op: constStr('modifier'), target: enumStr(['ability-score', 'armor-class', 'hit-points-maximum', 'speed', 'test-roll'] as const), amount: int({ minimum: -30, maximum: 30 }), ability: enumStr(ABILITIES) }, ['op', 'target', 'amount'] as const),
  proficiency: obj({ op: constStr('proficiency'), kind: enumStr(['skill', 'tool', 'weapon', 'armor', 'saving-throw'] as const), reference: referenceSpec, ability: enumStr(ABILITIES), degree: enumStr(['proficient', 'expertise'] as const) }, ['op', 'kind', 'degree'] as const),
  test: obj({ op: constStr('test'), kind: enumStr(['ability-check', 'skill-check', 'saving-throw'] as const), ability: enumStr(ABILITIES), dc: int({ minimum: 1, maximum: 40 }), skill: skillReferenceSpec, target: targetSpec }, ['op', 'kind', 'ability', 'dc'] as const),
  damage: obj({ op: constStr('damage'), dice: dieSpec, damageType: enumStr(DAMAGE_TYPES), target: targetSpec }, ['op', 'dice', 'damageType', 'target'] as const),
  healing: obj({ op: constStr('healing'), dice: dieSpec, target: targetSpec }, ['op', 'dice', 'target'] as const),
  resource: obj({ op: constStr('resource'), resourceId: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }), maximum: int({ minimum: 0, maximum: 100 }), recovery: arr(enumStr(['short-rest', 'long-rest'] as const), { minItems: 0, maxItems: 2, uniqueItems: true }) }, ['op', 'resourceId', 'maximum', 'recovery'] as const),
  recovery: obj({ op: constStr('recovery'), resourceId: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }), amount: int({ minimum: 1, maximum: 100 }), rest: enumStr(['short-rest', 'long-rest'] as const) }, ['op', 'resourceId', 'amount', 'rest'] as const),
  condition: obj({ op: constStr('condition'), conditionId: enumStr(CONDITIONS), target: targetSpec, duration: obj({ unit: enumStr(['rounds', 'minutes', 'hours'] as const), value: int({ minimum: 1, maximum: 10_000 }) }, ['unit', 'value'] as const) }, ['op', 'conditionId', 'target', 'duration'] as const),
  requirement: obj({ op: constStr('requirement'), kind: enumStr(['level', 'ability-score', 'proficiency', 'class'] as const), minimum: int({ minimum: 0, maximum: 30 }), ability: enumStr(ABILITIES), reference: referenceSpec }, ['op', 'kind', 'minimum'] as const),
  choice: obj({ op: constStr('choice'), choiceId: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }), minimum: int({ minimum: 0, maximum: 20 }), maximum: int({ minimum: 1, maximum: 20 }), options: arr(referenceSpec, { minItems: 1, maxItems: 64 }) }, ['op', 'choiceId', 'minimum', 'maximum', 'options'] as const),
  progression: obj({ op: constStr('progression'), level: int({ minimum: 1, maximum: 20 }), grants: arr(referenceSpec, { minItems: 1, maxItems: 64 }) }, ['op', 'level', 'grants'] as const),
  action: obj({ op: constStr('action'), actionCost: enumStr(['action', 'bonus-action', 'reaction', 'free'] as const), target: targetSpec, description: str({ maxLength: 1000 }) }, ['op', 'actionCost', 'target'] as const),
} as const;

const effectSpec = discriminated('op', effectSpecs);

const sourceSpec = obj({
  documentId: str({ minLength: 1, maxLength: 128 }), reference: str({ minLength: 1, maxLength: 500 }),
  section: str({ maxLength: 200 }), page: int({ minimum: 1, maximum: 100_000 }),
}, ['documentId', 'reference'] as const);

const recordSpec = obj({
  id: str({ pattern: LOCAL_ID_PATTERN, maxLength: 64 }),
  revision: int({ minimum: 1, maximum: 1_000_000 }),
  category: enumStr(CATEGORIES),
  name: str({ minLength: 1, maxLength: 120 }),
  description: str({ maxLength: 4_000 }),
  mechanics: jsonObject(),
  source: sourceSpec,
  derivedFrom: referenceSpec,
  references: arr(referenceSpec, { maxItems: 128 }),
  behavior: enumStr(['descriptive', 'declarative'] as const),
  effects: arr(effectSpec, { maxItems: 32 }),
}, ['id', 'revision', 'category', 'name', 'mechanics', 'references', 'behavior', 'effects'] as const);

const dependencySpec = obj({ packageId: str({ pattern: PACKAGE_ID_PATTERN, maxLength: 128 }), version: str({ pattern: SEMVER_PATTERN, maxLength: 64 }) }, ['packageId', 'version'] as const);
const conflictSpec = obj({ packageId: str({ pattern: PACKAGE_ID_PATTERN, maxLength: 128 }), reason: str({ maxLength: 250 }) }, ['packageId'] as const);
const fileSpec = obj({
  path: str({ pattern: '^assets/(?:covers|illustrations|icons|thumbnails|creatures|maps|other)/(?!.*\\.\\.)[a-z0-9][a-z0-9._-]{0,119}\\.(?:png|webp)$', maxLength: 240 }),
  mediaType: enumStr(['image/png', 'image/webp'] as const),
  sizeBytes: int({ minimum: 1, maximum: 16_777_216 }),
  sha256: str({ pattern: '^[0-9a-f]{64}$', maxLength: 64 }),
}, ['path', 'mediaType', 'sizeBytes', 'sha256'] as const);
const rulesCompatibilitySpec = obj({
  systemId: str({ pattern: '^[a-z][a-z0-9-]{1,62}$', maxLength: 63 }),
  rulesVersion: str({ minLength: 1, maxLength: 64 }),
  engineApi: obj({ minimum: int({ minimum: 1, maximum: 1_000_000 }), maximumExclusive: int({ minimum: 2, maximum: 1_000_001 }) }, ['minimum', 'maximumExclusive'] as const),
}, ['systemId', 'rulesVersion', 'engineApi'] as const);
const licenseSpec = obj({ spdxId: str({ pattern: '^[A-Za-z0-9][A-Za-z0-9.+-]{0,63}$', maxLength: 64 }), url: str({ pattern: '^https://', maxLength: 500 }), attribution: str({ minLength: 1, maxLength: 1_000 }) }, [] as const);

const packageSpec = obj({
  format: constStr('amandoka-magicka.content-pack'),
  schemaVersion: int({ const: 1 }),
  kind: enumStr(['content', 'ruleset', 'universe'] as const),
  id: str({ pattern: PACKAGE_ID_PATTERN, maxLength: 128 }),
  version: str({ pattern: SEMVER_PATTERN, maxLength: 64 }),
  name: str({ minLength: 1, maxLength: 120 }),
  description: str({ maxLength: 4_000 }),
  authors: arr(str({ minLength: 1, maxLength: 120 }), { minItems: 1, maxItems: 16 }),
  rulesCompatibility: rulesCompatibilitySpec,
  dependencies: arr(dependencySpec, { maxItems: 64 }),
  conflicts: arr(conflictSpec, { maxItems: 64 }),
  files: arr(fileSpec, { maxItems: 64 }),
  records: arr(recordSpec, { maxItems: 5_000 }),
  license: licenseSpec,
  metadata: jsonObject(),
}, ['format', 'schemaVersion', 'kind', 'id', 'version', 'name', 'authors', 'rulesCompatibility', 'dependencies', 'records'] as const);

export type ContentPack = InferSpec<typeof packageSpec>;
export type ContentPackRecord = ContentPack['records'][number];
export type ContentPackReference = ContentPackRecord['references'][number];
/** Stable target identity shared by package references and legacy-ID aliases. */
export type ContentPackAddress = Pick<ContentPackReference, 'packageId' | 'category' | 'recordId' | 'revision'>;
export type ContentPackEffect = ContentPackRecord['effects'][number];
export type ContentPackEffectOperation = ContentPackEffect['op'];

export const CONTENT_PACK_SCHEMA_VERSION = 1 as const;
export const CONTENT_PACK_FORMAT = 'amandoka-magicka.content-pack' as const;
export const CONTENT_PACK_LIMITS = {
  // The native SRD projection serializes to about 2.2 MB; 3 MiB keeps a bounded headroom.
  bytes: 3_145_728, records: 5_000, dependencies: 64, authors: 16,
  files: 64, fileBytes: 16_777_216, totalFileBytes: 16_777_216,
  referencesPerRecord: 128, effectsPerRecord: 32, stringLength: 16_000,
  jsonDepth: 12, jsonNodes: 100_000, jsonArrayItems: 256, jsonProperties: 128,
  dependencyGraphPackages: 256,
} as const;

export function isContentPackId(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^(?:${PACKAGE_ID_PATTERN})$`).test(value);
}

export function isContentPackLocalId(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^(?:${LOCAL_ID_PATTERN})$`).test(value);
}

/** Checks the exact SemVer form used by package releases and dependency pins in schema v1. */
export function isContentPackSemVer(value: unknown): value is string {
  return typeof value === 'string' && SEMVER_EXACT_REGEX.test(value);
}

export interface ContentPackIssue { code: string; path: string; message: string; }
export class ContentPackValidationError extends Error {
  constructor(readonly issues: readonly ContentPackIssue[]) {
    super(issues.map((issue) => `${issue.path || '$'}: ${issue.message}`).join('\n'));
    this.name = 'ContentPackValidationError';
  }
}

export interface ContentPackCompatibilityPolicy {
  engineApiVersion: number;
  rulesets: Readonly<Record<string, readonly string[]>>;
}

export const CURRENT_CONTENT_PACK_COMPATIBILITY: ContentPackCompatibilityPolicy = {
  engineApiVersion: 1,
  rulesets: { 'dnd-2024': ['SRD 5.2.1'] },
};

export function contentPackJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'urn:amandoka-magicka:schema:content-pack:1',
    title: 'Amandoka Magicka Content Pack',
    description: 'Versioned, data-only package. Runtime limits and cross-record constraints are also enforced by the TypeScript validator.',
    $comment: 'The companion validator also enforces a 3 MiB serialized limit, JSON depth/node budgets, reference resolution, package compatibility, and cross-field behavior/effect invariants.',
    ...toJsonSchema(packageSpec),
    $defs: {
      JsonValue: {
        oneOf: [
          { type: 'null' }, { type: 'boolean' }, { type: 'number', minimum: -1_000_000_000, maximum: 1_000_000_000 },
          { type: 'string', maxLength: CONTENT_PACK_LIMITS.stringLength },
          { type: 'array', maxItems: CONTENT_PACK_LIMITS.jsonArrayItems, items: { $ref: '#/$defs/JsonValue' } },
          { type: 'object', maxProperties: CONTENT_PACK_LIMITS.jsonProperties, additionalProperties: { $ref: '#/$defs/JsonValue' } },
        ],
      },
    },
  };
}

export function validateContentPack(value: unknown, policy: ContentPackCompatibilityPolicy = CURRENT_CONTENT_PACK_COMPATIBILITY): ContentPack {
  return validateContentPackInternal(value, policy, true);
}

/** Validates the same schema and intrinsic package rules while leaving platform compatibility to the caller. */
export function validateContentPackStructure(value: unknown): ContentPack {
  return validateContentPackInternal(value, CURRENT_CONTENT_PACK_COMPATIBILITY, false);
}

/** Reports rules/engine compatibility separately so a well-formed package is not mislabeled as malformed. */
export function getContentPackCompatibilityIssues(
  pack: ContentPack,
  policy: ContentPackCompatibilityPolicy = CURRENT_CONTENT_PACK_COMPATIBILITY,
): ContentPackIssue[] {
  const issues: ContentPackIssue[] = [];
  collectCompatibilityIssues(pack as unknown as Record<string, unknown>, policy, issues);
  return dedupeIssues(issues);
}

function validateContentPackInternal(value: unknown, policy: ContentPackCompatibilityPolicy, includeCompatibility: boolean): ContentPack {
  const issues: ContentPackIssue[] = [];
  inspectJsonSafety(value, '$', 0, { nodes: 0 }, issues);
  if (issues.some((item) => ['json.not-data', 'json.cycle', 'json.accessor', 'json.symbol-key', 'json.array-property'].includes(item.code))) {
    throw new ContentPackValidationError(dedupeIssues(issues));
  }
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined || new TextEncoder().encode(serialized).byteLength > CONTENT_PACK_LIMITS.bytes) {
      issues.push({ code: 'package.too-large', path: '$', message: 'O pacote excede o limite de 3 MiB.' });
    }
  } catch {
    issues.push({ code: 'package.not-json', path: '$', message: 'O pacote precisa conter somente dados JSON válidos.' });
  }
  validateAgainstSpec(packageSpec, value, '$', issues);
  if (isRecord(value)) validatePackageSemantics(value, policy, issues, includeCompatibility);
  if (issues.length) throw new ContentPackValidationError(dedupeIssues(issues));
  return value as ContentPack;
}

function validatePackageSemantics(value: Record<string, unknown>, policy: ContentPackCompatibilityPolicy, issues: ContentPackIssue[], includeCompatibility: boolean): void {
  const id = value['id'];
  if (includeCompatibility) collectCompatibilityIssues(value, policy, issues);
  if (isRecord(value['license'])) {
    const license = value['license'];
    if (!license['spdxId'] && !license['url']) issues.push({ code: 'license.empty', path: '$.license', message: 'Informe um identificador SPDX ou uma URL HTTPS para a licença.' });
  }
  const dependencies = Array.isArray(value['dependencies']) ? value['dependencies'] : [];
  const dependencyIds = new Set<string>();
  dependencies.forEach((dependency, index) => {
    if (!isRecord(dependency) || typeof dependency['packageId'] !== 'string') return;
    const depId = dependency['packageId'];
    if (depId === id) issues.push({ code: 'dependency.self', path: `$.dependencies[${index}].packageId`, message: 'Um pacote não pode depender de si mesmo.' });
    if (dependencyIds.has(depId)) issues.push({ code: 'dependency.duplicate', path: `$.dependencies[${index}].packageId`, message: `Dependência duplicada: ${depId}.` });
    dependencyIds.add(depId);
  });
  const conflicts = Array.isArray(value['conflicts']) ? value['conflicts'] : [];
  const conflictIds = new Set<string>();
  conflicts.forEach((conflict, index) => {
    if (!isRecord(conflict) || typeof conflict['packageId'] !== 'string') return;
    const conflictId = conflict['packageId'];
    if (conflictId === id) issues.push({ code: 'conflict.self', path: `$.conflicts[${index}].packageId`, message: 'Um pacote não pode declarar conflito consigo mesmo.' });
    if (conflictIds.has(conflictId)) issues.push({ code: 'conflict.duplicate', path: `$.conflicts[${index}].packageId`, message: `Declaração de conflito duplicada: ${conflictId}.` });
    if (dependencyIds.has(conflictId)) issues.push({ code: 'conflict.dependency', path: `$.conflicts[${index}].packageId`, message: `O mesmo pacote não pode ser dependência e conflito: ${conflictId}.` });
    conflictIds.add(conflictId);
  });
  const files = Array.isArray(value['files']) ? value['files'] : [];
  const filePaths = new Set<string>();
  let totalFileBytes = 0;
  files.forEach((file, index) => {
    if (!isRecord(file) || typeof file['path'] !== 'string') return;
    const filePath = file['path'];
    if (filePaths.has(filePath)) issues.push({ code: 'file.duplicate-path', path: `$.files[${index}].path`, message: `Caminho de arquivo duplicado: ${filePath}.` });
    const mediaType = file['mediaType'];
    const extension = filePath.endsWith('.png') ? 'image/png' : filePath.endsWith('.webp') ? 'image/webp' : undefined;
    if (filePath.includes('\\') || filePath.startsWith('/') || filePath.includes('%') || /^(?:[a-z][a-z0-9+.-]*:|\\\\)/i.test(filePath)
        || filePath.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) {
      issues.push({ code: 'file.unsafe-path', path: `$.files[${index}].path`, message: 'O caminho deve ser relativo, canônico e POSIX; traversal, codificação, protocolos e segmentos vazios não são aceitos.' });
    } else if (!/^assets\/(?:covers|illustrations|icons|thumbnails|creatures|maps|other)\/[a-z0-9][a-z0-9._-]{0,119}\.(?:png|webp)$/.test(filePath)) {
      issues.push({ code: 'file.path-layout', path: `$.files[${index}].path`, message: 'Use assets/<covers|illustrations|icons|thumbnails|creatures|maps|other>/<nome>.png ou .webp, em minúsculas.' });
    }
    if (extension && typeof mediaType === 'string' && extension !== mediaType) issues.push({ code: 'file.media-type-extension', path: `$.files[${index}].mediaType`, message: `A extensão do caminho exige ${extension}.` });
    filePaths.add(filePath);
    if (typeof file['sizeBytes'] === 'number') totalFileBytes += file['sizeBytes'];
  });
  if (totalFileBytes > CONTENT_PACK_LIMITS.totalFileBytes) issues.push({ code: 'file.total-size', path: '$.files', message: 'Os arquivos declarados excedem o limite agregado de 16 MiB.' });

  const records = Array.isArray(value['records']) ? value['records'] : [];
  const byQualifiedId = new Map<string, { category: unknown; revision: unknown; index: number }>();
  records.forEach((record, index) => {
    if (!isRecord(record) || typeof record['id'] !== 'string') return;
    const key = record['id'];
    if (byQualifiedId.has(key)) issues.push({ code: 'record.duplicate-id', path: `$.records[${index}].id`, message: `Identificador de registro duplicado no pacote: ${key}.` });
    else byQualifiedId.set(key, { category: record['category'], revision: record['revision'], index });
  });
  const requiresGraph = new Map<string, string[]>();
  records.forEach((record, index) => {
    if (!isRecord(record)) return;
    const owner = typeof record['id'] === 'string' ? record['id'] : `#${index}`;
    if (record['behavior'] === 'descriptive' && Array.isArray(record['effects']) && record['effects'].length) issues.push({ code: 'effect.descriptive', path: `$.records[${index}].effects`, message: 'Conteúdo descritivo não pode declarar efeitos mecânicos.' });
    if (record['behavior'] === 'declarative' && Array.isArray(record['effects']) && record['effects'].length === 0) issues.push({ code: 'effect.missing', path: `$.records[${index}].effects`, message: 'Conteúdo declarativo precisa declarar ao menos um efeito tipado.' });
    if (Array.isArray(record['effects'])) record['effects'].forEach((effect, effectIndex) => {
      if (!isRecord(effect)) return;
      if (effect['op'] === 'proficiency') validateProficiencyEffect(effect, `$.records[${index}].effects[${effectIndex}]`, issues);
      if (effect['op'] === 'test') validateTestEffect(effect, `$.records[${index}].effects[${effectIndex}]`, issues);
      collectEffectReferences(effect).forEach((reference) => {
        validateReference(reference, `$.records[${index}].effects[${effectIndex}]`, id, dependencies, byQualifiedId, issues, true);
        if (reference['relation'] === 'requires' && reference['packageId'] === id && typeof reference['recordId'] === 'string') {
          const edges = requiresGraph.get(owner) ?? [];
          edges.push(reference['recordId']);
          requiresGraph.set(owner, edges);
        }
      });
    });
  });

  records.forEach((record, index) => {
    if (!isRecord(record)) return;
    const owner = typeof record['id'] === 'string' ? record['id'] : `#${index}`;
    const refs = Array.isArray(record['references']) ? record['references'] : [];
    const allRefs = [...refs, ...(isRecord(record['derivedFrom']) ? [record['derivedFrom']] : [])];
    allRefs.forEach((reference, refIndex) => {
      if (!isRecord(reference)) return;
      const path = `$.records[${index}].${refIndex < refs.length ? 'references' : 'derivedFrom'}${refIndex < refs.length ? `[${refIndex}]` : ''}`;
      validateReference(reference, path, id, dependencies, byQualifiedId, issues, true);
      if (reference['relation'] === 'requires' && reference['packageId'] === id && typeof reference['recordId'] === 'string') {
        const edges = requiresGraph.get(owner) ?? [];
        edges.push(reference['recordId']);
        requiresGraph.set(owner, edges);
      }
    });
  });
  const cycle = findCycle(requiresGraph);
  if (cycle) issues.push({ code: 'reference.cycle', path: '$.records', message: `Referências obrigatórias formam um ciclo: ${cycle.join(' → ')}.` });
}

function collectCompatibilityIssues(value: Record<string, unknown>, policy: ContentPackCompatibilityPolicy, issues: ContentPackIssue[]): void {
  const rules = value['rulesCompatibility'];
  if (isRecord(rules)) {
    const rulesetId = rules['systemId'];
    const rulesVersion = rules['rulesVersion'];
    const engineApi = rules['engineApi'];
    if (typeof rulesetId === 'string' && typeof rulesVersion === 'string') {
      const supported = policy.rulesets[rulesetId];
      if (!supported || !supported.includes(rulesVersion)) issues.push({ code: 'compat.rules-version', path: '$.rulesCompatibility.rulesVersion', message: `O sistema ${rulesetId} não declara suporte à versão de regras ${rulesVersion}.` });
    }
    if (isRecord(engineApi) && typeof engineApi['minimum'] === 'number' && typeof engineApi['maximumExclusive'] === 'number') {
      const current = policy.engineApiVersion;
      if (engineApi['minimum'] >= engineApi['maximumExclusive'] || current < engineApi['minimum'] || current >= engineApi['maximumExclusive']) {
        issues.push({ code: 'compat.engine-api', path: '$.rulesCompatibility.engineApi', message: `O pacote exige API de engine [${engineApi['minimum']}, ${engineApi['maximumExclusive']}); a API atual é ${current}.` });
      }
    }
  }
}

function validateReference(reference: Record<string, unknown>, path: string, ownId: unknown, dependencies: unknown[], records: Map<string, { category: unknown; revision: unknown }>, issues: ContentPackIssue[], checkTarget: boolean): void {
  const packageId = reference['packageId'];
  const recordId = reference['recordId'];
  if (packageId === ownId && checkTarget && typeof recordId === 'string') {
    const target = records.get(recordId);
    if (!target || target.category !== reference['category'] || target.revision !== reference['revision']) issues.push({ code: 'reference.missing', path, message: `Referência interna não encontrada ou revisão divergente: ${String(reference['category'])}/${recordId}@${String(reference['revision'])}.` });
  } else if (packageId !== ownId && typeof packageId === 'string' && !dependencies.some((dependency) => isRecord(dependency) && dependency['packageId'] === packageId)) {
    issues.push({ code: 'dependency.missing', path, message: `A referência externa exige a dependência de pacote ${packageId}.` });
  }
}

function validateProficiencyEffect(effect: Record<string, unknown>, path: string, issues: ContentPackIssue[]): void {
  const kind = effect['kind'];
  if (kind === 'saving-throw' && !ABILITIES.includes(effect['ability'] as typeof ABILITIES[number])) issues.push({ code: 'effect.proficiency-target', path, message: 'Proficiência em resistência exige o atributo correspondente.' });
  if (kind !== 'saving-throw' && !isRecord(effect['reference'])) issues.push({ code: 'effect.proficiency-target', path, message: `Proficiência ${String(kind)} exige uma referência de catálogo.` });
  if (isRecord(effect['reference'])) {
    const expected: Record<string, string[]> = { skill: ['skills'], tool: ['tools'], weapon: ['weapons'], armor: ['armor', 'shields'] };
    if (expected[String(kind)] && !expected[String(kind)].includes(String(effect['reference']['category']))) issues.push({ code: 'effect.proficiency-category', path, message: `A categoria da referência não corresponde à proficiência ${String(kind)}.` });
  }
}

function validateTestEffect(effect: Record<string, unknown>, path: string, issues: ContentPackIssue[]): void {
  if (effect['kind'] === 'skill-check' && !isRecord(effect['skill'])) issues.push({ code: 'effect.test-skill', path, message: 'Teste de perícia exige uma referência qualificada para uma perícia.' });
}

function collectEffectReferences(effect: Record<string, unknown>): Record<string, unknown>[] {
  const refs: Record<string, unknown>[] = [];
  for (const key of ['reference', 'skill']) if (isRecord(effect[key]) && 'packageId' in effect[key]) refs.push(effect[key]);
  for (const key of ['options', 'grants']) if (Array.isArray(effect[key])) for (const value of effect[key] as unknown[]) if (isRecord(value) && 'packageId' in value) refs.push(value);
  return refs;
}

function findCycle(graph: Map<string, string[]>): string[] | undefined {
  const visiting = new Set<string>(); const visited = new Set<string>(); const path: string[] = [];
  const visit = (node: string): string[] | undefined => {
    if (visiting.has(node)) return [...path.slice(path.indexOf(node)), node];
    if (visited.has(node)) return undefined;
    visiting.add(node); path.push(node);
    for (const target of graph.get(node) ?? []) { const cycle = visit(target); if (cycle) return cycle; }
    path.pop(); visiting.delete(node); visited.add(node); return undefined;
  };
  for (const node of graph.keys()) { const cycle = visit(node); if (cycle) return cycle; }
  return undefined;
}

function validateAgainstSpec(spec: SchemaSpec, value: unknown, path: string, issues: ContentPackIssue[]): void {
  switch (spec.type) {
    case 'string':
      if (typeof value !== 'string') return issue(issues, 'type.string', path, 'Informe um texto.');
      if (spec.minLength !== undefined && value.length < spec.minLength) issue(issues, 'string.short', path, `O texto precisa ter ao menos ${spec.minLength} caractere(s).`);
      if (spec.maxLength !== undefined && value.length > spec.maxLength) issue(issues, 'string.long', path, `O texto excede o limite de ${spec.maxLength} caracteres.`);
      if (spec.pattern && !new RegExp(spec.pattern).test(value)) issue(issues, 'string.format', path, 'O valor não corresponde ao formato exigido.');
      if (spec.enum && !spec.enum.includes(value)) issue(issues, 'enum.invalid', path, `Valor não suportado. Opções aceitas: ${spec.enum.join(', ')}.`);
      if (spec.const !== undefined && value !== spec.const) issue(issues, 'const.invalid', path, `O valor deve ser ${spec.const}.`);
      return;
    case 'number': case 'integer':
      if (typeof value !== 'number' || !Number.isFinite(value)) return issue(issues, 'type.number', path, 'Informe um número finito.');
      if (spec.type === 'integer' && !Number.isInteger(value)) issue(issues, 'number.integer', path, 'Informe um número inteiro.');
      if (spec.minimum !== undefined && value < spec.minimum) issue(issues, 'number.minimum', path, `O valor mínimo é ${spec.minimum}.`);
      if (spec.maximum !== undefined && value > spec.maximum) issue(issues, 'number.maximum', path, `O valor máximo é ${spec.maximum}.`);
      if (spec.exclusiveMinimum !== undefined && value <= spec.exclusiveMinimum) issue(issues, 'number.minimum-exclusive', path, `O valor deve ser maior que ${spec.exclusiveMinimum}.`);
      if (spec.exclusiveMaximum !== undefined && value >= spec.exclusiveMaximum) issue(issues, 'number.maximum-exclusive', path, `O valor deve ser menor que ${spec.exclusiveMaximum}.`);
      if (spec.const !== undefined && value !== spec.const) issue(issues, 'const.invalid', path, `O valor deve ser ${spec.const}.`);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') issue(issues, 'type.boolean', path, 'Informe verdadeiro ou falso.');
      return;
    case 'array':
      if (!Array.isArray(value)) return issue(issues, 'type.array', path, 'Informe uma lista.');
      if (spec.minItems !== undefined && value.length < spec.minItems) issue(issues, 'array.short', path, `A lista precisa conter ao menos ${spec.minItems} item(ns).`);
      if (spec.maxItems !== undefined && value.length > spec.maxItems) issue(issues, 'array.long', path, `A lista excede o limite de ${spec.maxItems} item(ns).`);
      if (spec.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) issue(issues, 'array.duplicate', path, 'A lista não pode repetir valores.');
      value.forEach((item, index) => validateAgainstSpec(spec.items, item, `${path}[${index}]`, issues));
      return;
    case 'object':
      if (!isRecord(value)) return issue(issues, 'type.object', path, 'Informe um objeto.');
      for (const key of spec.required) if (!(key in value)) issue(issues, 'field.required', `${path}.${key}`, 'Campo obrigatório ausente.');
      for (const key of Object.keys(value)) {
        if (!(key in spec.properties)) issue(issues, 'field.unknown', `${path}.${key}`, 'Campo desconhecido. Remova-o ou use uma versão compatível do schema.');
        else validateAgainstSpec(spec.properties[key], value[key], `${path}.${key}`, issues);
      }
      return;
    case 'json-object':
      if (!isRecord(value)) return issue(issues, 'type.object', path, 'Informe um objeto JSON.');
      if (Object.keys(value).length > spec.maxProperties) issue(issues, 'object.long', path, `O objeto excede ${spec.maxProperties} propriedades.`);
      return;
    case 'discriminated-union': {
      if (!isRecord(value)) return issue(issues, 'type.object', path, 'Informe um efeito tipado como objeto.');
      const discriminator = value[spec.discriminator];
      const variant = typeof discriminator === 'string' ? spec.variants[discriminator] : undefined;
      if (!variant) return issue(issues, 'effect.unsupported', `${path}.${spec.discriminator}`, `Tipo de efeito não suportado: ${String(discriminator)}. Escolha uma operação declarativa disponível.`);
      validateAgainstSpec(variant, value, path, issues);
      return;
    }
  }
}

function inspectJsonSafety(value: unknown, path: string, depth: number, state: { nodes: number }, issues: ContentPackIssue[], seen = new Set<object>()): void {
  state.nodes += 1;
  if (state.nodes > CONTENT_PACK_LIMITS.jsonNodes) { issue(issues, 'json.too-many-nodes', path, `O documento excede ${CONTENT_PACK_LIMITS.jsonNodes} valores.`); return; }
  if (depth > CONTENT_PACK_LIMITS.jsonDepth) { issue(issues, 'json.too-deep', path, `A estrutura excede ${CONTENT_PACK_LIMITS.jsonDepth} níveis.`); return; }
  if (typeof value === 'number' && (!Number.isFinite(value) || value < -1_000_000_000 || value > 1_000_000_000)) issue(issues, 'json.number-range', path, 'O número deve ser finito e estar entre -1.000.000.000 e 1.000.000.000.');
  if (typeof value === 'string' && value.length > CONTENT_PACK_LIMITS.stringLength) issue(issues, 'json.string-long', path, `O texto excede ${CONTENT_PACK_LIMITS.stringLength} caracteres.`);
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) { issue(issues, 'json.not-data', path, 'São aceitas somente listas JSON simples.'); return; }
    if (value.length > CONTENT_PACK_LIMITS.jsonArrayItems && !path.endsWith('.records') && !path.endsWith('.dependencies') && !path.endsWith('.authors') && !path.endsWith('.references') && !path.endsWith('.effects')) issue(issues, 'json.array-long', path, `A lista excede ${CONTENT_PACK_LIMITS.jsonArrayItems} itens.`);
    if (seen.has(value)) { issue(issues, 'json.cycle', path, 'O documento não pode conter referências circulares.'); return; }
    seen.add(value);
    for (const key of Reflect.ownKeys(value)) if (typeof key !== 'string' || (key !== 'length' && (!/^\d+$/.test(key) || Number(key) >= value.length))) issue(issues, typeof key === 'string' ? 'json.array-property' : 'json.symbol-key', path, 'Listas não aceitam propriedades adicionais.');
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !('value' in descriptor)) issue(issues, 'json.accessor', `${path}[${index}]`, 'Listas precisam conter valores JSON próprios, sem propriedades computadas.');
      else inspectJsonSafety(descriptor.value, `${path}[${index}]`, depth + 1, state, issues, seen);
    }
    seen.delete(value);
  } else if (isRecord(value)) {
    if (Object.keys(value).length > CONTENT_PACK_LIMITS.jsonProperties && path !== '$' && !path.endsWith('.records')) issue(issues, 'json.object-long', path, `O objeto excede ${CONTENT_PACK_LIMITS.jsonProperties} propriedades.`);
    if (seen.has(value)) { issue(issues, 'json.cycle', path, 'O documento não pode conter referências circulares.'); return; }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) { issue(issues, 'json.not-data', path, 'São aceitos somente objetos JSON simples.'); return; }
    seen.add(value);
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string') { issue(issues, 'json.symbol-key', path, 'Propriedades Symbol não fazem parte de JSON.'); continue; }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !('value' in descriptor)) { issue(issues, 'json.accessor', `${path}.${key}`, 'Campos computados/getters não são aceitos; importe dados JSON simples.'); continue; }
      const child = descriptor.value as unknown;
      if (key.length > 64) issue(issues, 'json.key-long', `${path}.${key.slice(0, 16)}`, 'O nome da propriedade excede 64 caracteres.');
      if (['__proto__', 'prototype', 'constructor'].includes(key)) issue(issues, 'json.dangerous-key', `${path}.${key}`, 'Nome de propriedade reservado não é permitido.');
      if (['eval', 'javascript', 'script', 'scriptcode', 'sourcecode', 'code', 'function', 'functionbody'].includes(key.toLowerCase().replace(/[-_]/g, ''))) issue(issues, 'json.executable-key', `${path}.${key}`, 'Campos para código ou scripts não são aceitos; use somente operações declarativas tipadas.');
      inspectJsonSafety(child, `${path}.${key}`, depth + 1, state, issues, seen);
    }
    seen.delete(value);
  } else if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) issue(issues, 'json.not-data', path, 'São aceitos somente valores de dados JSON, sem campos ausentes, funções ou símbolos.');
}

function toJsonSchema(spec: SchemaSpec): Record<string, unknown> {
  switch (spec.type) {
    case 'string': return { type: 'string', ...(spec.minLength === undefined ? {} : { minLength: spec.minLength }), ...(spec.maxLength === undefined ? {} : { maxLength: spec.maxLength }), ...(spec.pattern ? { pattern: spec.pattern } : {}), ...(spec.enum ? { enum: spec.enum } : {}), ...(spec.const === undefined ? {} : { const: spec.const }) };
    case 'number': case 'integer': return { type: spec.type, ...(spec.minimum === undefined ? {} : { minimum: spec.minimum }), ...(spec.maximum === undefined ? {} : { maximum: spec.maximum }), ...(spec.exclusiveMinimum === undefined ? {} : { exclusiveMinimum: spec.exclusiveMinimum }), ...(spec.exclusiveMaximum === undefined ? {} : { exclusiveMaximum: spec.exclusiveMaximum }), ...(spec.enum ? { enum: spec.enum } : {}), ...(spec.const === undefined ? {} : { const: spec.const }) };
    case 'boolean': return { type: 'boolean', ...(spec.const === undefined ? {} : { const: spec.const }) };
    case 'array': return { type: 'array', items: toJsonSchema(spec.items), ...(spec.minItems === undefined ? {} : { minItems: spec.minItems }), ...(spec.maxItems === undefined ? {} : { maxItems: spec.maxItems }), ...(spec.uniqueItems ? { uniqueItems: true } : {}) };
    case 'object': return { type: 'object', properties: Object.fromEntries(Object.entries(spec.properties).map(([key, child]) => [key, toJsonSchema(child as SchemaSpec)])), required: spec.required, additionalProperties: false };
    case 'json-object': return { type: 'object', maxProperties: spec.maxProperties, additionalProperties: { $ref: '#/$defs/JsonValue' } };
    case 'discriminated-union': return { oneOf: Object.values(spec.variants).map(toJsonSchema), discriminator: { propertyName: spec.discriminator } };
  }
  return {};
}

function issue(issues: ContentPackIssue[], code: string, path: string, message: string): void { issues.push({ code, path, message }); }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function dedupeIssues(issues: ContentPackIssue[]): ContentPackIssue[] { return [...new Map(issues.map((item) => [`${item.code}\0${item.path}\0${item.message}`, item])).values()]; }
