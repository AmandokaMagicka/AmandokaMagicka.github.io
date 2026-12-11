import { BoardMovementPath, resolveBoardMovement } from './movement';
import { AdventureBoardScene, isAdventureBoardSceneValid } from './board';
import { RandomSource } from '../dice/dice-engine';
import { D20TestRequest, CheckResolution, resolveD20Test } from '../rules/checks';
import { ConditionApplication, ConditionState, activeConditions, applyCondition, deriveConditionMovementEffects, effectiveConditionImmunities, expireConditions, removeConditionSource, validateConditionState } from '../rules/conditions';
import { DamageApplication, DamageType, HitPointTrack, validateHitPointTrack } from '../rules/hit-points-armor';
import { RestRequest, RestResult, RestState, createRestState, performRest } from '../rules/rests';
import { DamageDefenseProfile, applyDamageWithDefenses } from '../rules/hit-points-armor';
import { CharacterInventoryItem, CharacterSpell } from '../characters/character';
import { applySpecialSpellResourceState } from '../characters/special-spells';
import { ProficiencyGrant } from '../rules/proficiencies';
import { AdventureCombatState, validateCombatState } from './combat-state';
import { hasClearBoardLineOfSight, measureBoardReach } from './movement';
import { AdventureDialogueProgress, AdventureDialogueDefinition, chooseAdventureDialogueOption,
  closeAdventureDialogue, createAdventureDialogueProgress, findAdventureDialogue, inspectAdventureDialogues, isDialogueNpcInScene,
  openAdventureDialogue, validateAdventureDialogueProgress } from './dialogue';
import { AdventureExplorationState, AdventureInteractionEvent, validateAdventureExplorationState } from './exploration';
import { AdventureInvestigationProgress, InvestigationCategory, InvestigationCheckDefinition, InvestigationEvidenceSource,
  InvestigationHypotheses, availableInvestigationHypotheses, checkDefinitionForTarget, cluesForDialogueFlag,
  cluesForExplorationAction, cluesForInvestigationCheck, createAdventureInvestigationProgress, recordInvestigationEvidence,
  resolveInvestigationDeduction, validateAdventureInvestigationProgress } from './investigation';
import { AbilityScoreSet } from '../rules/abilities';
import { isBoardObjectAccessible, measureBoardObjectReach } from './exploration';
import { AdventureCampaignSignal, AdventureCampaignState, applyAdventureCampaignSignal, createAdventureCampaignState, validateAdventureCampaignState } from './adventure-campaign';

/** Per-actor state owned by an adventure session and ready for later campaign serialization. */
export interface AdventureRuntimeActor {
  id: string;
  conditions: ConditionState;
  hitPoints?: HitPointTrack;
  /** The runtime snapshot is authoritative during an encounter; it is reconciled to the character on each accepted action. */
  inventory?: CharacterInventoryItem[];
  /** Persisted spell choices are copied into the adventure runtime for validated casting. */
  spellSelections?: CharacterSpell[];
  proficiencyGrants?: ProficiencyGrant[];
  proficiencyBonus?: number;
  concentration?: { spellId: string; source: { id: string; name: string }; targetId: string; expiresAtMinute: number };
  restProfile?: Omit<RestState, 'conditions' | 'hitPoints'>;
}

export type AdventureRuntimeEventKind = 'condition-applied' | 'condition-removed' | 'turn-advanced' | 'time-advanced'
  | 'world-event' | 'test-resolved' | 'movement-resolved' | 'damage-applied' | 'rest-resolved'
  | 'combat-started' | 'combat-action' | 'combat-turn' | 'dialogue-started' | 'dialogue-choice' | 'dialogue-closed'
  | 'investigation-check' | 'investigation-evidence' | 'investigation-deduction';
export interface AdventureRuntimeEvent {
  commandId: string;
  signature: string;
  kind: AdventureRuntimeEventKind;
  actorId?: string;
  occurredAtMinute: number;
  sources: Array<{ id: string; name: string }>;
  details: Record<string, unknown>;
}
export interface AdventureRuntimeState {
  schemaVersion: 1;
  adventureId: string;
  elapsedMinutes: number;
  scene: AdventureBoardScene;
  actors: Record<string, AdventureRuntimeActor>;
  turnNumbers: Record<string, number>;
  events: AdventureRuntimeEvent[];
  dialogue: AdventureDialogueProgress;
  investigation: AdventureInvestigationProgress;
  campaign?: AdventureCampaignState;
  combat?: AdventureCombatState;
}
export interface RuntimeCommandResult<T> { state: AdventureRuntimeState; result: T; event: AdventureRuntimeEvent; replayed: boolean }

export class AdventureRuntimeError extends Error {
  constructor(message: string) { super(message); this.name = 'AdventureRuntimeError'; }
}

export function createAdventureRuntimeState(adventureId: string, scene: AdventureBoardScene,
  actors: readonly AdventureRuntimeActor[], elapsedMinutes = 0): AdventureRuntimeState {
  if (!validId(adventureId) || !isAdventureBoardSceneValid(scene) || !Array.isArray(actors)
    || !Number.isSafeInteger(elapsedMinutes) || elapsedMinutes < 0) throw new AdventureRuntimeError('Dados iniciais do runtime inválidos.');
  const actorMap: Record<string, AdventureRuntimeActor> = Object.create(null) as Record<string, AdventureRuntimeActor>;
  for (const actor of actors) {
    validateActor(actor);
    if (actorMap[actor.id] || !scene.entities.some((entity) => entity.id === actor.id)) throw new AdventureRuntimeError('Ator ausente da cena ou duplicado no runtime.');
    actorMap[actor.id] = cloneActor(actor);
  }
  const state: AdventureRuntimeState = { schemaVersion: 1, adventureId, elapsedMinutes, scene: structuredClone(scene), actors: actorMap,
    turnNumbers: Object.fromEntries(actors.map((actor) => [actor.id, 0])), events: [], dialogue: createAdventureDialogueProgress(),
    investigation: createAdventureInvestigationProgress(), campaign: createAdventureCampaignState() };
  validateAdventureRuntimeState(state);
  return state;
}

