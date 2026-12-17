import { AbilityName, ABILITY_NAMES } from '../rules/abilities';
import { ConditionId, CONDITION_IDS } from '../rules/conditions';
import { ContentPackEffect, contentPackJsonSchema, validateContentPackStructure } from './content-pack-schema';

export const CONTENT_PACK_EFFECT_DSL_VERSION = 1 as const;
export const CONTENT_PACK_EFFECT_DSL_FORMAT = 'amandoka-magicka.effect-dsl' as const;

export const CONTENT_PACK_EFFECT_DSL_LIMITS = {
  bytes: 16_384,
  nodes: 512,
  depth: 8,
  operations: 8,
  preconditions: 8,
  resourceCosts: 8,
  resourceIdLength: 64,
  stacks: 10,
} as const;

export const EFFECT_TRIGGERS = [
  'passive', 'd20-test', 'attack', 'damage', 'short-rest', 'long-rest', 'turn-start', 'turn-end', 'condition-applied',
] as const;
export type EffectTrigger = typeof EFFECT_TRIGGERS[number];
export const EFFECT_TARGETS = ['self', 'chosen-creature', 'attacked-creature'] as const;
export type EffectTarget = typeof EFFECT_TARGETS[number];

export type EffectPrecondition =
  | { kind: 'has-condition'; target: EffectTarget; conditionId: ConditionId }
  | { kind: 'level-at-least'; target: EffectTarget; value: number }
  | { kind: 'ability-score-at-least'; target: EffectTarget; ability: AbilityName; value: number }
  | { kind: 'resource-at-least'; target: EffectTarget; resourceId: string; value: number }
  | { kind: 'test-outcome'; outcome: 'success' | 'failure' };

export type EffectDuration =
  | { kind: 'instant' }
  | { kind: 'turns' | 'minutes' | 'hours'; value: number }
  | { kind: 'until-rest'; rest: 'short' | 'long' }
  | { kind: 'indefinite' };

export interface EffectResourceCost { resourceId: string; amount: number; }
export interface EffectCost { action: 'free' | 'action' | 'bonus-action' | 'reaction'; resources: EffectResourceCost[]; }
export interface EffectStacking { policy: 'replace' | 'refresh' | 'independent' | 'highest'; maxStacks: number; }

/** A serializable declaration only. V04-05 owns dispatch and real engine transitions. */
export interface ContentPackEffectDsl {
  format: typeof CONTENT_PACK_EFFECT_DSL_FORMAT;
  schemaVersion: typeof CONTENT_PACK_EFFECT_DSL_VERSION;
  id: string;
  trigger: EffectTrigger;
  target: EffectTarget;
  preconditions: EffectPrecondition[];
  operations: ContentPackEffect[];
  duration: EffectDuration;
  cost: EffectCost;
  stacking: EffectStacking;
}

export interface EffectDslDiagnostic { code: string; path: string; message: string; }
export interface EffectDslValidationResult { valid: boolean; effect?: ContentPackEffectDsl; diagnostics: EffectDslDiagnostic[]; }

const LOCAL_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const TRIGGER_SET = new Set<string>(EFFECT_TRIGGERS);
const TARGET_SET = new Set<string>(EFFECT_TARGETS);
const ABILITY_SET = new Set<string>(ABILITY_NAMES);
const CONDITION_SET = new Set<string>(CONDITION_IDS);
const ROOT_KEYS = ['format', 'schemaVersion', 'id', 'trigger', 'target', 'preconditions', 'operations', 'duration', 'cost', 'stacking'];
const ALLOWED_OPERATIONS: Readonly<Record<EffectTrigger, ReadonlySet<string>>> = {
  passive: new Set(['modifier', 'proficiency', 'requirement', 'choice', 'progression', 'resource', 'action']),
  'd20-test': new Set(['modifier', 'proficiency', 'test', 'requirement', 'action']),
  attack: new Set(['modifier', 'test', 'damage', 'condition', 'action']),
  damage: new Set(['modifier', 'damage', 'healing', 'condition']),
  'short-rest': new Set(['modifier', 'resource', 'recovery', 'healing', 'condition']),
  'long-rest': new Set(['modifier', 'resource', 'recovery', 'healing', 'condition']),
  'turn-start': new Set(['modifier', 'resource', 'recovery', 'condition', 'action']),
  'turn-end': new Set(['modifier', 'resource', 'recovery', 'condition', 'action']),
  'condition-applied': new Set(['modifier', 'condition', 'action']),
};

