import { CharacterSheetCheck, buildCharacterSheetCheckRequest } from '../characters/character-sheet';
import { CharacterCatalogIndex, CharacterRecord, getCharacterLevel } from '../characters/character';
import { AdventureRuntimeState, resolveRuntimeCheck } from '../adventure/runtime';
import { RandomSource } from '../dice/dice-engine';
import { effectiveAbilityScore } from '../rules/abilities';
import { activeConditions } from '../rules/conditions';
import { CircumstantialModifier, CheckResolution, D20TestRequest, resolveD20Test } from '../rules/checks';
import { ContentPackAddress, ContentPackCategory, CONTENT_PACK_CATEGORIES, isContentPackId, isContentPackSemVer } from './content-pack-schema';
import {
  ContentPackEffectDsl, EffectActorSnapshot, EffectPreconditionSnapshot,
  evaluateEffectPreconditions, validateContentPackEffectDsl,
} from './content-pack-effects';

export const CONTENT_PACK_EFFECT_RUNTIME_FORMAT = 'amandoka-magicka.content-pack-effect-runtime' as const;
export const CONTENT_PACK_EFFECT_RUNTIME_VERSION = 1 as const;
export const CONTENT_PACK_EFFECT_RUNTIME_LIMITS = Object.freeze({ activeEffects: 256, commands: 1024 } as const);

export interface EffectRuntimeOwner { kind: 'character' | 'campaign'; id: string; }
export interface EffectRuntimeSource {
  packageId: string;
  packageVersion: string;
  category: ContentPackAddress['category'];
  recordId: string;
  recordRevision: number;
  effectId: string;
}
export interface EffectRuntimeDefinition { source: EffectRuntimeSource; recordName: string; effect: ContentPackEffectDsl; }
export interface EffectRuntimeClock { actorTurns: Readonly<Record<string, number>>; elapsedMinutes: number; }
export type EffectRuntimeExpiry =
  | { kind: 'turn'; actorId: string; turn: number }
  | { kind: 'time'; minute: number }
  | { kind: 'rest'; rest: 'short' | 'long' }
  | { kind: 'instant' }
  | { kind: 'indefinite' };

export interface ActiveContentPackEffect {
  applicationId: string;
  actorId: string;
  source: EffectRuntimeSource;
  recordName: string;
  effect: ContentPackEffectDsl;
  appliedAt: { turn: number; elapsedMinutes: number };
  expires: EffectRuntimeExpiry;
}

export interface ContentPackEffectRuntimeCommand {
  commandId: string;
  signature: string;
  kind: 'apply' | 'remove' | 'advance' | 'rest' | 'd20-test';
  applicationId?: string;
  resolution?: CheckResolution;
  expiredApplicationIds?: string[];
}

export interface ContentPackEffectRuntimeState {
  format: typeof CONTENT_PACK_EFFECT_RUNTIME_FORMAT;
  schemaVersion: typeof CONTENT_PACK_EFFECT_RUNTIME_VERSION;
  owner: EffectRuntimeOwner;
  clock: { actorTurns: Record<string, number>; elapsedMinutes: number };
  activeEffects: ActiveContentPackEffect[];
  commands: ContentPackEffectRuntimeCommand[];
}

export interface EffectRuntimeDiagnostic { code: string; message: string; remedy: string; source?: EffectRuntimeSource; }
export interface EffectCapabilityResult { mechanicallyExecutable: boolean; diagnostics: EffectRuntimeDiagnostic[]; }
export interface EffectRuntimeTransition<T> {
  state: ContentPackEffectRuntimeState;
  result: T;
  replayed: boolean;
  diagnostics: EffectRuntimeDiagnostic[];
}

export interface AdventureEffectRuntimeTransition extends EffectRuntimeTransition<CheckResolution> {
  adventureState: AdventureRuntimeState;
}

export class ContentPackEffectRuntimeError extends Error {
  constructor(message: string, readonly code: string) { super(message); this.name = 'ContentPackEffectRuntimeError'; }
}

/** A runtime sidecar starts empty and never changes a v1 character or campaign document. */
export function createContentPackEffectRuntimeState(owner: EffectRuntimeOwner): ContentPackEffectRuntimeState {
  validateOwner(owner);
  return { format: CONTENT_PACK_EFFECT_RUNTIME_FORMAT, schemaVersion: CONTENT_PACK_EFFECT_RUNTIME_VERSION,
    owner: { ...owner }, clock: { actorTurns: {}, elapsedMinutes: 0 }, activeEffects: [], commands: [] };
}