export function validateAdventureRuntimeState(state: AdventureRuntimeState): void {
  if (!state || state.schemaVersion !== 1 || !validId(state.adventureId) || !Number.isSafeInteger(state.elapsedMinutes)
    || state.elapsedMinutes < 0 || !isAdventureBoardSceneValid(state.scene) || !state.actors || typeof state.actors !== 'object'
    || !state.turnNumbers || typeof state.turnNumbers !== 'object' || !Array.isArray(state.events) || !state.dialogue || !state.investigation) {
    throw new AdventureRuntimeError('Estado de runtime inválido.');
  }
  try { validateAdventureDialogueProgress(state.dialogue); }
  catch { throw new AdventureRuntimeError('Estado de diálogos inválido no runtime.'); }
  try { validateAdventureInvestigationProgress(state.investigation); }
  catch { throw new AdventureRuntimeError('Estado de investigação inválido no runtime.'); }
  if (state.campaign !== undefined) {
    try { validateAdventureCampaignState(state.campaign); }
    catch { throw new AdventureRuntimeError('Estado da aventura invÃ¡lido no runtime.'); }
  }
  for (const [id, actor] of Object.entries(state.actors)) {
    validateActor(actor);
    if (id !== actor.id || !state.scene.entities.some((entity) => entity.id === id)
      || !Object.hasOwn(state.turnNumbers, id) || !Number.isSafeInteger(state.turnNumbers[id]) || state.turnNumbers[id] < 0) throw new AdventureRuntimeError('Ator ou contador de turnos inválido.');
  }
  if (Object.keys(state.turnNumbers).length !== Object.keys(state.actors).length) throw new AdventureRuntimeError('Contadores de turno não correspondem aos atores.');
  if (state.combat !== undefined) {
    try { validateCombatState(state.combat); }
    catch { throw new AdventureRuntimeError('Estado de combate inválido no runtime.'); }
    if (Object.keys(state.combat.participants).some((id) => !state.actors[id]
      || !state.scene.entities.some((entity) => entity.id === id) || !state.actors[id].hitPoints)) {
      throw new AdventureRuntimeError('Combatentes precisam existir no tabuleiro e ter PV no runtime.');
    }
  }
  const commands = new Set<string>();
  let previousMinute = -1;
  const eventKinds: AdventureRuntimeEventKind[] = ['condition-applied', 'condition-removed', 'turn-advanced', 'time-advanced',
    'world-event', 'test-resolved', 'movement-resolved', 'damage-applied', 'rest-resolved', 'combat-started', 'combat-action', 'combat-turn',
    'dialogue-started', 'dialogue-choice', 'dialogue-closed', 'investigation-check', 'investigation-evidence', 'investigation-deduction'];
  for (const event of state.events) {
    if (!event || !validId(event.commandId) || commands.has(event.commandId) || !validId(event.signature) || !eventKinds.includes(event.kind)
      || !Number.isSafeInteger(event.occurredAtMinute) || event.occurredAtMinute < previousMinute
      || event.occurredAtMinute > state.elapsedMinutes || !Array.isArray(event.sources) || event.sources.some((source) => !validSource(source))
      || !event.details || typeof event.details !== 'object' || Array.isArray(event.details) || !isSerializable(event.details)) {
      throw new AdventureRuntimeError('Histórico de eventos inválido ou inconsistente.');
    }
    if (event.actorId && !state.actors[event.actorId]) throw new AdventureRuntimeError('Evento referencia ator inexistente.');
    commands.add(event.commandId); previousMinute = event.occurredAtMinute;
  }
}

export function applyRuntimeCondition(state: AdventureRuntimeState, actorId: string, application: ConditionApplication,
  commandId: string): RuntimeCommandResult<{ outcome: 'applied' | 'immune' | 'duplicate'; applicationId: string }> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('condition-applied', actorId, application);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, { outcome: replay.details['outcome'] as 'applied' | 'immune' | 'duplicate',
    applicationId: String(replay.details['applicationId']) });
  state = cloneRuntime(state);
  const actor = requireActor(state, actorId);
  validateConditionState({ creatureId: actorId, applications: [application], immunities: [] });
  const immune = effectiveConditionImmunities(actor.conditions).some((item) => item.condition === application.condition);
  const duplicate = actor.conditions.applications.some((item) => item.id === application.id);
  actor.conditions = applyCondition(actor.conditions, application);
  if (activeConditions(actor.conditions).has('incapacitated')) actor.concentration = undefined;
  return appendResult(state, commandId, signature, 'condition-applied', actorId,
    { outcome: immune ? 'immune' : duplicate ? 'duplicate' : 'applied', applicationId: application.id },
    { outcome: immune ? 'immune' : duplicate ? 'duplicate' : 'applied', applicationId: application.id }, [application.source]);
}

export function removeRuntimeCondition(state: AdventureRuntimeState, actorId: string, applicationId: string,
  commandId: string): RuntimeCommandResult<{ removed: boolean; applicationId: string }> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('condition-removed', actorId, applicationId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, { removed: Boolean(replay.details['removed']), applicationId });
  state = cloneRuntime(state);
  const actor = requireActor(state, actorId);
  const source = actor.conditions.applications.find((item) => item.id === applicationId)?.source;
  const removed = source !== undefined;
  actor.conditions = removeConditionSource(actor.conditions, applicationId);
  return appendResult(state, commandId, signature, 'condition-removed', actorId, { removed, applicationId }, { removed, applicationId }, source ? [source] : []);
}

