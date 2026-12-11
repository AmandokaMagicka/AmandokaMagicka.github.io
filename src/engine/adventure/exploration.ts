import { AbilityScoreSet } from '../rules/abilities';
import { CheckResolution, resolveD20Test } from '../rules/checks';
import { activeConditions, ConditionState, validateConditionState } from '../rules/conditions';
import { ProficiencyGrant } from '../rules/proficiencies';
import { AdventureBoardScene, BoardEntity, BoardObject, BoardObjectActionDefinition, BoardObjectOutcome,
  isAdventureBoardSceneValid } from './board';
import { getTacticalCellFootprint, TacticalGridCoordinate } from '../characters/miniature-tactical';

export type BoardObjectDiscovery = 'unknown' | 'discovered';
export interface BoardObjectExplorationStatus {
  discovery: BoardObjectDiscovery;
  investigated: boolean;
  open: boolean;
  activated: boolean;
}
export interface AdventureInteractionEvent {
  commandId: string;
  actorId: string;
  objectId: string;
  actionId: string;
  success: boolean;
  outcomeApplied: boolean;
  check?: CheckResolution;
}
/** Runtime adventure state is plain serializable data, separate from static scene definitions. */
export interface AdventureExplorationState {
  sceneId: string;
  objects: Record<string, BoardObjectExplorationStatus>;
  events: AdventureInteractionEvent[];
}
export interface AdventureInteractionActor {
  scores: AbilityScoreSet;
  proficiencyBonus: number;
  proficiencyGrants: readonly ProficiencyGrant[];
  conditionState?: ConditionState;
}
export interface BoardObjectReach {
  distanceFeet: number;
  adjacent: boolean;
}
export class AdventureInteractionError extends Error {
  constructor(message: string) { super(message); this.name = 'AdventureInteractionError'; }
}

export function createAdventureExplorationState(scene: AdventureBoardScene): AdventureExplorationState {
  validateScene(scene);
  return {
    sceneId: scene.id,
    objects: Object.fromEntries(scene.objects.map((object) => [object.id, {
      discovery: object.hidden ? 'unknown' : 'discovered', investigated: false, open: false, activated: false,
    }])),
    events: [],
  };
}

/** Distance is measured from the actor's occupied footprint to the object's occupied cell. */
export function measureBoardObjectReach(scene: AdventureBoardScene, actor: BoardEntity, object: BoardObject): BoardObjectReach {
  return measureObjectReachAt(scene, actor, actor.position, object);
}

/** Checks configured range and whether a wall or obstacle blocks the interaction line. */
export function isBoardObjectAccessible(scene: AdventureBoardScene, actor: BoardEntity, object: BoardObject, rangeFeet: number): boolean {
  return Number.isSafeInteger(rangeFeet) && rangeFeet >= 0
    && measureBoardObjectReach(scene, actor, object).distanceFeet <= rangeFeet
    && hasObjectLineOfSight(scene, actor, object);
}

function measureObjectReachAt(scene: AdventureBoardScene, actor: BoardEntity, position: TacticalGridCoordinate, object: BoardObject): BoardObjectReach {
  const actorRect = footprintRect(scene, { ...actor, position });
  const objectRect = { left: object.position.column, top: object.position.row,
    right: object.position.column + 1, bottom: object.position.row + 1 };
  const horizontalGap = Math.max(0, actorRect.left - objectRect.right, objectRect.left - actorRect.right);
  const verticalGap = Math.max(0, actorRect.top - objectRect.bottom, objectRect.top - actorRect.bottom);
  const gap = Math.max(horizontalGap, verticalGap);
  const overlaps = actorRect.left < objectRect.right && actorRect.right > objectRect.left
    && actorRect.top < objectRect.bottom && actorRect.bottom > objectRect.top;
  const squares = overlaps ? 0 : Math.ceil(gap) + 1;
  return { distanceFeet: squares * scene.feetPerCell, adjacent: squares <= 1 };
}