/** Validates a plain JSON effect declaration. The result never dispatches or applies operations. */
export function validateContentPackEffectDsl(value: unknown): EffectDslValidationResult {
  const diagnostics: EffectDslDiagnostic[] = [];
  if (!inspectSafeJson(value, '$', 0, { nodes: 0 }, diagnostics)) return { valid: false, diagnostics: dedupe(diagnostics) };
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined || new TextEncoder().encode(serialized).byteLength > CONTENT_PACK_EFFECT_DSL_LIMITS.bytes) {
      diagnostics.push(issue('limit.bytes', '$', `A declaração excede ${CONTENT_PACK_EFFECT_DSL_LIMITS.bytes} bytes.`));
      return { valid: false, diagnostics };
    }
  } catch {
    return { valid: false, diagnostics: [issue('json.not-data', '$', 'A declaração não pode ser serializada como JSON simples.')] };
  }
  if (!isRecord(value)) {
    diagnostics.push(issue('type.object', '$', 'A declaração do efeito precisa ser um objeto JSON.'));
    return { valid: false, diagnostics };
  }

  checkObject(value, '$', ROOT_KEYS, ROOT_KEYS, diagnostics);
  if (value['format'] !== CONTENT_PACK_EFFECT_DSL_FORMAT) diagnostics.push(issue('format.unsupported', '$.format', 'Formato de DSL de efeitos não reconhecido.'));
  if (value['schemaVersion'] !== CONTENT_PACK_EFFECT_DSL_VERSION) diagnostics.push(issue('version.unsupported', '$.schemaVersion', 'Versão da DSL de efeitos não suportada.'));
  if (typeof value['id'] !== 'string' || !LOCAL_ID.test(value['id'])) diagnostics.push(issue('id.invalid', '$.id', 'Use um identificador local em minúsculas com até 64 caracteres.'));
  if (typeof value['trigger'] !== 'string' || !TRIGGER_SET.has(value['trigger'])) diagnostics.push(issue('trigger.unsupported', '$.trigger', 'Gatilho não suportado. Escolha uma opção da DSL.'));
  if (typeof value['target'] !== 'string' || !TARGET_SET.has(value['target'])) diagnostics.push(issue('target.unsupported', '$.target', 'Alvo não suportado. Escolha self, chosen-creature ou attacked-creature.'));

  validatePreconditions(value['preconditions'], diagnostics);
  validateOperations(value['operations'], diagnostics);
  validateDuration(value['duration'], diagnostics);
  validateCost(value['cost'], diagnostics);
  validateStacking(value['stacking'], diagnostics);

  if (typeof value['trigger'] === 'string' && TRIGGER_SET.has(value['trigger'])
    && typeof value['target'] === 'string' && TARGET_SET.has(value['target'])
    && Array.isArray(value['preconditions']) && Array.isArray(value['operations'])
    && isRecord(value['duration']) && isRecord(value['cost']) && isRecord(value['stacking']) && diagnostics.length === 0) {
    validateSemantics(value as unknown as ContentPackEffectDsl, diagnostics);
  }

  const resultDiagnostics = dedupe(diagnostics);
  if (resultDiagnostics.length) return { valid: false, diagnostics: resultDiagnostics };
  return { valid: true, effect: value as unknown as ContentPackEffectDsl, diagnostics: [] };
}

/** JSON Schema 2020-12 generated from the V0.2 operation contract plus this closed V04-03 envelope. */
export function contentPackEffectDslJsonSchema(): Record<string, unknown> {
  const packageSchema = contentPackJsonSchema();
  const packageProperties = packageSchema['properties'] as Record<string, unknown>;
  const recordArray = packageProperties['records'] as { items: { properties: Record<string, unknown> } };
  const operationSchema = (recordArray.items.properties['effects'] as { items: Record<string, unknown> }).items;
  const object = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });
  const stringEnum = (values: readonly string[]) => ({ type: 'string', enum: values });
  const integer = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
  const target = stringEnum(EFFECT_TARGETS);
  const ref = (name: string) => ({ $ref: `#/$defs/${name}` });
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'urn:amandoka-magicka:schema:effect-dsl:1',
    title: 'Amandoka Magicka Effect DSL',
    description: 'Declaração tipada e inerte; não executa operações.',
    ...object({
      format: { const: CONTENT_PACK_EFFECT_DSL_FORMAT }, schemaVersion: { const: CONTENT_PACK_EFFECT_DSL_VERSION },
      id: { type: 'string', pattern: LOCAL_ID.source }, trigger: stringEnum(EFFECT_TRIGGERS), target,
      preconditions: { type: 'array', minItems: 0, maxItems: CONTENT_PACK_EFFECT_DSL_LIMITS.preconditions, items: { oneOf: [
        object({ kind: { const: 'has-condition' }, target, conditionId: stringEnum(CONDITION_IDS) }, ['kind', 'target', 'conditionId']),
        object({ kind: { const: 'level-at-least' }, target, value: integer(1, 20) }, ['kind', 'target', 'value']),
        object({ kind: { const: 'ability-score-at-least' }, target, ability: stringEnum(ABILITY_NAMES), value: integer(1, 30) }, ['kind', 'target', 'ability', 'value']),
        object({ kind: { const: 'resource-at-least' }, target, resourceId: { type: 'string', pattern: LOCAL_ID.source }, value: integer(0, 100) }, ['kind', 'target', 'resourceId', 'value']),
        object({ kind: { const: 'test-outcome' }, outcome: stringEnum(['success', 'failure']) }, ['kind', 'outcome']),
      ] } },
      operations: { type: 'array', minItems: 1, maxItems: CONTENT_PACK_EFFECT_DSL_LIMITS.operations, items: operationSchema },
      duration: { oneOf: [
        object({ kind: { const: 'instant' } }, ['kind']),
        object({ kind: stringEnum(['turns', 'minutes', 'hours']), value: integer(1, 10_000) }, ['kind', 'value']),
        object({ kind: { const: 'until-rest' }, rest: stringEnum(['short', 'long']) }, ['kind', 'rest']),
        object({ kind: { const: 'indefinite' } }, ['kind']),
      ] },
      cost: object({ action: stringEnum(['free', 'action', 'bonus-action', 'reaction']), resources: { type: 'array', maxItems: CONTENT_PACK_EFFECT_DSL_LIMITS.resourceCosts, items: object({ resourceId: { type: 'string', pattern: LOCAL_ID.source }, amount: integer(1, 100) }, ['resourceId', 'amount']) } }, ['action', 'resources']),
      stacking: object({ policy: stringEnum(['replace', 'refresh', 'independent', 'highest']), maxStacks: integer(1, CONTENT_PACK_EFFECT_DSL_LIMITS.stacks) }, ['policy', 'maxStacks']),
    }, ROOT_KEYS),
    $comment: `Limites adicionais aplicados pelo validador: ${CONTENT_PACK_EFFECT_DSL_LIMITS.bytes} bytes, ${CONTENT_PACK_EFFECT_DSL_LIMITS.nodes} nós e profundidade ${CONTENT_PACK_EFFECT_DSL_LIMITS.depth}.`,
  };
}