export function validateContentPackEffectRuntimeState(value: unknown): ContentPackEffectRuntimeState {
  if (!isRecord(value) || value['format'] !== CONTENT_PACK_EFFECT_RUNTIME_FORMAT
    || value['schemaVersion'] !== CONTENT_PACK_EFFECT_RUNTIME_VERSION || !isRecord(value['owner'])
    || !isRecord(value['clock']) || !Array.isArray(value['activeEffects']) || !Array.isArray(value['commands'])
    || !isRecord(value['clock']['actorTurns']) || !isSafeInteger(value['clock']['elapsedMinutes'])
    || value['clock']['elapsedMinutes'] < 0 || value['activeEffects'].length > CONTENT_PACK_EFFECT_RUNTIME_LIMITS.activeEffects
    || value['commands'].length > CONTENT_PACK_EFFECT_RUNTIME_LIMITS.commands) {
    throw new ContentPackEffectRuntimeError('O estado persistido de efeitos está inválido ou incompatível e foi preservado.', 'runtime.state-invalid');
  }
  const owner = value['owner'];
  try { validateOwner({ kind: owner['kind'] as EffectRuntimeOwner['kind'], id: owner['id'] as string }); }
  catch { throw new ContentPackEffectRuntimeError('O proprietário do estado de efeitos não é válido.', 'runtime.owner-invalid'); }
  for (const [actorId, turn] of Object.entries(value['clock']['actorTurns'])) {
    if (!validTextId(actorId) || !isSafeInteger(turn) || turn < 0) {
      throw new ContentPackEffectRuntimeError('O relógio de turnos persistido é inválido.', 'runtime.clock-invalid');
    }
  }
  const state = value as unknown as ContentPackEffectRuntimeState;
  const applicationIds = new Set<string>();
  for (const item of state.activeEffects) {
    if (!isRecord(item) || !validTextId(item['applicationId']) || applicationIds.has(item['applicationId'] as string)
      || !validTextId(item['actorId']) || !isRecord(item['source']) || !isRecord(item['appliedAt']) || !isRecord(item['expires'])) {
      throw new ContentPackEffectRuntimeError('Há uma aplicação de efeito inválida ou duplicada.', 'runtime.application-invalid');
    }
    applicationIds.add(item['applicationId'] as string);
    validateSource(item['source'] as unknown as EffectRuntimeSource);
    if (!isSafeInteger(item['appliedAt']['turn']) || item['appliedAt']['turn'] < 0
      || !isSafeInteger(item['appliedAt']['elapsedMinutes']) || item['appliedAt']['elapsedMinutes'] < 0) {
      throw new ContentPackEffectRuntimeError('A origem temporal de uma aplicação é inválida.', 'runtime.application-clock-invalid');
    }
    const checked = validateContentPackEffectDsl(item['effect']);
    if (!checked.valid || checked.effect?.id !== item['source']['effectId']
      || !assessContentPackEffectCapability(item['effect']).mechanicallyExecutable) {
      throw new ContentPackEffectRuntimeError('Uma aplicação persistida não corresponde à DSL executável.', 'runtime.application-effect-invalid');
    }
    if (typeof item['recordName'] !== 'string' || item['recordName'].length < 1 || item['recordName'].length > 120) {
      throw new ContentPackEffectRuntimeError('O nome de origem de uma aplicação é inválido.', 'runtime.application-source-invalid');
    }
    validateExpiry(item['expires'] as unknown as EffectRuntimeExpiry);
  }
  const commandIds = new Set<string>();
  for (const command of state.commands) {
    if (!isRecord(command) || !validTextId(command['commandId']) || commandIds.has(command['commandId'] as string)
      || typeof command['signature'] !== 'string' || !command['signature'].length
      || !['apply', 'remove', 'advance', 'rest', 'd20-test'].includes(String(command['kind']))) {
      throw new ContentPackEffectRuntimeError('O histórico de comandos do runtime é inválido ou duplicado.', 'runtime.command-invalid');
    }
    commandIds.add(command['commandId'] as string);
    if (command['resolution'] !== undefined && !isCheckResolution(command['resolution'])) {
      throw new ContentPackEffectRuntimeError('Um resultado de teste persistido é inválido.', 'runtime.command-result-invalid');
    }
    if (command['expiredApplicationIds'] !== undefined
      && (!Array.isArray(command['expiredApplicationIds']) || !command['expiredApplicationIds'].every(validTextId))) {
      throw new ContentPackEffectRuntimeError('O histórico contém expirações inválidas.', 'runtime.command-result-invalid');
    }
  }
  return clone(state);
}