/** Advances one actor's logical turn and expires only that actor's due applications. */
export function advanceRuntimeTurn(state: AdventureRuntimeState, actorId: string, commandId: string): RuntimeCommandResult<{ turn: number; expiredApplicationIds: string[]; expiredImmunityIds: string[] }> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('turn-advanced', actorId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, { turn: Number(replay.details['turn']), expiredApplicationIds: readStringArray(replay.details['expiredApplicationIds']),
    expiredImmunityIds: readStringArray(replay.details['expiredImmunityIds']) });
  state = cloneRuntime(state);
  const actor = requireActor(state, actorId);
  const turn = state.turnNumbers[actorId] + 1;
  state.turnNumbers[actorId] = turn;
  const before = new Set(actor.conditions.applications.map((item) => item.id));
  const beforeImmunities = new Set(actor.conditions.immunities.map((item) => item.id));
  const oldConditions = structuredClone(actor.conditions);
  actor.conditions = expireConditions(actor.conditions, { kind: 'turn', actorId, turn });
  const expiredApplicationIds = [...before].filter((id) => !actor.conditions.applications.some((item) => item.id === id));
  const expiredImmunityIds = [...beforeImmunities].filter((id) => !actor.conditions.immunities.some((item) => item.id === id));
  const sources = expiredSources(oldConditions, [...expiredApplicationIds, ...expiredImmunityIds]);
  const result = { turn, expiredApplicationIds, expiredImmunityIds };
  return appendResult(state, commandId, signature, 'turn-advanced', actorId, result, result, sources);
}

/** Advances game time once; time-based conditions and immunities expire at the new clock value. */
export function advanceRuntimeTime(state: AdventureRuntimeState, minutes: number, commandId: string): RuntimeCommandResult<{ elapsedMinutes: number; expiredApplicationIds: string[]; expiredImmunityIds: string[] }> {
  validateAdventureRuntimeState(state);
  if (!Number.isSafeInteger(minutes) || minutes < 1) throw new AdventureRuntimeError('O avanço de tempo precisa ser um inteiro positivo em minutos.');
  const signature = fingerprint('time-advanced', minutes);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, { elapsedMinutes: Number(replay.details['elapsedMinutes']),
    expiredApplicationIds: readStringArray(replay.details['expiredApplicationIds']), expiredImmunityIds: readStringArray(replay.details['expiredImmunityIds']) });
  state = cloneRuntime(state);
  state.elapsedMinutes += minutes;
  const expiredApplicationIds: string[] = [];
  const expiredImmunityIds: string[] = [];
  const sources: Array<{ id: string; name: string }> = [];
  for (const actor of Object.values(state.actors)) {
    const oldConditions = structuredClone(actor.conditions);
    const beforeApplications = new Set(actor.conditions.applications.map((item) => item.id));
    const beforeImmunities = new Set(actor.conditions.immunities.map((item) => item.id));
    actor.conditions = expireConditions(actor.conditions, { kind: 'time', now: state.elapsedMinutes });
    const expired = [...beforeApplications].filter((id) => !actor.conditions.applications.some((item) => item.id === id));
    const expiredImmunities = [...beforeImmunities].filter((id) => !actor.conditions.immunities.some((item) => item.id === id));
    expiredApplicationIds.push(...expired.map((id) => `${actor.id}:${id}`));
    expiredImmunityIds.push(...expiredImmunities.map((id) => `${actor.id}:${id}`));
    sources.push(...expiredSources(oldConditions, [...expired, ...expiredImmunities]));
    if (actor.concentration && state.elapsedMinutes >= actor.concentration.expiresAtMinute) actor.concentration = undefined;
  }
  const result = { elapsedMinutes: state.elapsedMinutes, expiredApplicationIds, expiredImmunityIds };
  return appendResult(state, commandId, signature, 'time-advanced', undefined, result, result, sources);
}

/** Emits a named world event once and expires every condition/immunity waiting for that event. */
export function emitRuntimeWorldEvent(state: AdventureRuntimeState, eventId: string, commandId: string): RuntimeCommandResult<{ eventId: string; expiredApplicationIds: string[]; expiredImmunityIds: string[] }> {
  validateAdventureRuntimeState(state);
  if (!validId(eventId)) throw new AdventureRuntimeError('Identificador do evento é obrigatório.');
  const signature = fingerprint('world-event', eventId);
  const replay = findReplay(state, commandId, signature) ?? state.events.find((item) => item.kind === 'world-event' && item.details['eventId'] === eventId);
  if (replay) return replayResult(state, replay, { eventId, expiredApplicationIds: readStringArray(replay.details['expiredApplicationIds']),
    expiredImmunityIds: readStringArray(replay.details['expiredImmunityIds']) });
  state = cloneRuntime(state);
  const expiredApplicationIds: string[] = [];
  const expiredImmunityIds: string[] = [];
  const sources: Array<{ id: string; name: string }> = [];
  for (const actor of Object.values(state.actors)) {
    const oldConditions = structuredClone(actor.conditions);
    const beforeApplications = new Set(actor.conditions.applications.map((item) => item.id));
    const beforeImmunities = new Set(actor.conditions.immunities.map((item) => item.id));
    actor.conditions = expireConditions(actor.conditions, { kind: 'event', eventId });
    const expired = [...beforeApplications].filter((id) => !actor.conditions.applications.some((item) => item.id === id));
    const expiredImmunities = [...beforeImmunities].filter((id) => !actor.conditions.immunities.some((item) => item.id === id));
    expiredApplicationIds.push(...expired.map((id) => `${actor.id}:${id}`));
    expiredImmunityIds.push(...expiredImmunities.map((id) => `${actor.id}:${id}`));
    sources.push(...expiredSources(oldConditions, [...expired, ...expiredImmunities]));
  }
  const result = { eventId, expiredApplicationIds, expiredImmunityIds };
  return appendResult(state, commandId, signature, 'world-event', undefined, result, result, uniqueSources(sources));
}