/** True when V04-05 must supply an explicit random source before evaluating operations. */
export function effectRequiresInjectedRandomSource(effect: ContentPackEffectDsl): boolean {
  return effect.operations.some((operation) => operation.op === 'test' || operation.op === 'damage' || operation.op === 'healing');
}

export interface EffectActorSnapshot {
  level?: number;
  abilities?: Partial<Record<AbilityName, number>>;
  conditions?: readonly ConditionId[];
  resources?: Readonly<Record<string, number>>;
}
export interface EffectPreconditionSnapshot {
  self: EffectActorSnapshot;
  chosenCreature?: EffectActorSnapshot;
  attackedCreature?: EffectActorSnapshot;
  testOutcome?: 'success' | 'failure';
}
export interface EffectPreconditionEvaluation { matched: boolean; diagnostics: EffectDslDiagnostic[]; }

/** Evaluates only the finite precondition vocabulary against an explicit snapshot; it never runs operations. */
export function evaluateEffectPreconditions(effectInput: unknown, snapshotInput: unknown): EffectPreconditionEvaluation {
  const checked = validateContentPackEffectDsl(effectInput);
  if (!checked.valid || !checked.effect) return { matched: false, diagnostics: checked.diagnostics };
  const diagnostics: EffectDslDiagnostic[] = [];
  if (!inspectSafeJson(snapshotInput, '$context', 0, { nodes: 0 }, diagnostics) || !isRecord(snapshotInput)) {
    diagnostics.push(issue('context.invalid', '$context', 'O contexto precisa ser um snapshot JSON simples.'));
    return { matched: false, diagnostics: dedupe(diagnostics) };
  }
  const context = snapshotInput as unknown as EffectPreconditionSnapshot;
  checkObject(context as unknown as Record<string, unknown>, '$context', ['self', 'chosenCreature', 'attackedCreature', 'testOutcome'], ['self'], diagnostics);
  for (const key of ['self', 'chosenCreature', 'attackedCreature'] as const) {
    const actor = context[key];
    if (actor !== undefined) validateActorSnapshot(actor, `$context.${key}`, diagnostics);
  }
  if (context['testOutcome'] !== undefined && context['testOutcome'] !== 'success' && context['testOutcome'] !== 'failure') {
    diagnostics.push(issue('context.test-outcome', '$context.testOutcome', 'Resultado do teste inválido.'));
  }
  if (diagnostics.length) return { matched: false, diagnostics: dedupe(diagnostics) };

  const effect = checked.effect;
  const targetSnapshot = (target: EffectTarget): EffectActorSnapshot | undefined => target === 'self' ? context.self
    : target === 'chosen-creature' ? context.chosenCreature : context.attackedCreature;
  let matched = true;
  effect.preconditions.forEach((condition, index) => {
    if (condition.kind === 'test-outcome') {
      if (context.testOutcome === undefined) diagnostics.push(issue('context.value-missing', `$context.testOutcome`, 'O resultado do teste necessário não foi informado.'));
      else if (context.testOutcome !== condition.outcome) { matched = false; diagnostics.push(issue('precondition.not-met', `$.preconditions[${index}]`, 'O resultado do teste não atende à pré-condição.')); }
      return;
    }
    const actor = targetSnapshot(condition.target);
    if (!actor) { matched = false; diagnostics.push(issue('context.target-missing', `$context.${contextKey(condition.target)}`, 'O alvo necessário não está presente no snapshot.')); return; }
    if (condition.kind === 'has-condition') {
      if (!Array.isArray(actor.conditions)) diagnostics.push(issue('context.value-missing', `$context.${contextKey(condition.target)}.conditions`, 'As condições do alvo não foram informadas.'));
      else if (!actor.conditions.includes(condition.conditionId)) { matched = false; diagnostics.push(issue('precondition.not-met', `$.preconditions[${index}]`, 'O alvo não possui a condição exigida.')); }
    } else if (condition.kind === 'level-at-least') {
      if (!Number.isInteger(actor.level)) diagnostics.push(issue('context.value-missing', `$context.${contextKey(condition.target)}.level`, 'O nível do alvo não foi informado.'));
      else if (actor.level! < condition.value) { matched = false; diagnostics.push(issue('precondition.not-met', `$.preconditions[${index}]`, 'O nível do alvo está abaixo do mínimo.')); }
    } else if (condition.kind === 'ability-score-at-least') {
      const score = actor.abilities?.[condition.ability];
      if (!Number.isInteger(score)) diagnostics.push(issue('context.value-missing', `$context.${contextKey(condition.target)}.abilities.${condition.ability}`, 'O atributo necessário não foi informado.'));
      else if (score! < condition.value) { matched = false; diagnostics.push(issue('precondition.not-met', `$.preconditions[${index}]`, 'O valor do atributo está abaixo do mínimo.')); }
    } else {
      const current = actor.resources?.[condition.resourceId];
      if (!Number.isInteger(current)) diagnostics.push(issue('context.value-missing', `$context.${contextKey(condition.target)}.resources.${condition.resourceId}`, 'O recurso necessário não foi informado.'));
      else if (current! < condition.value) { matched = false; diagnostics.push(issue('precondition.not-met', `$.preconditions[${index}]`, 'O recurso disponível está abaixo do mínimo.')); }
    }
  });
  return { matched: matched && diagnostics.length === 0, diagnostics: dedupe(diagnostics) };
}