/** Closed capability adapter: only the existing d20 circumstantial-modifier consumer is executable. */
export function assessContentPackEffectCapability(input: unknown, source?: EffectRuntimeSource): EffectCapabilityResult {
  const diagnostics: EffectRuntimeDiagnostic[] = [];
  const checked = validateContentPackEffectDsl(input);
  if (!checked.valid || !checked.effect) {
    checked.diagnostics.forEach((item) => diagnostics.push({ code: item.code, message: item.message,
      remedy: `Corrija ${item.path} conforme a DSL V1 e valide novamente.`, ...(source ? { source } : {}) }));
    return { mechanicallyExecutable: false, diagnostics };
  }
  const effect = checked.effect;
  if (!['passive', 'd20-test'].includes(effect.trigger)) diagnostics.push(capabilityIssue('capability.trigger',
    `O gatilho ${effect.trigger} ainda não possui um consumidor Homebrew ligado ao runtime.`, source));
  if (effect.target !== 'self') diagnostics.push(capabilityIssue('capability.target',
    `O alvo ${effect.target} ainda não pode ser resolvido com segurança pelo consumidor de teste da ficha.`, source));
  if (effect.cost.action !== 'free') diagnostics.push(capabilityIssue('capability.action-cost',
    `O custo de ação ${effect.cost.action} não é consumido pelo motor de testes atual.`, source));
  if (effect.cost.resources.length) diagnostics.push(capabilityIssue('capability.resource-cost',
    'Custos de recursos Homebrew não são debitados por um consumidor genérico; o efeito permanece bloqueado.', source));
  if (effect.stacking.policy === 'highest') diagnostics.push(capabilityIssue('capability.stacking-group',
    'A DSL V1 não declara um grupo de comparação entre origens para stacking highest; não há escolha determinística entre efeitos distintos.', source));
  effect.preconditions.forEach((condition) => {
    if (condition.kind === 'test-outcome') diagnostics.push(capabilityIssue('capability.precondition-order',
      'A pré-condição test-outcome depende do resultado que o modificador ainda irá alterar; o efeito permanece bloqueado.', source));
  });
  effect.operations.forEach((operation, index) => {
    if (operation.op !== 'modifier') diagnostics.push(capabilityIssue('capability.operation',
      `A operação ${operation.op} em operations[${index}] não possui consumidor genérico implementado.`, source));
    else if (operation.target !== 'test-roll') diagnostics.push(capabilityIssue('capability.modifier-target',
      `O modificador ${operation.target} não possui adaptador de efeito Homebrew implementado.`, source));
  });
  return { mechanicallyExecutable: diagnostics.length === 0, diagnostics };
}

export function activateContentPackEffect(stateInput: ContentPackEffectRuntimeState, definition: EffectRuntimeDefinition,
  applicationId: string, actorId: string, clock: EffectRuntimeClock): EffectRuntimeTransition<ActiveContentPackEffect | null> {
  const state = validateContentPackEffectRuntimeState(stateInput);
  validateCommandId(applicationId); validateActorId(actorId); validateClock(clock);
  validateSource(definition.source);
  if (definition.effect.id !== definition.source.effectId) throw new ContentPackEffectRuntimeError('A origem e o ID da declaração divergem.', 'runtime.source-effect-mismatch');
  const capability = assessContentPackEffectCapability(definition.effect, definition.source);
  if (!capability.mechanicallyExecutable) throw new ContentPackEffectRuntimeError(capability.diagnostics.map(({ message }) => message).join(' '), 'runtime.capability-blocked');
  const signature = signatureOf({ kind: 'apply', source: definition.source, actorId, clock, effect: definition.effect });
  const previous = findCommand(state, applicationId, signature);
  if (previous) return { state, result: state.activeEffects.find((item) => item.applicationId === previous.applicationId) ?? null,
    replayed: true, diagnostics: [] };
  ensureCommandCapacity(state);
  const currentClock = advanceClock(state.clock, clock);
  const notExpired = state.activeEffects.filter((item) => !isExpired(item, clock));
  const group = notExpired.filter((item) => sourceKey(item.source) === sourceKey(definition.source));
  if (group.some((item) => stableJson(item.effect) !== stableJson(definition.effect))) throw new ContentPackEffectRuntimeError(
    'A mesma origem versionada foi reapresentada com outra declaração; a aplicação existente foi preservada.', 'runtime.source-version-conflict');
  const policy = definition.effect.stacking.policy;
  let activeEffects = notExpired.filter((item) => sourceKey(item.source) !== sourceKey(definition.source));
  let applicationIdToReturn = applicationId;
  if (policy === 'independent') {
    if (group.length >= definition.effect.stacking.maxStacks) throw new ContentPackEffectRuntimeError(
      `O efeito atingiu o limite de ${definition.effect.stacking.maxStacks} acúmulos independentes.`, 'runtime.stack-limit');
    activeEffects = notExpired;
  } else if (policy === 'refresh' && group.length) {
    applicationIdToReturn = group[0].applicationId;
  } else if (policy === 'highest' && group.length && strength(definition.effect) <= strength(group[0].effect)) {
    activeEffects = notExpired;
  }
  if (activeEffects.length >= CONTENT_PACK_EFFECT_RUNTIME_LIMITS.activeEffects) throw new ContentPackEffectRuntimeError(
    'O limite de aplicações Homebrew ativas foi alcançado.', 'runtime.active-limit');
  const turn = clock.actorTurns[actorId] ?? 0;
  const application: ActiveContentPackEffect = {
    applicationId: applicationIdToReturn, actorId, source: { ...definition.source }, recordName: definition.recordName,
    effect: clone(definition.effect), appliedAt: { turn, elapsedMinutes: clock.elapsedMinutes },
    expires: expiryFor(definition.effect, actorId, clock),
  };
  if (policy === 'highest' && group.length && strength(application.effect) <= strength(group[0].effect)) {
    activeEffects = notExpired;
  } else {
    activeEffects.push(application);
  }
  const next = withCommand({ ...state, clock: currentClock, activeEffects }, {
    commandId: applicationId, signature, kind: 'apply', applicationId: activeEffects.includes(application) ? application.applicationId : group[0].applicationId,
  });
  return { state: next, result: activeEffects.includes(application) ? application : group[0] ?? null, replayed: false, diagnostics: [] };
}