/** Resolves discovery, investigation, opening, and activation without UI dependencies. */
export function resolveBoardObjectAction(
  scene: AdventureBoardScene,
  state: AdventureExplorationState,
  actorId: string,
  objectId: string,
  actionId: string,
  commandId: string,
  actor: AdventureInteractionActor,
  random?: () => number,
): { state: AdventureExplorationState; event: AdventureInteractionEvent; replayed: boolean } {
  validateScene(scene);
  validateExplorationState(scene, state);
  if (!validText(commandId) || !validText(actorId) || !validText(objectId) || !validText(actionId)) {
    throw new AdventureInteractionError('Identificadores da interação são obrigatórios.');
  }
  const existing = state.events.find((event) => event.commandId === commandId);
  if (existing) {
    if (existing.actorId !== actorId || existing.objectId !== objectId || existing.actionId !== actionId) {
      throw new AdventureInteractionError('A chave de interação já foi usada em outra ação.');
    }
    return { state: cloneState(state), event: cloneEvent(existing), replayed: true };
  }

  const actorEntity = scene.entities.find((entity) => entity.id === actorId);
  const object = scene.objects.find((item) => item.id === objectId);
  const action = object?.actions?.find((item) => item.id === actionId);
  if (!actorEntity || actorEntity.kind !== 'character' || !object || !action) {
    throw new AdventureInteractionError('Personagem, objeto ou ação não disponíveis nesta cena.');
  }
  if (!actor || !actor.scores || !Array.isArray(actor.proficiencyGrants)
    || !Number.isInteger(actor.proficiencyBonus) || actor.proficiencyBonus < 2 || actor.proficiencyBonus > 9) {
    throw new AdventureInteractionError('Dados de personagem necessários à interação estão inválidos.');
  }
  if (actor.conditionState) {
    validateConditionState(actor.conditionState);
    if (activeConditions(actor.conditionState).has('incapacitated')) throw new AdventureInteractionError('Personagem Incapacitado não pode realizar esta interação.');
  }

  const status = state.objects[objectId];
  validateActionAvailability(action, status);
  const reach = measureBoardObjectReach(scene, actorEntity, object);
  if (reach.distanceFeet > action.rangeFeet || !isBoardObjectAccessible(scene, actorEntity, object, action.rangeFeet)) {
    throw new AdventureInteractionError(`Objeto fora de alcance: ${reach.distanceFeet} pés; alcance necessário ${action.rangeFeet} pés.`);
  }

  const check = action.check ? resolveInteractionCheck(action, actor, random) : undefined;
  const success = check?.success ?? true;
  const nextStatus = { ...status };
  let outcomeApplied = false;
  if (success) {
    applyOutcome(nextStatus, action.outcome);
    outcomeApplied = true;
  }
  const event: AdventureInteractionEvent = { commandId, actorId, objectId, actionId, success, outcomeApplied,
    ...(check ? { check } : {}) };
  const nextState = cloneState(state);
  nextState.objects[objectId] = nextStatus;
  nextState.events.push(cloneEvent(event));
  validateExplorationState(scene, nextState);
  return { state: nextState, event: cloneEvent(event), replayed: false };
}

export function validateAdventureExplorationState(scene: AdventureBoardScene, state: AdventureExplorationState): boolean {
  try { validateExplorationState(scene, state); return true; } catch { return false; }
}

function resolveInteractionCheck(action: BoardObjectActionDefinition, actor: AdventureInteractionActor,
  random?: () => number): CheckResolution {
  const check = action.check!;
  const shared = {
    scores: actor.scores, proficiencyBonus: actor.proficiencyBonus, proficiencyGrants: actor.proficiencyGrants,
    difficultyClass: check.difficultyClass, conditionState: actor.conditionState,
    ...(check.sensoryRequirement ? { conditionContext: { sensoryRequirement: check.sensoryRequirement } } : {}),
    ...(random ? { random } : {}),
  };
  return check.type === 'skill'
    ? resolveD20Test({ ...shared, type: 'skill', skill: check.skill, ...(check.ability ? { ability: check.ability } : {}) })
    : resolveD20Test({ ...shared, type: 'ability', ability: check.ability });
}

function validateActionAvailability(action: BoardObjectActionDefinition, status: BoardObjectExplorationStatus): void {
  if (action.outcome !== 'discover' && status.discovery !== 'discovered') throw new AdventureInteractionError('O elemento ainda não foi descoberto.');
  if (action.requires === 'discovered' && status.discovery !== 'discovered') throw new AdventureInteractionError('O elemento ainda não foi descoberto.');
  if (action.requires === 'investigated' && !status.investigated) throw new AdventureInteractionError('O elemento ainda não foi investigado.');
  if (action.outcome === 'discover' && status.discovery === 'discovered') throw new AdventureInteractionError('Este elemento já foi descoberto.');
  if (action.outcome === 'investigate' && status.investigated) throw new AdventureInteractionError('Este elemento já foi investigado.');
  if (action.outcome === 'open' && status.open) throw new AdventureInteractionError('Este objeto já está aberto.');
  if (action.outcome === 'activate' && status.activated) throw new AdventureInteractionError('Este mecanismo já foi ativado.');
}

function applyOutcome(status: BoardObjectExplorationStatus, outcome: BoardObjectOutcome): void {
  switch (outcome) {
    case 'discover': status.discovery = 'discovered'; break;
    case 'investigate': status.investigated = true; break;
    case 'open': status.open = true; break;
    case 'activate': status.activated = true; break;
  }
}

function validateScene(scene: AdventureBoardScene): void {
  if (!scene || !isAdventureBoardSceneValid(scene)) throw new AdventureInteractionError('Cena inválida para exploração.');
}