function validatePreconditions(value: unknown, diagnostics: EffectDslDiagnostic[]): void {
  if (!Array.isArray(value)) { diagnostics.push(issue('type.array', '$.preconditions', 'Informe uma lista de pré-condições.')); return; }
  if (value.length > CONTENT_PACK_EFFECT_DSL_LIMITS.preconditions) diagnostics.push(issue('limit.preconditions', '$.preconditions', `O limite é ${CONTENT_PACK_EFFECT_DSL_LIMITS.preconditions} pré-condições por efeito.`));
  value.forEach((item, index) => {
    const path = `$.preconditions[${index}]`;
    if (!isRecord(item)) { diagnostics.push(issue('type.object', path, 'A pré-condição precisa ser um objeto.')); return; }
    const kind = item['kind'];
    const variants: Record<string, { keys: string[]; required: string[] }> = {
      'has-condition': { keys: ['kind', 'target', 'conditionId'], required: ['kind', 'target', 'conditionId'] },
      'level-at-least': { keys: ['kind', 'target', 'value'], required: ['kind', 'target', 'value'] },
      'ability-score-at-least': { keys: ['kind', 'target', 'ability', 'value'], required: ['kind', 'target', 'ability', 'value'] },
      'resource-at-least': { keys: ['kind', 'target', 'resourceId', 'value'], required: ['kind', 'target', 'resourceId', 'value'] },
      'test-outcome': { keys: ['kind', 'outcome'], required: ['kind', 'outcome'] },
    };
    const variant = typeof kind === 'string' ? variants[kind] : undefined;
    if (!variant) { diagnostics.push(issue('precondition.unsupported', `${path}.kind`, 'Tipo de pré-condição não suportado.')); return; }
    checkObject(item, path, variant.keys, variant.required, diagnostics);
    if (kind !== 'test-outcome' && (typeof item['target'] !== 'string' || !TARGET_SET.has(item['target']))) diagnostics.push(issue('target.unsupported', `${path}.target`, 'Alvo de pré-condição não suportado.'));
    if (kind === 'has-condition' && (typeof item['conditionId'] !== 'string' || !CONDITION_SET.has(item['conditionId']))) diagnostics.push(issue('condition.unsupported', `${path}.conditionId`, 'Condição não suportada pelo catálogo do motor.'));
    if (kind === 'ability-score-at-least' && (typeof item['ability'] !== 'string' || !ABILITY_SET.has(item['ability']))) diagnostics.push(issue('ability.unsupported', `${path}.ability`, 'Atributo não suportado.'));
    if (kind === 'resource-at-least' && (typeof item['resourceId'] !== 'string' || !LOCAL_ID.test(item['resourceId']))) diagnostics.push(issue('resource.id', `${path}.resourceId`, 'Identificador de recurso inválido.'));
    if (kind === 'test-outcome' && item['outcome'] !== 'success' && item['outcome'] !== 'failure') diagnostics.push(issue('test.outcome', `${path}.outcome`, 'Resultado de teste inválido.'));
    if (['level-at-least', 'ability-score-at-least', 'resource-at-least'].includes(String(kind))) {
      const max = kind === 'level-at-least' ? 20 : kind === 'ability-score-at-least' ? 30 : 100;
      const min = kind === 'resource-at-least' ? 0 : 1;
      if (!isIntegerIn(item['value'], min, max)) diagnostics.push(issue('number.range', `${path}.value`, `O valor precisa ser um inteiro entre ${min} e ${max}.`));
    }
  });
}