export function removeContentPackEffect(stateInput: ContentPackEffectRuntimeState, applicationId: string,
  commandId: string): EffectRuntimeTransition<{ removed: boolean }> {
  const state = validateContentPackEffectRuntimeState(stateInput);
  validateApplicationId(applicationId); validateCommandId(commandId);
  const signature = signatureOf({ kind: 'remove', applicationId });
  if (findCommand(state, commandId, signature)) return { state, result: { removed: false }, replayed: true, diagnostics: [] };
  ensureCommandCapacity(state);
  const activeEffects = state.activeEffects.filter((item) => item.applicationId !== applicationId);
  const removed = activeEffects.length !== state.activeEffects.length;
  return { state: withCommand({ ...state, activeEffects }, { commandId, signature, kind: 'remove', applicationId }),
    result: { removed }, replayed: false, diagnostics: [] };
}

export function advanceContentPackEffectClock(stateInput: ContentPackEffectRuntimeState, clock: EffectRuntimeClock,
  commandId: string): EffectRuntimeTransition<{ expiredApplicationIds: string[] }> {
  const state = validateContentPackEffectRuntimeState(stateInput);
  validateClock(clock); validateCommandId(commandId);
  const signature = signatureOf({ kind: 'advance', clock });
  const replay = findCommand(state, commandId, signature);
  if (replay) return { state, result: { expiredApplicationIds: [...(replay.expiredApplicationIds ?? [])] }, replayed: true, diagnostics: [] };
  ensureCommandCapacity(state);
  const expiredApplicationIds = state.activeEffects.filter((item) => isExpired(item, clock)).map((item) => item.applicationId);
  const activeEffects = state.activeEffects.filter((item) => !isExpired(item, clock));
  return { state: withCommand({ ...state, clock: advanceClock(state.clock, clock), activeEffects },
    { commandId, signature, kind: 'advance', expiredApplicationIds }), result: { expiredApplicationIds }, replayed: false, diagnostics: [] };
}

export function expireContentPackEffectsOnRest(stateInput: ContentPackEffectRuntimeState, rest: 'short' | 'long',
  commandId: string): EffectRuntimeTransition<{ expiredApplicationIds: string[] }> {
  const state = validateContentPackEffectRuntimeState(stateInput); validateCommandId(commandId);
  const signature = signatureOf({ kind: 'rest', rest });
  const replay = findCommand(state, commandId, signature);
  if (replay) return { state, result: { expiredApplicationIds: [...(replay.expiredApplicationIds ?? [])] }, replayed: true, diagnostics: [] };
  ensureCommandCapacity(state);
  const expiredApplicationIds = state.activeEffects.filter((item) => item.expires.kind === 'rest'
    && (item.expires.rest === 'short' || rest === 'long')).map((item) => item.applicationId);
  const activeEffects = state.activeEffects.filter((item) => !expiredApplicationIds.includes(item.applicationId));
  return { state: withCommand({ ...state, activeEffects }, { commandId, signature, kind: 'rest', expiredApplicationIds }),
    result: { expiredApplicationIds }, replayed: false, diagnostics: [] };
}

/** Applies eligible Homebrew bonuses through the existing pure d20 rules engine. RNG is mandatory. */
export function resolveContentPackEffectD20Test(stateInput: ContentPackEffectRuntimeState, actorId: string,
  request: D20TestRequest, snapshot: EffectPreconditionSnapshot, clock: EffectRuntimeClock,
  commandId: string, random: RandomSource): EffectRuntimeTransition<CheckResolution> {
  const prepared = prepareEffectCheck(stateInput, actorId, request, snapshot, clock, commandId, random);
  if (prepared.replay) return { state: prepared.state, result: clone(prepared.replay.resolution!), replayed: true, diagnostics: [] };
  const resolution = resolveD20Test({ ...prepared.request, random } as D20TestRequest);
  return finishEffectCheck(prepared, resolution);
}