export function resolveRuntimeCheck(state: AdventureRuntimeState, actorId: string, request: D20TestRequest,
  commandId: string, random?: RandomSource): RuntimeCommandResult<CheckResolution> {
  validateAdventureRuntimeState(state);
  const actor = requireActor(state, actorId);
  const normalized = { ...request, conditionState: actor.conditions } as D20TestRequest;
  const signature = fingerprint('test-resolved', actorId, { ...normalized, random: undefined });
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['resolution'] as CheckResolution);
  state = cloneRuntime(state);
  const resolution = resolveD20Test({ ...normalized, ...(random ? { random } : {}) } as D20TestRequest);
  const sources = uniqueSources([...resolution.advantageSources, ...resolution.disadvantageSources,
    ...resolution.automaticFailureSources, ...resolution.fatalConditionSources]);
  return appendResult(state, commandId, signature, 'test-resolved', actorId, resolution, { resolution }, sources);
}

export function resolveRuntimeMovement(state: AdventureRuntimeState, actorId: string, path: readonly { column: number; row: number }[],
  speedFeet: number, commandId: string): RuntimeCommandResult<BoardMovementPath> {
  validateAdventureRuntimeState(state);
  requireActor(state, actorId);
  const signature = fingerprint('movement-resolved', actorId, path, speedFeet);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['movement'] as BoardMovementPath);
  state = cloneRuntime(state);
  const nextActor = requireActor(state, actorId);
  const result = resolveBoardMovement(state.scene, actorId, path, { speedFeet, conditionState: nextActor.conditions });
  state.scene = result.scene;
  const sources = deriveConditionMovementEffects(nextActor.conditions).sources;
  return appendResult(state, commandId, signature, 'movement-resolved', actorId, result.movement, { movement: result.movement }, sources);
}

/** Opens or resumes a nearby NPC conversation and records it in the campaign event ledger. */
export function startRuntimeDialogue(state: AdventureRuntimeState, actorId: string, npcId: string,
  commandId: string): RuntimeCommandResult<{ npcId: string; nodeId: string }> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('dialogue-started', actorId, npcId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as { npcId: string; nodeId: string });
  const actor = requireActor(state, actorId);
  const dialogue = findAdventureDialogue(state.scene, npcId);
  const entity = state.scene.entities.find((item) => item.id === npcId);
  const speaker = state.scene.entities.find((item) => item.id === actorId);
  if (!dialogue || !entity || entity.kind !== 'npc' || !speaker || speaker.kind !== 'character'
    || !isDialogueNpcInScene(state.scene, dialogue))
    throw new AdventureRuntimeError('Não há diálogo disponível para esta entidade nesta cena.');
  if (actor.hitPoints && (actor.hitPoints.current <= 0 || actor.hitPoints.dead))
    throw new AdventureRuntimeError('Um personagem sem pontos de vida não pode iniciar uma conversa.');
  if (state.combat?.status === 'active') throw new AdventureRuntimeError('Não é possível conversar durante um combate ativo.');
  if (activeConditions(actor.conditions).has('incapacitated')) throw new AdventureRuntimeError('Um personagem Incapacitado não pode iniciar uma conversa.');
  if (measureBoardReach(state.scene, speaker, entity).distanceFeet > 5 || !hasClearBoardLineOfSight(state.scene, speaker, entity))
    throw new AdventureRuntimeError('Aproxime-se do NPC e desobstrua a passagem antes de conversar.');
  if (inspectAdventureDialogues().length || !validDialogueDefinition(dialogue))
    throw new AdventureRuntimeError('O diálogo deste NPC contém dados inválidos.');
  state = structuredClone(state);
  try { state.dialogue = openAdventureDialogue(state.dialogue, dialogue); }
  catch (error) { throw new AdventureRuntimeError(error instanceof Error ? error.message : 'Não foi possível iniciar a conversa.'); }
  const result = { npcId, nodeId: state.dialogue.conversations[npcId].nodeId };
  return appendResult(state, commandId, signature, 'dialogue-started', actorId, result, { result, npcId }, [{ id: entity.id, name: entity.name }]);
}

export interface RuntimeDialogueChoiceResult {
  npcId: string; choiceId: string; response: string; consequence: string; consequenceFlag: string;
  nextNodeId: string | null; completed: boolean; clueIds: string[];
}