function validateOperations(value: unknown, diagnostics: EffectDslDiagnostic[]): void {
  if (!Array.isArray(value)) { diagnostics.push(issue('type.array', '$.operations', 'Informe uma lista de operações tipadas.')); return; }
  if (value.length < 1) diagnostics.push(issue('operations.empty', '$.operations', 'Declare ao menos uma operação tipada.'));
  if (value.length > CONTENT_PACK_EFFECT_DSL_LIMITS.operations) diagnostics.push(issue('limit.operations', '$.operations', `O limite é ${CONTENT_PACK_EFFECT_DSL_LIMITS.operations} operações por efeito.`));
  if (!value.length || value.length > CONTENT_PACK_EFFECT_DSL_LIMITS.operations) return;

  const packageId = 'urn:amandoka:content-pack:00000000-0000-4000-8000-000000000001';
  const references = collectReferences(value);
  const externalIds = [...new Set(references.map((reference) => reference['packageId']).filter((id): id is string => typeof id === 'string' && id !== packageId))];
  if (externalIds.length > 64) diagnostics.push(issue('limit.dependencies', '$.operations', 'As referências das operações excedem o limite V0.2 de 64 pacotes dependidos.'));
  const dependencies = externalIds.slice(0, 64).map((id) => ({ packageId: id, version: '1.0.0' }));
  const localRecords = new Map<string, Record<string, unknown>>();
  references.forEach((reference) => {
    if (reference['packageId'] !== packageId || typeof reference['recordId'] !== 'string' || typeof reference['category'] !== 'string' || !Number.isInteger(reference['revision'])) return;
    const key = reference['recordId'];
    if (!localRecords.has(key)) localRecords.set(key, {
      id: key, revision: reference['revision'], category: reference['category'], name: 'Referência estrutural', mechanics: {}, references: [], behavior: 'descriptive', effects: [],
    });
  });
  const pack = {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: packageId, version: '1.0.0', name: 'Validação estrutural da DSL', authors: ['Validador'],
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies, records: [
      { id: 'effect-dsl-validation', revision: 1, category: 'feats', name: 'Efeito declarado', mechanics: {}, references: [], behavior: 'declarative', effects: value },
      ...localRecords.values(),
    ],
  };
  try {
    validateContentPackStructure(pack);
  } catch (error) {
    const issues = typeof error === 'object' && error !== null && 'issues' in error ? (error as { issues: unknown }).issues : undefined;
    if (Array.isArray(issues)) issues.forEach((entry) => {
      if (!isRecord(entry) || typeof entry['message'] !== 'string' || typeof entry['code'] !== 'string') return;
      const path = typeof entry['path'] === 'string' ? entry['path'].replace(/^\$\.records\[0\]\.effects/, '$.operations') : '$.operations';
      diagnostics.push(issue(`operation.${entry['code']}`, path, entry['message']));
    });
    else diagnostics.push(issue('operations.invalid', '$.operations', 'Não foi possível validar as operações declaradas.'));
  }
}

function validateDuration(value: unknown, diagnostics: EffectDslDiagnostic[]): void {
  if (!isRecord(value)) { diagnostics.push(issue('type.object', '$.duration', 'Informe uma duração tipada.')); return; }
  const kind = value['kind'];
  if (kind === 'instant' || kind === 'indefinite') checkObject(value, '$.duration', ['kind'], ['kind'], diagnostics);
  else if (kind === 'turns' || kind === 'minutes' || kind === 'hours') {
    checkObject(value, '$.duration', ['kind', 'value'], ['kind', 'value'], diagnostics);
    if (!isIntegerIn(value['value'], 1, 10_000)) diagnostics.push(issue('duration.range', '$.duration.value', 'A duração precisa ser um inteiro entre 1 e 10.000.'));
  } else if (kind === 'until-rest') {
    checkObject(value, '$.duration', ['kind', 'rest'], ['kind', 'rest'], diagnostics);
    if (value['rest'] !== 'short' && value['rest'] !== 'long') diagnostics.push(issue('duration.rest', '$.duration.rest', 'O encerramento precisa indicar short ou long.'));
  } else diagnostics.push(issue('duration.unsupported', '$.duration.kind', 'Tipo de duração não suportado.'));
}