interface PreparedEffectCheck {
  state: ContentPackEffectRuntimeState;
  signature: string;
  commandId: string;
  request: D20TestRequest;
  clock: EffectRuntimeClock;
  advancedClock: ContentPackEffectRuntimeState['clock'];
  activeEffects: ActiveContentPackEffect[];
  expiredApplicationIds: string[];
  consumedApplicationIds: Set<string>;
  diagnostics: EffectRuntimeDiagnostic[];
  replay?: ContentPackEffectRuntimeCommand;
}

function prepareEffectCheck(stateInput: ContentPackEffectRuntimeState, actorId: string, request: D20TestRequest,
  snapshot: EffectPreconditionSnapshot, clock: EffectRuntimeClock, commandId: string, random: RandomSource): PreparedEffectCheck {
  const state = validateContentPackEffectRuntimeState(stateInput);
  validateActorId(actorId); validateClock(clock); validateCommandId(commandId);
  if (typeof random !== 'function') throw new ContentPackEffectRuntimeError('O motor exige uma fonte aleatória explicitamente injetada.', 'runtime.random-required');
  const signature = signatureOf({ kind: 'd20-test', actorId, request: withoutRandom(request), snapshot, clock });
  const replay = findCommand(state, commandId, signature);
  if (replay) {
    if (!replay.resolution) throw new ContentPackEffectRuntimeError('O commandId já existe sem resultado de teste reproduzível.', 'runtime.command-result-invalid');
    return { state, signature, commandId, request, clock, advancedClock: state.clock, activeEffects: state.activeEffects, expiredApplicationIds: [],
      consumedApplicationIds: new Set(), diagnostics: [], replay };
  }
  ensureCommandCapacity(state);
  const advancedClock = advanceClock(state.clock, clock);
  const expired = state.activeEffects.filter((item) => isExpired(item, clock));
  const activeEffects = state.activeEffects.filter((item) => !isExpired(item, clock));
  const modifiers: CircumstantialModifier[] = [];
  const diagnostics: EffectRuntimeDiagnostic[] = [];
  const bySource = new Map<string, ActiveContentPackEffect[]>();
  for (const application of activeEffects) {
    if (application.actorId !== actorId) continue;
    const checks = evaluateEffectPreconditions(application.effect, snapshot);
    if (!checks.matched) {
      checks.diagnostics.forEach((item) => diagnostics.push({ code: item.code, message: item.message,
        remedy: 'Revise o snapshot real do ator antes de aplicar este efeito.', source: application.source }));
      continue;
    }
    const group = bySource.get(sourceKey(application.source)) ?? [];
    group.push(application);
    bySource.set(sourceKey(application.source), group);
  }
  const consumedApplicationIds = new Set<string>();
  for (const group of bySource.values()) {
    const policy = group[0].effect.stacking.policy;
    const eligible = policy === 'highest' ? [group.reduce((best, item) => strength(item.effect) > strength(best.effect) ? item : best)] : group;
    for (const application of eligible) {
      for (const [index, operation] of application.effect.operations.entries()) {
        if (operation.op !== 'modifier' || operation.target !== 'test-roll') continue;
        modifiers.push({ id: `${application.applicationId}:${index}`, name: `${application.recordName}: ${application.effect.id}`, amount: operation.amount });
      }
      if (application.expires.kind === 'instant') consumedApplicationIds.add(application.applicationId);
    }
  }
  const effectiveRequest: D20TestRequest = { ...request,
    circumstantialModifiers: [...(request.circumstantialModifiers ?? []), ...modifiers] } as D20TestRequest;
  return { state, signature, commandId, request: effectiveRequest, clock, advancedClock, activeEffects,
    expiredApplicationIds: expired.map((item) => item.applicationId), consumedApplicationIds, diagnostics };
}

function finishEffectCheck(prepared: PreparedEffectCheck, resolution: CheckResolution): EffectRuntimeTransition<CheckResolution> {
  const expiredApplicationIds = [...prepared.expiredApplicationIds, ...prepared.consumedApplicationIds];
  const next = withCommand({ ...prepared.state, clock: prepared.advancedClock,
    activeEffects: prepared.activeEffects.filter((item) => !prepared.consumedApplicationIds.has(item.applicationId)) }, {
    commandId: prepared.commandId, signature: prepared.signature, kind: 'd20-test', resolution: clone(resolution), expiredApplicationIds,
  });
  return { state: next, result: resolution, replayed: false, diagnostics: prepared.diagnostics };
}