/** Applies one currently available choice; invalid and conditional choices leave the runtime untouched. */
export function chooseRuntimeDialogueOption(state: AdventureRuntimeState, actorId: string, npcId: string, choiceId: string,
  commandId: string): RuntimeCommandResult<RuntimeDialogueChoiceResult> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('dialogue-choice', actorId, npcId, choiceId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as RuntimeDialogueChoiceResult);
  const actor = requireActor(state, actorId);
  const dialogue = findAdventureDialogue(state.scene, npcId);
  const entity = state.scene.entities.find((item) => item.id === npcId);
  const speaker = state.scene.entities.find((item) => item.id === actorId);
  if (!dialogue || !entity || entity.kind !== 'npc' || !speaker || speaker.kind !== 'character'
    || !isDialogueNpcInScene(state.scene, dialogue))
    throw new AdventureRuntimeError('Este NPC não está disponível para conversa.');
  if (actor.hitPoints && (actor.hitPoints.current <= 0 || actor.hitPoints.dead))
    throw new AdventureRuntimeError('Um personagem sem pontos de vida não pode avançar uma conversa.');
  if (state.combat?.status === 'active' || activeConditions(actor.conditions).has('incapacitated'))
    throw new AdventureRuntimeError('A conversa não pode avançar durante combate ou Incapacitação.');
  if (measureBoardReach(state.scene, speaker, entity).distanceFeet > 5 || !hasClearBoardLineOfSight(state.scene, speaker, entity))
    throw new AdventureRuntimeError('A conversa exige proximidade e passagem desobstruída.');
  let transition;
  try { transition = chooseAdventureDialogueOption(state.dialogue, dialogue, choiceId); }
  catch (error) { throw new AdventureRuntimeError(error instanceof Error ? error.message : 'Escolha de diálogo inválida.'); }
  state = structuredClone(state);
  state.dialogue = transition.progress;
  const clueIds: string[] = [];
  const dialogueSource: InvestigationEvidenceSource = { type: 'dialogue', flag: transition.choice.consequence.flag };
  for (const clue of cluesForDialogueFlag(transition.choice.consequence.flag)) {
    if (!state.investigation.clueIds.includes(clue.id)) {
      state.investigation = recordInvestigationEvidence(state.investigation, clue.id, dialogueSource, commandId);
      clueIds.push(clue.id);
    }
  }
  const result: RuntimeDialogueChoiceResult = { npcId, choiceId, response: transition.choice.response,
    consequence: transition.choice.consequence.text, consequenceFlag: transition.choice.consequence.flag,
    nextNodeId: transition.choice.nextNodeId ?? null, completed: transition.progress.conversations[npcId].completed, clueIds };
  return appendResult(state, commandId, signature, 'dialogue-choice', actorId, result, { result, clueIds }, [{ id: entity.id, name: entity.name }]);
}

export function closeRuntimeDialogue(state: AdventureRuntimeState, actorId: string,
  commandId: string): RuntimeCommandResult<{ npcId: string }> {
  validateAdventureRuntimeState(state);
  const previous = state.events.find((event) => event.commandId === commandId);
  if (previous) {
    if (previous.kind !== 'dialogue-closed' || previous.actorId !== actorId) throw new AdventureRuntimeError('ID de comando já usado em outra operação.');
    const previousNpcId = String(previous.details['npcId'] ?? '');
    const previousSignature = fingerprint('dialogue-closed', actorId, previousNpcId);
    const replay = findReplay(state, commandId, previousSignature)!;
    return replayResult(state, replay, replay.details['result'] as { npcId: string });
  }
  const npcId = state.dialogue.activeNpcId;
  if (!npcId) throw new AdventureRuntimeError('Não há conversa ativa para fechar.');
  const signature = fingerprint('dialogue-closed', actorId, npcId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as { npcId: string });
  requireActor(state, actorId);
  const entity = state.scene.entities.find((item) => item.id === npcId);
  try { state = { ...structuredClone(state), dialogue: closeAdventureDialogue(state.dialogue) }; }
  catch (error) { throw new AdventureRuntimeError(error instanceof Error ? error.message : 'Não foi possível fechar a conversa.'); }
  const result = { npcId };
  return appendResult(state, commandId, signature, 'dialogue-closed', actorId, result, { result, npcId },
    entity ? [{ id: entity.id, name: entity.name }] : []);
}

export interface RuntimeInvestigationCheckResult {
  targetId: string; skill: InvestigationCheckDefinition['skill']; passed: boolean; clueIds: string[]; resolution: CheckResolution;
}

export function runtimeInvestigationHypotheses(state: AdventureRuntimeState, category: InvestigationCategory) {
  validateAdventureRuntimeState(state);
  return availableInvestigationHypotheses(state.investigation, category);
}

/** Uses F03-C and the target-specific clue/skill contract; failed checks remain retryable. */
export function resolveRuntimeInvestigationCheck(state: AdventureRuntimeState, actorId: string, targetId: string,
  scores: AbilityScoreSet, proficiencyBonus: number, proficiencyGrants: readonly ProficiencyGrant[], commandId: string,
  random?: RandomSource): RuntimeCommandResult<RuntimeInvestigationCheckResult> {
  validateAdventureRuntimeState(state);
  const check = checkDefinitionForTarget(targetId);
  const signature = fingerprint('investigation-check', actorId, targetId, check?.skill, scores, proficiencyBonus, proficiencyGrants);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as RuntimeInvestigationCheckResult);
  const actor = requireActor(state, actorId);
  const speaker = state.scene.entities.find((entity) => entity.id === actorId);
  const targetEntity = state.scene.entities.find((entity) => entity.id === targetId);
  const targetObject = state.scene.objects.find((object) => object.id === targetId);
  if (!check || !speaker || speaker.kind !== 'character' || (!targetEntity && !targetObject)
    || !cluesForInvestigationCheck(state.scene, targetId, check.skill).length) {
    throw new AdventureRuntimeError('Não há exame de pista disponível para esse alvo.');
  }
  if (state.combat?.status === 'active' || activeConditions(actor.conditions).has('incapacitated')
    || actor.hitPoints && (actor.hitPoints.current <= 0 || actor.hitPoints.dead)) {
    throw new AdventureRuntimeError('Não é possível investigar durante combate ou Incapacitação.');
  }
  if (targetEntity) {
    if (measureBoardReach(state.scene, speaker, targetEntity).distanceFeet > 5 || !hasClearBoardLineOfSight(state.scene, speaker, targetEntity))
      throw new AdventureRuntimeError('Aproxime-se do alvo e desobstrua a passagem antes de examiná-lo.');
  } else if (!isBoardObjectAccessible(state.scene, speaker, targetObject!, 5)) {
    throw new AdventureRuntimeError('Aproxime-se do objeto e desobstrua a passagem antes de examiná-lo.');
  }
  if (!scores || !Number.isInteger(proficiencyBonus) || proficiencyBonus < 2 || proficiencyBonus > 9
    || !Array.isArray(proficiencyGrants)) throw new AdventureRuntimeError('Dados de perícia inválidos para a investigação.');
  const freshClues = cluesForInvestigationCheck(state.scene, targetId, check.skill)
    .filter((clue) => !state.investigation.clueIds.includes(clue.id));
  if (!freshClues.length) throw new AdventureRuntimeError('As informações que este exame poderia revelar já estão no diário.');
  const resolution = resolveD20Test({ type: 'skill', skill: check.skill, scores, proficiencyBonus, proficiencyGrants,
    difficultyClass: { kind: 'custom', value: check.difficultyClass, label: check.label }, conditionState: actor.conditions,
    ...(random ? { random } : {}) });
  state = structuredClone(state);
  const source: InvestigationEvidenceSource = { type: 'check', sceneId: state.scene.id, targetId, skill: check.skill };
  const clueIds: string[] = [];
  if (resolution.success) for (const clue of freshClues) {
    state.investigation = recordInvestigationEvidence(state.investigation, clue.id, source, commandId);
    clueIds.push(clue.id);
  }
  const result: RuntimeInvestigationCheckResult = { targetId, skill: check.skill, passed: resolution.success, clueIds, resolution };
  const sources = uniqueSources([...resolution.advantageSources, ...resolution.disadvantageSources,
    ...resolution.automaticFailureSources, ...resolution.fatalConditionSources]);
  return appendResult(state, commandId, signature, 'investigation-check', actorId, result, { result }, sources);
}