function validateCost(value: unknown, diagnostics: EffectDslDiagnostic[]): void {
  if (!isRecord(value)) { diagnostics.push(issue('type.object', '$.cost', 'Informe um custo tipado.')); return; }
  checkObject(value, '$.cost', ['action', 'resources'], ['action', 'resources'], diagnostics);
  if (!['free', 'action', 'bonus-action', 'reaction'].includes(String(value['action']))) diagnostics.push(issue('cost.action', '$.cost.action', 'Custo de ação não suportado.'));
  const resources = value['resources'];
  if (!Array.isArray(resources)) { diagnostics.push(issue('type.array', '$.cost.resources', 'Custos de recurso precisam ser uma lista.')); return; }
  if (resources.length > CONTENT_PACK_EFFECT_DSL_LIMITS.resourceCosts) diagnostics.push(issue('limit.costs', '$.cost.resources', `O limite é ${CONTENT_PACK_EFFECT_DSL_LIMITS.resourceCosts} custos de recurso.`));
  const ids = new Set<string>();
  resources.forEach((resource, index) => {
    const path = `$.cost.resources[${index}]`;
    if (!isRecord(resource)) { diagnostics.push(issue('type.object', path, 'O custo de recurso precisa ser um objeto.')); return; }
    checkObject(resource, path, ['resourceId', 'amount'], ['resourceId', 'amount'], diagnostics);
    const id = resource['resourceId'];
    if (typeof id !== 'string' || !LOCAL_ID.test(id)) diagnostics.push(issue('resource.id', `${path}.resourceId`, 'Identificador de recurso inválido.'));
    else if (ids.has(id)) diagnostics.push(issue('cost.duplicate-resource', `${path}.resourceId`, 'O mesmo recurso não pode ser cobrado duas vezes.'));
    else ids.add(id);
    if (!isIntegerIn(resource['amount'], 1, 100)) diagnostics.push(issue('cost.amount', `${path}.amount`, 'O custo precisa ser um inteiro entre 1 e 100.'));
  });
}

function validateStacking(value: unknown, diagnostics: EffectDslDiagnostic[]): void {
  if (!isRecord(value)) { diagnostics.push(issue('type.object', '$.stacking', 'Informe uma regra de acumulação tipada.')); return; }
  checkObject(value, '$.stacking', ['policy', 'maxStacks'], ['policy', 'maxStacks'], diagnostics);
  const policy = value['policy'];
  if (!['replace', 'refresh', 'independent', 'highest'].includes(String(policy))) diagnostics.push(issue('stacking.policy', '$.stacking.policy', 'Regra de acumulação não suportada.'));
  if (!isIntegerIn(value['maxStacks'], 1, CONTENT_PACK_EFFECT_DSL_LIMITS.stacks)) diagnostics.push(issue('stacking.limit', '$.stacking.maxStacks', `Informe de 1 a ${CONTENT_PACK_EFFECT_DSL_LIMITS.stacks} acúmulos.`));
  else if (policy !== 'independent' && value['maxStacks'] !== 1) diagnostics.push(issue('stacking.single', '$.stacking.maxStacks', 'Esta regra de acumulação aceita exatamente um efeito ativo.'));
}