/** Character adapter joins the Homebrew modifiers with the existing character-sheet projection and rules engine. */
export function resolveCharacterCheckWithContentPackEffects(state: ContentPackEffectRuntimeState,
  character: CharacterRecord, index: CharacterCatalogIndex, action: CharacterSheetCheck,
  snapshot: EffectPreconditionSnapshot, clock: EffectRuntimeClock, commandId: string, random: RandomSource): EffectRuntimeTransition<CheckResolution> {
  if (state.owner.kind !== 'character' || state.owner.id !== character.id) throw new ContentPackEffectRuntimeError(
    'O runtime de efeitos não pertence a este personagem.', 'runtime.owner-mismatch');
  const request = characterCheckAsD20Request(character, index, action);
  return resolveContentPackEffectD20Test(state, character.id, request, snapshot, clock, commandId, random);
}

/** Adventure adapter feeds the same modifiers to the existing campaign runtime command/replay engine. */
export function resolveAdventureCheckWithContentPackEffects(state: ContentPackEffectRuntimeState, adventureState: AdventureRuntimeState,
  actorId: string, request: D20TestRequest, snapshot: EffectPreconditionSnapshot, clock: EffectRuntimeClock,
  commandId: string, random: RandomSource): AdventureEffectRuntimeTransition {
  if (state.owner.kind !== 'campaign' || state.owner.id !== adventureState.adventureId) throw new ContentPackEffectRuntimeError(
    'O runtime de efeitos não pertence a uma campanha.', 'runtime.owner-mismatch');
  const prepared = prepareEffectCheck(state, actorId, request, snapshot, clock, commandId, random);
  if (prepared.replay) return { state: prepared.state, result: clone(prepared.replay.resolution!), replayed: true,
    diagnostics: [], adventureState };
  const runtime = resolveRuntimeCheck(adventureState, actorId, prepared.request, commandId, random);
  return { ...finishEffectCheck(prepared, runtime.result), adventureState: runtime.state };
}

export function adventureEffectSnapshot(state: AdventureRuntimeState, actorId: string): EffectPreconditionSnapshot {
  const actor = state.actors[actorId];
  if (!actor) throw new ContentPackEffectRuntimeError('O ator não existe no runtime da aventura.', 'runtime.actor-missing');
  return { self: { conditions: [...activeConditions(actor.conditions)] } };
}

export function characterEffectSnapshot(character: CharacterRecord): EffectPreconditionSnapshot {
  const self: EffectActorSnapshot = {
    level: getCharacterLevel(character),
    ...(character.abilities ? { abilities: Object.fromEntries(Object.entries(character.abilities)
      .map(([ability, score]) => [ability, effectiveAbilityScore(score)])) as EffectActorSnapshot['abilities'] } : {}),
    conditions: [...activeConditions(character.conditions)],
    resources: Object.fromEntries(character.resources.filter((resource) => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(resource.id)
      && Number.isInteger(resource.current) && resource.current >= 0 && resource.current <= 100)
      .map((resource) => [resource.id, resource.current])),
  };
  return { self };
}

export function contentPackEffectSourceKey(source: EffectRuntimeSource): string { return sourceKey(source); }

function characterCheckAsD20Request(character: CharacterRecord, index: CharacterCatalogIndex, action: CharacterSheetCheck): D20TestRequest {
  try { return buildCharacterSheetCheckRequest(character, index, action); }
  catch (error) { throw new ContentPackEffectRuntimeError(error instanceof Error ? error.message
    : 'A ficha não tem atributos e bônus suficientes para o teste.', 'runtime.character-incomplete'); }
}

function expiryFor(effect: ContentPackEffectDsl, actorId: string, clock: EffectRuntimeClock): EffectRuntimeExpiry {
  const turn = clock.actorTurns[actorId] ?? 0;
  switch (effect.duration.kind) {
    case 'instant': return { kind: 'instant' };
    case 'indefinite': return { kind: 'indefinite' };
    case 'turns': return { kind: 'turn', actorId, turn: turn + effect.duration.value };
    case 'minutes': return { kind: 'time', minute: clock.elapsedMinutes + effect.duration.value };
    case 'hours': return { kind: 'time', minute: clock.elapsedMinutes + effect.duration.value * 60 };
    case 'until-rest': return { kind: 'rest', rest: effect.duration.rest };
  }
}

function isExpired(application: ActiveContentPackEffect, clock: EffectRuntimeClock): boolean {
  const expiry = application.expires;
  return expiry.kind === 'turn' ? (clock.actorTurns[expiry.actorId] ?? 0) >= expiry.turn
    : expiry.kind === 'time' ? clock.elapsedMinutes >= expiry.minute
      : expiry.kind === 'instant' ? false : false;
}