/** An F10 exploration event reveals only clues explicitly tied to its successful object action. */
export function recordRuntimeExplorationEvidence(state: AdventureRuntimeState, scene: AdventureBoardScene,
  exploration: AdventureExplorationState, interaction: AdventureInteractionEvent, commandId: string): RuntimeCommandResult<{ clueIds: string[] }> {
  validateAdventureRuntimeState(state);
  if (state.scene.id !== scene.id || interaction.actorId !== 'player' || !interaction.success || !interaction.outcomeApplied)
    throw new AdventureRuntimeError('A interação não pode revelar evidência nesta cena.');
  try { validateAdventureExplorationState(scene, exploration); }
  catch { throw new AdventureRuntimeError('O estado de exploração não valida a evidência.'); }
  const event = exploration.events.find((item) => item.commandId === interaction.commandId);
  if (!event || !event.success || !event.outcomeApplied || event.objectId !== interaction.objectId || event.actionId !== interaction.actionId)
    throw new AdventureRuntimeError('A evidência não corresponde a uma ação de exploração concluída.');
  const clues = cluesForExplorationAction(scene.id, interaction.objectId, interaction.actionId);
  if (!clues.length) throw new AdventureRuntimeError('Esta ação não revela uma pista do mistério.');
  const signature = fingerprint('investigation-evidence', scene.id, interaction.commandId, interaction.objectId, interaction.actionId);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as { clueIds: string[] });
  const actor = requireActor(state, interaction.actorId);
  if (state.combat?.status === 'active' || activeConditions(actor.conditions).has('incapacitated'))
    throw new AdventureRuntimeError('Não é possível registrar evidência durante combate ou Incapacitação.');
  state = structuredClone(state);
  const source: InvestigationEvidenceSource = { type: 'exploration', sceneId: scene.id, objectId: interaction.objectId, actionId: interaction.actionId };
  const clueIds: string[] = [];
  for (const clue of clues) if (!state.investigation.clueIds.includes(clue.id)) {
    state.investigation = recordInvestigationEvidence(state.investigation, clue.id, source, interaction.commandId);
    clueIds.push(clue.id);
  }
  const result = { clueIds };
  return appendResult(state, commandId, signature, 'investigation-evidence', interaction.actorId, result, { result, source }, []);
}

export interface RuntimeInvestigationDeductionResult {
  correct: boolean; resolved: boolean; consequence: AdventureInvestigationProgress['consequence'];
  hypotheses: InvestigationHypotheses;
}

/** Records wrong deductions as a paranormal escalation, without disabling further investigation. */
export function resolveRuntimeInvestigationDeduction(state: AdventureRuntimeState, actorId: string,
  hypotheses: InvestigationHypotheses, commandId: string): RuntimeCommandResult<RuntimeInvestigationDeductionResult> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint('investigation-deduction', actorId, hypotheses);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as RuntimeInvestigationDeductionResult);
  const actor = requireActor(state, actorId);
  if (state.combat?.status === 'active' || activeConditions(actor.conditions).has('incapacitated')
    || actor.hitPoints && (actor.hitPoints.current <= 0 || actor.hitPoints.dead)) {
    throw new AdventureRuntimeError('Não é possível formular a dedução durante combate ou Incapacitação.');
  }
  let transition;
  try { transition = resolveInvestigationDeduction(state.investigation, hypotheses, commandId); }
  catch (error) { throw new AdventureRuntimeError(error instanceof Error ? error.message : 'Dedução inválida.'); }
  state = structuredClone(state);
  state.investigation = transition.progress;
  const result: RuntimeInvestigationDeductionResult = { correct: transition.correct, resolved: transition.progress.resolved,
    consequence: transition.progress.consequence, hypotheses: { ...hypotheses } };
  return appendResult(state, commandId, signature, 'investigation-deduction', actorId, result, { result }, []);
}