function validateExplorationState(scene: AdventureBoardScene, state: AdventureExplorationState): void {
  if (!state || state.sceneId !== scene.id || !state.objects || typeof state.objects !== 'object' || !Array.isArray(state.events)) {
    throw new AdventureInteractionError('Estado de exploração não corresponde à cena.');
  }
  const ids = scene.objects.map((object) => object.id).sort();
  const statusIds = Object.keys(state.objects).sort();
  if (ids.length !== statusIds.length || ids.some((id, index) => id !== statusIds[index])) throw new AdventureInteractionError('Estado de objetos incompleto ou incompatível.');
  for (const id of ids) {
    const status = state.objects[id];
    const definition = scene.objects.find((object) => object.id === id)!;
    if (!status || !['unknown', 'discovered'].includes(status.discovery) || typeof status.investigated !== 'boolean'
      || typeof status.open !== 'boolean' || typeof status.activated !== 'boolean'
      || definition.hidden !== true && status.discovery !== 'discovered'
      || status.discovery === 'unknown' && (status.investigated || status.open || status.activated)
      || status.investigated && !definition.actions?.some((action) => action.outcome === 'investigate')
      || status.open && !definition.actions?.some((action) => action.outcome === 'open')
      || status.activated && !definition.actions?.some((action) => action.outcome === 'activate')) {
      throw new AdventureInteractionError('Estado de objeto inválido.');
    }
  }
  const commandIds = new Set<string>();
  for (const event of state.events) {
    if (!event || !validText(event.commandId) || commandIds.has(event.commandId) || !validText(event.actorId)
      || !validText(event.objectId) || !validText(event.actionId) || typeof event.success !== 'boolean' || typeof event.outcomeApplied !== 'boolean'
      || event.outcomeApplied && !event.success || event.check !== undefined && (!event.check || event.check.success !== event.success)
      || !scene.entities.some((entity) => entity.id === event.actorId && entity.kind === 'character') || !scene.objects.some((object) => object.id === event.objectId
        && object.actions?.some((action) => action.id === event.actionId))) {
      throw new AdventureInteractionError('Histórico de exploração inválido.');
    }
    commandIds.add(event.commandId);
  }
  for (const id of ids) {
    const definition = scene.objects.find((object) => object.id === id)!;
    const status = state.objects[id];
    const hasAppliedOutcome = (outcome: BoardObjectOutcome) => state.events.some((event) => event.success && event.outcomeApplied
      && event.objectId === id && definition.actions?.some((action) => action.id === event.actionId && action.outcome === outcome));
    if (definition.hidden === true && status.discovery === 'discovered' && !hasAppliedOutcome('discover')
      || status.investigated && !hasAppliedOutcome('investigate') || status.open && !hasAppliedOutcome('open')
      || status.activated && !hasAppliedOutcome('activate')) {
      throw new AdventureInteractionError('Estado do objeto não corresponde aos eventos de exploração.');
    }
  }
}

function footprintRect(scene: AdventureBoardScene, entity: BoardEntity) {
  const footprint = getTacticalCellFootprint(entity.size, scene.feetPerCell);
  return { left: entity.position.column - footprint.widthCells / 2, top: entity.position.row - footprint.heightCells / 2,
    right: entity.position.column + footprint.widthCells / 2, bottom: entity.position.row + footprint.heightCells / 2 };
}
function hasObjectLineOfSight(scene: AdventureBoardScene, actor: BoardEntity, object: BoardObject): boolean {
  const start = actor.position;
  const end = { column: object.position.column + 0.5, row: object.position.row + 0.5 };
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(end.column - start.column), Math.abs(end.row - start.row)) * 4));
  const blockers = new Set([...scene.obstacles.map((cell) => coordinateKey(cell)), ...scene.terrain
    .filter((tile) => tile.kind === 'wall').map((tile) => coordinateKey(tile))]);
  const actorBounds = footprintRect(scene, actor);
  for (let step = 1; step < steps; step++) {
    const ratio = step / steps;
    const column = Math.floor(start.column + (end.column - start.column) * ratio);
    const row = Math.floor(start.row + (end.row - start.row) * ratio);
    if (column === object.position.column && row === object.position.row) continue;
    if (column >= actorBounds.left && column + 1 <= actorBounds.right && row >= actorBounds.top && row + 1 <= actorBounds.bottom) continue;
    if (blockers.has(coordinateKey({ column, row }))) return false;
  }
  return true;
}
function coordinateKey(position: { column: number; row: number }): string { return `${position.column},${position.row}`; }
function cloneState(state: AdventureExplorationState): AdventureExplorationState {
  return { sceneId: state.sceneId, objects: Object.fromEntries(Object.entries(state.objects).map(([id, status]) => [id, { ...status }])),
    events: state.events.map(cloneEvent) };
}
function cloneEvent(event: AdventureInteractionEvent): AdventureInteractionEvent {
  return { ...event, ...(event.check ? { check: structuredClone(event.check) } : {}) };
}
function validText(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