function advanceClock(previous: ContentPackEffectRuntimeState['clock'], next: EffectRuntimeClock): ContentPackEffectRuntimeState['clock'] {
  validateClock(next);
  if (next.elapsedMinutes < previous.elapsedMinutes) throw new ContentPackEffectRuntimeError('O relógio do runtime não pode retroceder.', 'runtime.clock-reversed');
  for (const [actorId, turn] of Object.entries(previous.actorTurns)) {
    if (next.actorTurns[actorId] !== undefined && next.actorTurns[actorId] < turn) throw new ContentPackEffectRuntimeError('O contador de turnos do runtime não pode retroceder.', 'runtime.clock-reversed');
  }
  return { actorTurns: { ...previous.actorTurns, ...next.actorTurns }, elapsedMinutes: next.elapsedMinutes };
}

function validateClock(clock: EffectRuntimeClock): void {
  if (!isRecord(clock) || !isRecord(clock.actorTurns) || !isSafeInteger(clock.elapsedMinutes) || clock.elapsedMinutes < 0
    || Object.entries(clock.actorTurns).some(([actorId, turn]) => !validTextId(actorId) || !isSafeInteger(turn) || turn < 0)) {
    throw new ContentPackEffectRuntimeError('O relógio de turnos/minutos informado é inválido.', 'runtime.clock-invalid');
  }
}

function validateExpiry(value: EffectRuntimeExpiry): void {
  if (!isRecord(value)) throw new ContentPackEffectRuntimeError('A expiração da aplicação é inválida.', 'runtime.expiry-invalid');
  if (value['kind'] === 'turn' && validTextId(value['actorId']) && isSafeInteger(value['turn']) && value['turn'] >= 0) return;
  if (value['kind'] === 'time' && isSafeInteger(value['minute']) && value['minute'] >= 0) return;
  if (value['kind'] === 'rest' && ['short', 'long'].includes(String(value['rest']))) return;
  if (value['kind'] === 'instant' || value['kind'] === 'indefinite') return;
  throw new ContentPackEffectRuntimeError('A expiração da aplicação é inválida.', 'runtime.expiry-invalid');
}

function validateSource(source: EffectRuntimeSource): void {
  if (!isRecord(source) || !isContentPackId(source.packageId) || !isContentPackSemVer(source.packageVersion)
    || !CONTENT_PACK_CATEGORIES.includes(source.category as ContentPackCategory) || !validTextId(source.recordId) || !isSafeInteger(source.recordRevision)
    || source.recordRevision < 1 || !validTextId(source.effectId)
    || !hasExactKeys(source as unknown as Record<string, unknown>, ['packageId', 'packageVersion', 'category', 'recordId', 'recordRevision', 'effectId'])) {
    throw new ContentPackEffectRuntimeError('O endereço versionado de origem do efeito é inválido.', 'runtime.source-invalid');
  }
}

function validateOwner(owner: EffectRuntimeOwner): void {
  if (!owner || !['character', 'campaign'].includes(owner.kind) || !validTextId(owner.id)) {
    throw new ContentPackEffectRuntimeError('O proprietário do runtime de efeitos é inválido.', 'runtime.owner-invalid');
  }
}