function validDialogueDefinition(dialogue: AdventureDialogueDefinition): boolean {
  return dialogue.nodes.length > 0 && dialogue.nodes.some((node) => node.id === dialogue.startNodeId)
    && dialogue.nodes.every((node) => node.choices.every((choice) => !choice.nextNodeId
      || dialogue.nodes.some((candidate) => candidate.id === choice.nextNodeId)));
}

export function resolveRuntimeDamage(state: AdventureRuntimeState, actorId: string, amount: number, damageType: DamageType,
  commandId: string, defenses: readonly DamageDefenseProfile[] = []): RuntimeCommandResult<DamageApplication> {
  validateAdventureRuntimeState(state);
  const actor = requireActor(state, actorId);
  if (!actor.hitPoints) throw new AdventureRuntimeError('Este ator não possui trilha de pontos de vida executável.');
  const signature = fingerprint('damage-applied', actorId, amount, damageType, defenses);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['damage'] as DamageApplication);
  state = cloneRuntime(state);
  const nextActor = requireActor(state, actorId);
  const result = applyDamageWithDefenses(nextActor.hitPoints!, amount, damageType, nextActor.conditions, defenses);
  nextActor.hitPoints = result.track;
  return appendResult(state, commandId, signature, 'damage-applied', actorId, result, { damage: result }, result.conditionSources);
}

/** Records a combat command in the same idempotent event ledger as F15 runtime operations. */
export function recordRuntimeCombatCommand(state: AdventureRuntimeState, commandId: string,
  kind: 'combat-started' | 'combat-action' | 'combat-turn', actorId: string | undefined,
  operation: unknown, result: Record<string, unknown>, sources: Array<{ id: string; name: string }> = []): RuntimeCommandResult<Record<string, unknown>> {
  validateAdventureRuntimeState(state);
  const signature = fingerprint(kind, actorId, operation);
  const replay = findReplay(state, commandId, signature);
  if (replay) return replayResult(state, replay, replay.details['result'] as Record<string, unknown>);
  if (state.events.some((event) => event.commandId === commandId)) throw new AdventureRuntimeError('ID de comando já usado em outra operação.');
  const next = cloneRuntime(state);
  return appendResult(next, commandId, signature, kind, actorId, result, { result }, sources);
}

/** Records an authored story signal in the serializable adventure aggregate. */
export function recordRuntimeCampaignSignal(state: AdventureRuntimeState, signal: AdventureCampaignSignal,
  eventId: string): AdventureRuntimeState {
  validateAdventureRuntimeState(state);
  const next = cloneRuntime(state);
  next.campaign = applyAdventureCampaignSignal(next.campaign ?? createAdventureCampaignState(), { id: eventId, signal });
  validateAdventureRuntimeState(next);
  return next;
}

export function resolveRuntimeRest(state: AdventureRuntimeState, actorId: string, request: RestRequest,
  commandId: string, random?: RandomSource): RuntimeCommandResult<RestResult> {
  validateAdventureRuntimeState(state);
  const actor = requireActor(state, actorId);
  if (!actor.hitPoints || !actor.restProfile) throw new AdventureRuntimeError('Descanso indisponível: faltam os dados mecânicos do ator.');
  const signature = fingerprint('rest-resolved', actorId, request);
  const replay = findReplay(state, commandId, signature) ?? state.events.find((item) => item.kind === 'rest-resolved'
    && item.actorId === actorId && item.details['restId'] === request.restId);
  if (replay) {
    if (replay.signature !== signature) throw new AdventureRuntimeError('O ID de descanso já foi usado com outra solicitação.');
    return replayResult(state, replay, replay.details['result'] as RestResult);
  }
  if (request.startedAt !== state.elapsedMinutes) throw new AdventureRuntimeError('O descanso deve começar no horário atual do runtime.');
  state = cloneRuntime(state);
  const nextActor = requireActor(state, actorId);
  const restState: RestState = { ...structuredClone(nextActor.restProfile!), conditions: structuredClone(nextActor.conditions), hitPoints: structuredClone(nextActor.hitPoints!) };
  const result = performRest(restState, request, random);
  nextActor.conditions = expireConditions(result.stateAfter.conditions, { kind: 'time', now: request.endedAt });
  nextActor.hitPoints = result.stateAfter.hitPoints;
  nextActor.restProfile = profileFromRest(result.stateAfter);
  if (nextActor.spellSelections) nextActor.spellSelections = applySpecialSpellResourceState(nextActor.spellSelections, nextActor.restProfile.resources);
  state.elapsedMinutes = request.endedAt;
  if (nextActor.concentration && state.elapsedMinutes >= nextActor.concentration.expiresAtMinute) nextActor.concentration = undefined;
  const before = new Set([...restState.conditions.applications, ...restState.conditions.immunities].map((item) => item.id));
  const after = new Set([...nextActor.conditions.applications, ...nextActor.conditions.immunities].map((item) => item.id));
  const expiredApplicationIds = [...before].filter((id) => !after.has(id));
  const expiredSourcesList = expiredSources(restState.conditions, expiredApplicationIds);
  return appendResult(state, commandId, signature, 'rest-resolved', actorId, result,
    { restId: request.restId, completed: result.completed, result, expiredApplicationIds }, uniqueSources([...result.sources, ...expiredSourcesList]));
}