function validateSemantics(effect: ContentPackEffectDsl, diagnostics: EffectDslDiagnostic[]): void {
  const allowed = ALLOWED_OPERATIONS[effect.trigger];
  effect.operations.forEach((operation, index) => {
    if (!isRecord(operation) || typeof operation['op'] !== 'string') return;
    const data = operation as unknown as Record<string, unknown>;
    if (!allowed.has(data['op'] as string)) diagnostics.push(issue('trigger.operation', `$.operations[${index}].op`, `A operação ${String(data['op'])} não é compatível com o gatilho ${effect.trigger}.`));
    if (typeof data['target'] === 'string' && TARGET_SET.has(data['target']) && data['target'] !== effect.target) {
      diagnostics.push(issue('target.mismatch', `$.operations[${index}].target`, 'O alvo da operação precisa corresponder ao alvo do efeito.'));
    }
    if (data['op'] === 'modifier') {
      if (data['target'] === 'ability-score' && !ABILITY_SET.has(String(data['ability']))) diagnostics.push(issue('operation.modifier-ability', `$.operations[${index}].ability`, 'Modificador de atributo exige o atributo correspondente.'));
      if (data['target'] !== 'ability-score' && data['ability'] !== undefined) diagnostics.push(issue('operation.modifier-ability', `$.operations[${index}].ability`, 'O atributo só pode ser informado para modificador de ability-score.'));
    }
    if (data['op'] === 'test') {
      if (data['kind'] === 'skill-check' && !isRecord(data['skill'])) diagnostics.push(issue('operation.test-skill', `$.operations[${index}].skill`, 'Teste de perícia exige referência qualificada para uma perícia.'));
      if (data['kind'] !== 'skill-check' && data['skill'] !== undefined) diagnostics.push(issue('operation.test-skill', `$.operations[${index}].skill`, 'A referência de perícia só cabe em skill-check.'));
    }
    if (data['op'] === 'requirement') {
      if (data['kind'] === 'ability-score' && !ABILITY_SET.has(String(data['ability']))) diagnostics.push(issue('operation.requirement-ability', `$.operations[${index}].ability`, 'Requisito de atributo exige o atributo correspondente.'));
      if ((data['kind'] === 'class' || data['kind'] === 'proficiency') && !isRecord(data['reference'])) diagnostics.push(issue('operation.requirement-reference', `$.operations[${index}].reference`, 'Este requisito exige uma referência qualificada.'));
      if (data['kind'] === 'level' && (data['ability'] !== undefined || data['reference'] !== undefined)) diagnostics.push(issue('operation.requirement-fields', `$.operations[${index}]`, 'Requisito de nível não usa atributo ou referência.'));
    }
    if (data['op'] === 'choice' && typeof data['minimum'] === 'number' && typeof data['maximum'] === 'number' && data['minimum'] > data['maximum']) {
      diagnostics.push(issue('operation.choice-range', `$.operations[${index}]`, 'O mínimo de escolhas não pode exceder o máximo.'));
    }
  });
  if (effect.target === 'attacked-creature' && effect.trigger !== 'attack' && effect.trigger !== 'damage') {
    diagnostics.push(issue('target.trigger', '$.target', 'O alvo attacked-creature exige gatilho de attack ou damage.'));
  }
  effect.preconditions.forEach((condition, index) => {
    if (condition.kind === 'test-outcome' && effect.trigger !== 'd20-test') diagnostics.push(issue('precondition.trigger', `$.preconditions[${index}]`, 'A pré-condição test-outcome exige o gatilho d20-test.'));
    if (condition.kind !== 'test-outcome' && condition.target !== 'self' && condition.target !== effect.target) diagnostics.push(issue('precondition.target', `$.preconditions[${index}].target`, 'A pré-condição deve consultar self ou o alvo selecionado pelo efeito.'));
  });
  if (effect.trigger === 'passive' && (effect.cost.action !== 'free' || effect.cost.resources.length > 0)) diagnostics.push(issue('cost.passive', '$.cost', 'Um efeito passivo não pode exigir custo de ação ou recurso.'));
  if (effect.stacking.policy === 'highest' && effect.operations.some((operation) => operation.op !== 'modifier')) diagnostics.push(issue('stacking.highest-operation', '$.stacking.policy', 'A regra highest só pode acumular modificadores numéricos.'));
}

function validateActorSnapshot(value: unknown, path: string, diagnostics: EffectDslDiagnostic[]): void {
  if (!isRecord(value)) { diagnostics.push(issue('context.actor', path, 'O estado da criatura precisa ser um objeto.')); return; }
  checkObject(value, path, ['level', 'abilities', 'conditions', 'resources'], [], diagnostics);
  if (value['level'] !== undefined && !isIntegerIn(value['level'], 1, 20)) diagnostics.push(issue('context.level', `${path}.level`, 'O nível precisa ser um inteiro entre 1 e 20.'));
  if (value['abilities'] !== undefined) {
    if (!isRecord(value['abilities'])) diagnostics.push(issue('context.abilities', `${path}.abilities`, 'Atributos precisam ser um objeto.'));
    else {
      checkObject(value['abilities'], `${path}.abilities`, ABILITY_NAMES, [], diagnostics);
      Object.entries(value['abilities']).forEach(([ability, score]) => {
        if (!ABILITY_SET.has(ability) || !isIntegerIn(score, 1, 30)) diagnostics.push(issue('context.ability-score', `${path}.abilities.${ability}`, 'O atributo precisa ser conhecido e ter valor inteiro entre 1 e 30.'));
      });
    }
  }
  if (value['conditions'] !== undefined) {
    if (!Array.isArray(value['conditions'])) diagnostics.push(issue('context.conditions', `${path}.conditions`, 'Condições precisam ser uma lista.'));
    else value['conditions'].forEach((condition, index) => {
      if (typeof condition !== 'string' || !CONDITION_SET.has(condition)) diagnostics.push(issue('context.condition', `${path}.conditions[${index}]`, 'Condição não reconhecida pelo motor.'));
    });
  }
  if (value['resources'] !== undefined) {
    if (!isRecord(value['resources'])) diagnostics.push(issue('context.resources', `${path}.resources`, 'Recursos precisam ser um objeto.'));
    else Object.entries(value['resources']).forEach(([resourceId, amount]) => {
      if (!LOCAL_ID.test(resourceId) || !isIntegerIn(amount, 0, 100)) diagnostics.push(issue('context.resource', `${path}.resources.${resourceId}`, 'Recurso precisa de ID local e quantidade inteira entre 0 e 100.'));
    });
  }
}

function collectReferences(value: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!isRecord(node)) return;
    if (typeof node['packageId'] === 'string' && typeof node['recordId'] === 'string') found.push(node);
    Object.values(node).forEach(visit);
  };
  visit(value);
  return found;
}