function validateActorId(id: string): void { if (!validTextId(id)) throw new ContentPackEffectRuntimeError('Identificador de ator inválido.', 'runtime.actor-invalid'); }
function validateCommandId(id: string): void { if (!validTextId(id)) throw new ContentPackEffectRuntimeError('Identificador de comando inválido.', 'runtime.command-id-invalid'); }
function validateApplicationId(id: string): void { if (!validTextId(id)) throw new ContentPackEffectRuntimeError('Identificador de aplicação inválido.', 'runtime.application-id-invalid'); }
function validTextId(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f]/.test(value); }
function isSafeInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value); }
function isRecord(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function clone<T>(value: T): T { return structuredClone(value); }

function sourceKey(source: EffectRuntimeSource): string {
  return [source.packageId, source.packageVersion, source.category, source.recordId, source.recordRevision, source.effectId].join('\u0000');
}

function strength(effect: ContentPackEffectDsl): number {
  return effect.operations.reduce((sum, operation) => operation.op === 'modifier' && operation.target === 'test-roll' ? sum + operation.amount : sum, 0);
}

function capabilityIssue(code: string, message: string, source?: EffectRuntimeSource): EffectRuntimeDiagnostic {
  return { code, message, remedy: 'Mantenha o efeito inativo até que um consumidor tipado cubra essa capacidade.', ...(source ? { source } : {}) };
}

function signatureOf(value: unknown): string { return stableJson(value); }

function stableJson(value: unknown, seen = new Set<object>(), depth = 0): string {
  if (depth > 16) throw new ContentPackEffectRuntimeError('O contexto do comando excede a profundidade permitida.', 'runtime.command-data-invalid');
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new ContentPackEffectRuntimeError('O comando contém número não finito.', 'runtime.command-data-invalid');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw new ContentPackEffectRuntimeError('O comando contém uma referência circular.', 'runtime.command-data-invalid');
    seen.add(value); const result = `[${value.map((item) => stableJson(item, seen, depth + 1)).join(',')}]`; seen.delete(value); return result;
  }
  if (isRecord(value)) {
    if (seen.has(value)) throw new ContentPackEffectRuntimeError('O comando contém uma referência circular.', 'runtime.command-data-invalid');
    seen.add(value);
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    const result = `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(value[key], seen, depth + 1)}`).join(',')}}`;
    seen.delete(value); return result;
  }
  throw new ContentPackEffectRuntimeError('Um comando contém valores fora do contrato de dados JSON.', 'runtime.command-data-invalid');
}

function withoutRandom(request: D20TestRequest): unknown {
  const { random: _random, ...data } = request as D20TestRequest & { random?: RandomSource };
  return data;
}

function findCommand(state: ContentPackEffectRuntimeState, commandId: string, signature: string): ContentPackEffectRuntimeCommand | undefined {
  const existing = state.commands.find((item) => item.commandId === commandId);
  if (!existing) return undefined;
  if (existing.signature !== signature) throw new ContentPackEffectRuntimeError(
    'O commandId já foi usado com dados diferentes; nenhum efeito foi aplicado novamente.', 'runtime.command-id-conflict');
  return existing;
}

function ensureCommandCapacity(state: ContentPackEffectRuntimeState): void {
  if (state.commands.length >= CONTENT_PACK_EFFECT_RUNTIME_LIMITS.commands) throw new ContentPackEffectRuntimeError(
    'O histórico idempotente atingiu o limite seguro; os comandos anteriores foram preservados.', 'runtime.command-limit');
}

function withCommand(state: ContentPackEffectRuntimeState, command: ContentPackEffectRuntimeCommand): ContentPackEffectRuntimeState {
  return { ...state, commands: [...state.commands, clone(command)] };
}

function isCheckResolution(value: unknown): value is CheckResolution {
  if (!isRecord(value) || !['ability', 'skill', 'tool', 'saving-throw'].includes(String(value['type']))
    || !['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].includes(String(value['ability']))
    || !Array.isArray(value['modifiers']) || !value['modifiers'].every((item) => isRecord(item)
      && ['ability', 'proficiency', 'circumstantial'].includes(String(item['kind'])) && isSafeInteger(item['amount'])
      && Array.isArray(item['sources']) && item['sources'].every(validSourceSummary))
    || !isRecord(value['dice']) || !['normal', 'advantage', 'disadvantage'].includes(String(value['dice']['mode']))
    || !validFaces(value['dice']['rolls']) || !validFaces(value['dice']['finalRolls'])
    || !Array.isArray(value['dice']['rerolls']) || !isSafeInteger(value['dice']['used'])
    || value['dice']['used'] < 1 || value['dice']['used'] > 20
    || !(value['dice']['naturalResult'] === null || value['dice']['naturalResult'] === 1 || value['dice']['naturalResult'] === 20)
    || !isRecord(value['difficultyClass']) || !isSafeInteger(value['difficultyClass']['value'])
    || value['difficultyClass']['value'] < 1 || value['difficultyClass']['value'] > 40 || typeof value['difficultyClass']['label'] !== 'string'
    || typeof value['difficultyClass']['category'] !== 'string' || !isSafeInteger(value['total']) || typeof value['success'] !== 'boolean'
    || !isSafeInteger(value['margin']) || !Array.isArray(value['advantageSources']) || !value['advantageSources'].every(validSourceSummary)
    || !Array.isArray(value['disadvantageSources']) || !value['disadvantageSources'].every(validSourceSummary)
    || typeof value['heroicInspirationSpent'] !== 'boolean' || !Array.isArray(value['automaticFailureSources'])
    || !value['automaticFailureSources'].every(validSourceSummary) || !Array.isArray(value['fatalConditionSources'])
    || !value['fatalConditionSources'].every(validSourceSummary)) return false;
  if (value['skill'] !== undefined && typeof value['skill'] !== 'string') return false;
  if (value['tool'] !== undefined && typeof value['tool'] !== 'string') return false;
  return true;
}

function validFaces(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 2 && value.every((face) => isSafeInteger(face) && face >= 1 && face <= 20);
}

function validSourceSummary(value: unknown): value is { id: string; name: string } {
  return isRecord(value) && validTextId(value['id']) && typeof value['name'] === 'string' && value['name'].length > 0 && value['name'].length <= 160;
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  return Object.keys(value).length === expected.length && expected.every((key) => Object.hasOwn(value, key));
}