function profileFromRest(state: RestState): Omit<RestState, 'conditions' | 'hitPoints'> {
  return { abilities: structuredClone(state.abilities), resources: structuredClone(state.resources),
    abilityReductions: structuredClone(state.abilityReductions), hitPointMaximumReductions: structuredClone(state.hitPointMaximumReductions),
    lastLongRestCompletedAt: state.lastLongRestCompletedAt, appliedRestIds: [...state.appliedRestIds] };
}
function validateActor(actor: AdventureRuntimeActor): void {
  if (!actor || !validId(actor.id) || !actor.conditions || actor.conditions.creatureId !== actor.id) throw new AdventureRuntimeError('Ator do runtime inválido.');
  validateConditionState(actor.conditions);
  if (actor.hitPoints) validateHitPointTrack(actor.hitPoints);
  if (actor.inventory !== undefined && (!Array.isArray(actor.inventory) || actor.inventory.some((entry) => {
    if (!entry || !entry.item || !validId(entry.item.id) || !Number.isSafeInteger(entry.quantity) || entry.quantity < 1) return true;
    return entry.equippedSlots !== undefined && (!Array.isArray(entry.equippedSlots)
      || entry.equippedSlots.some((slot) => !['armor', 'shield', 'mainHand', 'offHand'].includes(slot)));
  }))) {
    throw new AdventureRuntimeError('Inventário do ator no runtime é inválido.');
  }
  if (actor.spellSelections !== undefined && (!Array.isArray(actor.spellSelections) || actor.spellSelections.some((selection) =>
    !selection || !selection.spell || typeof selection.spell.id !== 'string' || !selection.source
      || typeof selection.source.id !== 'string' || !Number.isSafeInteger(selection.freeCasting?.current ?? 0)))) {
    throw new AdventureRuntimeError('Escolhas de magia do ator no runtime são inválidas.');
  }
  if (actor.proficiencyGrants !== undefined && !Array.isArray(actor.proficiencyGrants)) throw new AdventureRuntimeError('Proficiências do ator no runtime são inválidas.');
  if (actor.proficiencyBonus !== undefined && (!Number.isSafeInteger(actor.proficiencyBonus) || actor.proficiencyBonus < 0 || actor.proficiencyBonus > 10)) {
    throw new AdventureRuntimeError('Bônus de proficiência do ator no runtime é inválido.');
  }
  if (actor.concentration !== undefined && (!validId(actor.concentration.spellId) || !validSource(actor.concentration.source)
    || !validId(actor.concentration.targetId) || !Number.isSafeInteger(actor.concentration.expiresAtMinute) || actor.concentration.expiresAtMinute < 0)) {
    throw new AdventureRuntimeError('Estado de concentração do ator no runtime é inválido.');
  }
  if (actor.restProfile) {
    if (!actor.hitPoints) throw new AdventureRuntimeError('Dados de descanso incompatíveis com o ator.');
    try { createRestState({ ...structuredClone(actor.restProfile), conditions: actor.conditions, hitPoints: actor.hitPoints }); }
    catch { throw new AdventureRuntimeError('Dados de descanso incompatíveis com o ator.'); }
  }
}
function requireActor(state: AdventureRuntimeState, actorId: string): AdventureRuntimeActor {
  if (!validId(actorId) || !Object.hasOwn(state.actors, actorId)) throw new AdventureRuntimeError('Ator não existe no runtime.');
  const actor = state.actors[actorId];
  return actor;
}
function appendResult<T>(state: AdventureRuntimeState, commandId: string, signature: string, kind: AdventureRuntimeEventKind,
  actorId: string | undefined, result: T, details: Record<string, unknown>, sources: Array<{ id: string; name: string }>): RuntimeCommandResult<T> {
  if (!validId(commandId)) throw new AdventureRuntimeError('ID de comando obrigatório.');
  if (state.events.some((event) => event.commandId === commandId)) throw new AdventureRuntimeError('ID de comando já usado em outra operação.');
  const event: AdventureRuntimeEvent = { commandId, signature, kind, ...(actorId ? { actorId } : {}), occurredAtMinute: state.elapsedMinutes,
    sources: sources.map((source) => ({ ...source })), details: structuredClone(details) };
  state.events.push(event);
  validateAdventureRuntimeState(state);
  return { state: cloneRuntime(state), result: structuredClone(result), event: structuredClone(event), replayed: false };
}
function findReplay(state: AdventureRuntimeState, commandId: string, signature: string): AdventureRuntimeEvent | undefined {
  if (!validId(commandId)) throw new AdventureRuntimeError('ID de comando obrigatório.');
  const event = state.events.find((item) => item.commandId === commandId);
  if (event && event.signature !== signature) throw new AdventureRuntimeError('ID de comando já usado com outra operação.');
  return event;
}
function replayResult<T>(state: AdventureRuntimeState, event: AdventureRuntimeEvent, result: T): RuntimeCommandResult<T> {
  return { state: cloneRuntime(state), result, event: structuredClone(event), replayed: true };
}
function fingerprint(...parts: unknown[]): string { return JSON.stringify(parts); }
function readStringArray(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }
function expiredSources(state: ConditionState, ids: readonly string[]): Array<{ id: string; name: string }> {
  const expired = new Set(ids);
  return uniqueSources([...state.applications, ...state.immunities].filter((item) => expired.has(item.id)).map((item) => item.source));
}
function uniqueSources(sources: readonly { id: string; name: string }[]): Array<{ id: string; name: string }> {
  return [...new Map(sources.map((source) => [source.id, { id: source.id, name: source.name }])).values()];
}
function validSource(source: unknown): source is { id: string; name: string } {
  return !!source && typeof source === 'object' && validId((source as Record<string, unknown>)['id'])
    && validId((source as Record<string, unknown>)['name']);
}
function isSerializable(value: unknown): boolean { try { return JSON.stringify(value) !== undefined; } catch { return false; } }
function cloneActor(actor: AdventureRuntimeActor): AdventureRuntimeActor { return structuredClone(actor); }
function cloneRuntime(state: AdventureRuntimeState): AdventureRuntimeState { return structuredClone(state); }
function validId(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