function inspectSafeJson(value: unknown, path: string, depth: number, state: { nodes: number }, diagnostics: EffectDslDiagnostic[], seen = new Set<object>()): boolean {
  state.nodes += 1;
  if (state.nodes > CONTENT_PACK_EFFECT_DSL_LIMITS.nodes) { diagnostics.push(issue('limit.nodes', path, `A declaração excede ${CONTENT_PACK_EFFECT_DSL_LIMITS.nodes} valores.`)); return false; }
  if (depth > CONTENT_PACK_EFFECT_DSL_LIMITS.depth) { diagnostics.push(issue('limit.depth', path, `A declaração excede ${CONTENT_PACK_EFFECT_DSL_LIMITS.depth} níveis.`)); return false; }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return typeof value !== 'string' || value.length <= 4_000 || !!diagnostics.push(issue('limit.string', path, 'O texto excede 4.000 caracteres.'));
  if (typeof value === 'number') return Number.isFinite(value) || !!diagnostics.push(issue('number.finite', path, 'O número precisa ser finito.'));
  if (typeof value !== 'object') { diagnostics.push(issue('json.not-data', path, 'Funções, símbolos e valores não JSON não são aceitos.')); return false; }
  try {
    if (seen.has(value)) { diagnostics.push(issue('json.cycle', path, 'A declaração não pode conter referências circulares.')); return false; }
    const prototype = Object.getPrototypeOf(value);
    if (Array.isArray(value)) {
      if (prototype !== Array.prototype) { diagnostics.push(issue('json.not-data', path, 'São aceitas somente listas JSON simples.')); return false; }
      if (value.length > 256) { diagnostics.push(issue('limit.array', path, 'Uma lista excede 256 itens.')); return false; }
      seen.add(value);
      for (const key of Reflect.ownKeys(value)) {
        if (typeof key !== 'string' || key !== 'length' && (!/^\d+$/.test(key) || Number(key) >= value.length)) diagnostics.push(issue('json.array-property', path, 'Listas não aceitam propriedades adicionais.'));
      }
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor || !('value' in descriptor)) diagnostics.push(issue('json.accessor', `${path}[${index}]`, 'Campos computados não são aceitos.'));
        else inspectSafeJson(descriptor.value, `${path}[${index}]`, depth + 1, state, diagnostics, seen);
      }
      seen.delete(value);
      return diagnostics.length === 0;
    }
    if (prototype !== Object.prototype && prototype !== null) { diagnostics.push(issue('json.not-data', path, 'São aceitos somente objetos JSON simples.')); return false; }
    seen.add(value);
    const keys = Reflect.ownKeys(value);
    if (keys.length > 64) diagnostics.push(issue('limit.properties', path, 'Um objeto excede 64 propriedades.'));
    for (const key of keys) {
      if (typeof key !== 'string') { diagnostics.push(issue('json.symbol-key', path, 'Chaves Symbol não fazem parte de JSON.')); continue; }
      if (['__proto__', 'prototype', 'constructor'].includes(key)) diagnostics.push(issue('json.dangerous-key', `${path}.${key}`, 'Chave reservada não permitida.'));
      if (['eval', 'javascript', 'script', 'scriptcode', 'sourcecode', 'code', 'function', 'functionbody'].includes(key.toLowerCase().replace(/[-_]/g, ''))) diagnostics.push(issue('json.executable-key', `${path}.${key}`, 'Código e scripts arbitrários não fazem parte da DSL.'));
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !('value' in descriptor)) diagnostics.push(issue('json.accessor', `${path}.${key}`, 'Campos computados ou getters não são aceitos.'));
      else inspectSafeJson(descriptor.value, `${path}.${key}`, depth + 1, state, diagnostics, seen);
    }
    seen.delete(value);
    return diagnostics.length === 0;
  } catch {
    diagnostics.push(issue('json.unreadable', path, 'O valor contém propriedades que não podem ser inspecionadas como JSON.'));
    return false;
  }
}

function checkObject(value: Record<string, unknown>, path: string, allowed: readonly string[], required: readonly string[], diagnostics: EffectDslDiagnostic[]): void {
  for (const key of required) if (!Object.prototype.hasOwnProperty.call(value, key)) diagnostics.push(issue('field.required', `${path}.${key}`, 'Campo obrigatório ausente.'));
  for (const key of Object.keys(value)) if (!allowed.includes(key)) diagnostics.push(issue('field.unknown', `${path}.${key}`, 'Campo desconhecido. Remova-o ou use uma versão compatível da DSL.'));
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function isIntegerIn(value: unknown, minimum: number, maximum: number): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum; }
function contextKey(target: EffectTarget): 'self' | 'chosenCreature' | 'attackedCreature' { return target === 'self' ? 'self' : target === 'chosen-creature' ? 'chosenCreature' : 'attackedCreature'; }
function issue(code: string, path: string, message: string): EffectDslDiagnostic { return { code, path, message }; }
function dedupe(diagnostics: EffectDslDiagnostic[]): EffectDslDiagnostic[] { return [...new Map(diagnostics.map((item) => [`${item.code}|${item.path}|${item.message}`, item])).values()]; }
