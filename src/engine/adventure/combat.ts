import { RandomSource, rollDiceExpression, RollMode } from '../dice/dice-engine';
import { ConditionApplication, ConditionAttackEffects, ConditionState, activeConditions, applyCondition, deriveConditionAttackEffects,
  deriveConditionMovementEffects, deriveD20ConditionEffects, expireConditions, removeConditionSource } from '../rules/conditions';
import { DamageDefenseProfile, DamageType, applyDamageWithDefenses, healHitPoints } from '../rules/hit-points-armor';
import { BoardEntity } from './board';
import { AdventureExplorationState, isBoardObjectAccessible, measureBoardObjectReach } from './exploration';
import { CombatAttackDefinition, CombatDamageComponent, CombatInitiativeResult, CombatantDefinition, CombatTurnResources,
  DeathSaveTrack, AdventureCombatState } from './combat-state';
import { hasClearBoardLineOfSight, findReachableBoardPositions, measureBoardReach, resolveBoardMovement } from './movement';
import { AdventureRuntimeState, RuntimeCommandResult, recordRuntimeCombatCommand } from './runtime';

export interface CombatAttackResolution {
  attackerId: string;
  targetId: string;
  attackId: string;
  attackName: string;
  mode: 'melee' | 'ranged';
  roll: { rolls: number[]; selected: number; mode: RollMode; total: number; natural: 1 | 20 | null };
  armorClass: number;
  hit: boolean;
  critical: boolean;
  damageRolls: Array<{ damageType: DamageType; dice: number[]; modifier: number; requested: number; applied: number; resisted: boolean; immune: boolean }>;
  hitPointsBefore: number;
  hitPointsAfter: number;
  deathSaveFailuresAdded: number;
  concentrationSave?: { dc: number; total: number; maintained: boolean };
  opportunity: boolean;
  conditionSources: Array<{ id: string; name: string }>;
}

export interface CombatMoveResolution {
  actorId: string;
  movementCostFeet: number;
  remainingMovementFeet: number;
  opportunityAttacks: CombatAttackResolution[];
  stoppedByDefeat: boolean;
}

export interface CombatAttackRollResolution {
  rolls: number[];
  selected: number;
  mode: RollMode;
  natural: 1 | 20 | null;
  total: number;
  targetArmorClass: number;
  hit: boolean;
  critical: boolean;
}

export interface CombatTurnResolution {
  previousActorId: string;
  actorId?: string;
  round: number;
  deathSave?: { actorId: string; roll: number; total: number; outcome: 'success' | 'failure' | 'critical-failure' | 'natural-twenty' | 'stable' | 'dead'; successes: number; failures: number };
  expiredConditionIds?: string[];
  status: AdventureCombatState['status'];
}

export class CombatRuleError extends Error {
  constructor(message: string) { super(message); this.name = 'CombatRuleError'; }
}

const EMPTY_DEFENSES: readonly DamageDefenseProfile[] = [];

/** Rolls initiative once, creates per-turn resources, and adds combatant state to the shared adventure runtime. */
export function startCombat(state: AdventureRuntimeState, definitions: readonly CombatantDefinition[], commandId: string,
  random: RandomSource = Math.random): RuntimeCommandResult<CombatInitiativeResult[]> {
  const operation = { definitions };
  const replay = replayCombatCommand<CombatInitiativeResult[]>(state, 'combat-started', undefined, operation, commandId);
  if (replay) return replay;
  if (state.combat?.status === 'active') throw new CombatRuleError('Já existe um combate ativo nesta cena.');
  if (!Array.isArray(definitions) || definitions.length < 2) throw new CombatRuleError('O combate precisa de ao menos dois participantes.');
  const participants: Record<string, CombatantDefinition> = Object.create(null) as Record<string, CombatantDefinition>;
  const teams = new Set<string>();
  let next = structuredClone(state);
  for (const definition of definitions) {
    validateCombatant(definition);
    if (participants[definition.id] || !next.scene.entities.some((entity) => entity.id === definition.id)) {
      throw new CombatRuleError('Cada combatente precisa corresponder a uma entidade única do tabuleiro.');
    }
    const actor = next.actors[definition.id];
    if (!actor?.hitPoints || !actor.conditions) throw new CombatRuleError('Cada combatente precisa ter PV e condições no runtime.');
    if (definition.team === 'party' && (actor.hitPoints.current <= 0 || actor.hitPoints.dead)) {
      throw new CombatRuleError('Um personagem com 0 PV não pode iniciar combate.');
    }
    participants[definition.id] = structuredClone(definition);
    teams.add(definition.team);
  }
  if (!teams.has('party') || !teams.has('hostile')) throw new CombatRuleError('É necessário incluir a equipe e ao menos um adversário.');

  const initiative = definitions.map((definition) => rollInitiative(definition, next.actors[definition.id].conditions, random));
  const definitionOrder = new Map(definitions.map((definition, index) => [definition.id, index]));
  // The definition order is the solo DM's deterministic ruling for tied initiative.
  initiative.sort((a, b) => b.total - a.total || definitionOrder.get(a.actorId)! - definitionOrder.get(b.actorId)!);
  const order = initiative.map((entry) => entry.actorId);
  const turnResources: Record<string, CombatTurnResources> = Object.create(null) as Record<string, CombatTurnResources>;
  const deathSaves: Record<string, DeathSaveTrack> = Object.create(null) as Record<string, DeathSaveTrack>;
  for (const definition of definitions) {
    turnResources[definition.id] = freshTurnResources(definition, next.actors[definition.id].conditions);
    deathSaves[definition.id] = { successes: 0, failures: 0, stable: false };
  }
  next.combat = { schemaVersion: 1, status: 'active', round: 1, initiativeOrder: order, initiative, turnIndex: 0,
    participants, turnResources, deathSaves };
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-started', undefined, operation,
    { initiative, round: 1, actorId: order[0] });
  return { ...result, result: initiative };
}

/** Resolves one Attack action or the Light-property Bonus Action attack. */
export function performCombatAttack(state: AdventureRuntimeState, attackerId: string, targetId: string, attackId: string,
  commandId: string, random: RandomSource = Math.random, requestedMode?: 'melee' | 'ranged', asBonusAction = false):
  RuntimeCommandResult<CombatAttackResolution> {
  const operation = { targetId, attackId, requestedMode: requestedMode ?? null, asBonusAction };
  const replay = replayCombatCommand<CombatAttackResolution>(state, 'combat-action', attackerId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state);
  const combat = activeCombat(next);
  requireCurrentActor(combat, attackerId);
  const attack = requireAttack(combat, attackerId, attackId);
  const resources = combat.turnResources[attackerId];
  if (asBonusAction) {
    if (!combat.participants[attackerId].bonusAttackIds.includes(attackId) || !resources.bonusActionAvailable
      || !resources.lightAttackAvailable || resources.lightAttackUsedId === attackId) {
      throw new CombatRuleError('Ação bônus de ataque indisponível: use primeiro a ação Ataque com outra arma Leve.');
    }
  } else if (!resources.actionAvailable) throw new CombatRuleError('A ação deste turno já foi usada.');
  ensureCanAct(next, attackerId);
  const resolution = resolveAttackInPlace(next, attackerId, targetId, attack, requestedMode, random, false,
    asBonusAction ? attack.bonusActionDamage : undefined);
  if (asBonusAction) {
    resources.bonusActionAvailable = false;
  } else {
    resources.actionAvailable = false;
    resources.actionSurgeActionAvailable = false;
    if (combat.participants[attackerId].lightAttackIds.includes(attackId)) {
      resources.lightAttackUsedId = attackId;
      resources.lightAttackAvailable = combat.participants[attackerId].bonusAttackIds.some((candidate) => candidate !== attackId);
    }
  }
  updateCombatOutcome(next);
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-action', attackerId, operation,
    { attack: resolution, status: next.combat!.status }, resolution.conditionSources);
  return { ...result, result: resolution };
}

/** Uses the action for Dash, Disengage, or Dodge. */
export function useCombatAction(state: AdventureRuntimeState, actorId: string, action: 'dash' | 'disengage' | 'dodge',
  commandId: string): RuntimeCommandResult<{ action: string; movementAddedFeet: number }> {
  const operation = { action };
  const replay = replayCombatCommand<{ action: string; movementAddedFeet: number }>(state, 'combat-action', actorId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state);
  const combat = activeCombat(next);
  requireCurrentActor(combat, actorId);
  ensureCanAct(next, actorId);
  const resources = combat.turnResources[actorId];
  if (!resources.actionAvailable) throw new CombatRuleError('A ação deste turno já foi usada.');
  let movementAddedFeet = 0;
  if (action === 'dash') {
    movementAddedFeet = effectiveSpeed(combat.participants[actorId], next.actors[actorId].conditions);
    resources.movementRemainingFeet += movementAddedFeet;
  } else if (action === 'disengage') resources.disengaged = true;
  else resources.dodging = true;
  resources.actionAvailable = false;
  resources.actionSurgeActionAvailable = false;
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, operation,
    { action, movementAddedFeet });
  return { ...result, result: { action, movementAddedFeet } };
}

/** Uses a supported Bonus Action: Disengage or a Light-weapon attack is handled separately. */
export function useCombatBonusAction(state: AdventureRuntimeState, actorId: string, action: 'dash' | 'disengage',
  commandId: string): RuntimeCommandResult<{ action: string; movementAddedFeet: number }> {
  const operation = { action };
  const replay = replayCombatCommand<{ action: string; movementAddedFeet: number }>(state, 'combat-action', actorId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state);
  const combat = activeCombat(next);
  requireCurrentActor(combat, actorId);
  ensureCanAct(next, actorId);
  const profile = combat.participants[actorId], resources = combat.turnResources[actorId];
  if (!profile.bonusActions.includes(action) || !resources.bonusActionAvailable) throw new CombatRuleError('Ação bônus indisponível para este combatente.');
  resources.bonusActionAvailable = false;
  let movementAddedFeet = 0;
  if (action === 'disengage') resources.disengaged = true;
  else {
    movementAddedFeet = effectiveSpeed(combat.participants[actorId], next.actors[actorId].conditions);
    resources.movementRemainingFeet += movementAddedFeet;
  }
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, operation, { action, movementAddedFeet });
  return { ...result, result: { action, movementAddedFeet } };
}

/** Uses movement from the shared board engine and resolves each opportunity attack before leaving reach. */
export function moveCombatant(state: AdventureRuntimeState, actorId: string, path: Parameters<typeof resolveBoardMovement>[2],
  commandId: string, random: RandomSource = Math.random): RuntimeCommandResult<CombatMoveResolution> {
  const operation = { path };
  const replay = replayCombatCommand<CombatMoveResolution>(state, 'combat-action', actorId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state);
  const combat = activeCombat(next);
  requireCurrentActor(combat, actorId);
  ensureCanMove(next, actorId);
  const resources = combat.turnResources[actorId], participant = combat.participants[actorId], actor = next.actors[actorId];
  const movementEffects = deriveConditionMovementEffects(actor.conditions);
  const movementCapacity = resources.movementRemainingFeet + (movementEffects.speedReductionFeet ?? 0);
  const resolved = resolveBoardMovement(next.scene, actorId, path, { speedFeet: movementCapacity, conditionState: actor.conditions,
    cannotApproachEntityIds: movementEffects.cannotApproachSourceIds });
  const opportunityAttacks: CombatAttackResolution[] = [];
  const executedPath = [path[0]];
  let previousPosition = { ...path[0] };
  let stoppedByDefeat = false;
  for (const point of path.slice(1)) {
    const fromScene = { ...next.scene, entities: next.scene.entities.map((entity) => entity.id === actorId
      ? { ...entity, position: { ...previousPosition } } : entity) };
    const toScene = { ...fromScene, entities: fromScene.entities.map((entity) => entity.id === actorId
      ? { ...entity, position: { ...point } } : entity) };
    for (const enemyId of combat.initiativeOrder) {
      if (combat.status !== 'active' || !isHostilePair(combat.participants[enemyId], participant)) continue;
      const reaction = combat.turnResources[enemyId];
      const enemy = next.actors[enemyId];
      if (!reaction?.reactionAvailable || !enemy?.hitPoints || enemy.hitPoints.current <= 0 || enemy.hitPoints.dead
        || activeConditions(enemy.conditions).has('incapacitated') || resources.disengaged
        || activeConditions(enemy.conditions).has('blinded') || activeConditions(actor.conditions).has('invisible')) continue;
      const oldActor = fromScene.entities.find((entity) => entity.id === actorId)!;
      const newActor = toScene.entities.find((entity) => entity.id === actorId)!;
      const enemyEntity = fromScene.entities.find((entity) => entity.id === enemyId)!;
      if (measureBoardReach(fromScene, enemyEntity, oldActor).distanceFeet > 5
        || measureBoardReach(toScene, enemyEntity, newActor).distanceFeet <= 5
        || !hasClearBoardLineOfSight(fromScene, enemyEntity, oldActor)) continue;
      const opportunityAttack = combat.participants[enemyId].attacks.find((item) => item.melee);
      if (!opportunityAttack) continue;
      reaction.reactionAvailable = false;
      const attackResult = resolveAttackInPlace(next, enemyId, actorId, opportunityAttack, 'melee', random, true);
      opportunityAttacks.push(attackResult);
      if (next.actors[actorId].hitPoints!.dead || next.actors[actorId].hitPoints!.current <= 0) { stoppedByDefeat = true; break; }
    }
    if (stoppedByDefeat) break;
    next.scene = { ...next.scene, entities: next.scene.entities.map((entity) => entity.id === actorId
      ? { ...entity, position: { ...point } } : entity) };
    previousPosition = { ...point };
    executedPath.push({ ...point });
  }
  const moved = executedPath.length > 1 ? resolveBoardMovement(state.scene, actorId, executedPath, { speedFeet: movementCapacity,
    conditionState: actor.conditions, cannotApproachEntityIds: movementEffects.cannotApproachSourceIds }).movement : undefined;
  const cost = moved?.movementCostFeet ?? 0;
  resources.movementRemainingFeet = Math.max(0, resources.movementRemainingFeet - cost);
  updateCombatOutcome(next);
  const resultValue: CombatMoveResolution = { actorId, movementCostFeet: cost, remainingMovementFeet: resources.movementRemainingFeet,
    opportunityAttacks, stoppedByDefeat };
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, operation, { ...resultValue },
    opportunityAttacks.flatMap((item) => item.conditionSources));
  return { ...result, result: resultValue };
}

/** Ends the current turn, advances initiative, resets resources, and rolls a downed character's death save. */
export function endCombatTurn(state: AdventureRuntimeState, commandId: string,
  random: RandomSource = Math.random): RuntimeCommandResult<CombatTurnResolution> {
  const combat = activeCombat(state);
  const previousActorId = combat.initiativeOrder[combat.turnIndex];
  const operation = { previousActorId };
  const replay = replayCombatCommand<CombatTurnResolution>(state, 'combat-turn', previousActorId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state), nextCombat = activeCombat(next);
  const previousConditions = structuredClone(next.actors[previousActorId].conditions);
  const previousTurn = (next.turnNumbers[previousActorId] ?? 0) + 1;
  next.turnNumbers[previousActorId] = previousTurn;
  next.actors[previousActorId].conditions = expireConditions(next.actors[previousActorId].conditions,
    { kind: 'turn', actorId: previousActorId, turn: previousTurn });
  const expiredConditionIds = previousConditions.applications.filter((item) => !next.actors[previousActorId].conditions.applications
    .some((nextItem) => nextItem.id === item.id)).map((item) => item.id);
  let nextIndex = nextCombat.turnIndex + 1;
  let round = nextCombat.round;
  if (nextIndex >= nextCombat.initiativeOrder.length) { nextIndex = 0; round++; }
  nextCombat.round = round;
  nextCombat.turnIndex = nextIndex;
  let actorId = nextCombat.initiativeOrder[nextIndex];
  let deathSave: CombatTurnResolution['deathSave'];
  // Skip fallen hostiles; a party member at 0 PV still receives their death-save turn.
  for (let checked = 0; checked < nextCombat.initiativeOrder.length; checked++) {
    const actor = next.actors[actorId], definition = nextCombat.participants[actorId];
    if (definition.team === 'hostile' && (!actor.hitPoints || actor.hitPoints.current === 0 || actor.hitPoints.dead)) {
      nextIndex++;
      if (nextIndex >= nextCombat.initiativeOrder.length) { nextIndex = 0; nextCombat.round++; }
      nextCombat.turnIndex = nextIndex; actorId = nextCombat.initiativeOrder[nextIndex]; continue;
    }
    if (actor.hitPoints?.current === 0 && !actor.hitPoints.dead && definition.team === 'party') {
      deathSave = resolveDeathSave(next, actorId, random);
      updateCombatOutcome(next);
      if (nextCombat.status !== 'active') break;
      if (deathSave.outcome === 'stable' || deathSave.outcome === 'dead') {
        nextIndex++;
        if (nextIndex >= nextCombat.initiativeOrder.length) { nextIndex = 0; nextCombat.round++; }
        nextCombat.turnIndex = nextIndex; actorId = nextCombat.initiativeOrder[nextIndex]; continue;
      }
    }
    nextCombat.turnResources[actorId] = freshTurnResources(definition, actor.conditions);
    break;
  }
  updateCombatOutcome(next);
  const resultValue: CombatTurnResolution = { previousActorId,
    ...(nextCombat.status === 'active' ? { actorId: nextCombat.initiativeOrder[nextCombat.turnIndex] } : {}),
    round: nextCombat.round, ...(deathSave ? { deathSave } : {}), ...(expiredConditionIds.length ? { expiredConditionIds } : {}), status: nextCombat.status };
  const expiredSources = previousConditions.applications.filter((item) => expiredConditionIds.includes(item.id)).map((item) => item.source);
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-turn', previousActorId, operation, { ...resultValue },
    [...(deathSave ? [{ id: `death-save:${deathSave.actorId}`, name: 'Salvaguarda contra a morte' }] : []), ...expiredSources]);
  return { ...result, result: resultValue };
}

/** A small solo-play decision loop: approach the nearest party member, then attack with the first legal profile. */
export function resolveBasicOpponentTurn(state: AdventureRuntimeState, commandId: string,
  random: RandomSource = Math.random): RuntimeCommandResult<{ actorId: string; steps: Array<Record<string, unknown>> }> {
  const combat = activeCombat(state);
  const actorId = combat.initiativeOrder[combat.turnIndex];
  const operation = { actorId };
  const replay = replayCombatCommand<{ actorId: string; steps: Array<Record<string, unknown>> }>(state, 'combat-turn', actorId, operation, commandId);
  if (replay) return replay;
  if (combat.participants[actorId].team !== 'hostile') throw new CombatRuleError('O turno atual não pertence a um adversário.');
  const next = structuredClone(state), nextCombat = activeCombat(next), steps: Array<Record<string, unknown>> = [];
  const actor = next.actors[actorId];
  if (!actor?.hitPoints || actor.hitPoints.current <= 0 || actor.hitPoints.dead || activeConditions(actor.conditions).has('incapacitated')) {
    const resultValue = { actorId, steps: [{ kind: 'skipped', reason: 'incapacitated' }] };
    const result = recordRuntimeCombatCommand(next, commandId, 'combat-turn', actorId, operation, resultValue);
    return { ...result, result: resultValue };
  }
  const targets = nextCombat.initiativeOrder.filter((id) => nextCombat.participants[id].team === 'party'
    && next.actors[id].hitPoints && next.actors[id].hitPoints!.current > 0 && !next.actors[id].hitPoints!.dead
    && targetCanBeAttacked(next, actorId, id));
  if (!targets.length) {
    const stableParty = nextCombat.initiativeOrder.some((id) => nextCombat.participants[id].team === 'party'
      && nextCombat.deathSaves[id]?.stable && (next.actors[id].hitPoints?.current ?? 0) === 0);
    if (stableParty) {
      // In this solo encounter, a stable character at 0 HP is not an AI target and cannot
      // take another death-save turn. End the encounter instead of cycling hostile rounds forever.
      nextCombat.status = 'defeat';
      const resultValue = { actorId, steps: [{ kind: 'skipped', reason: 'party-stabilized' }] };
      const result = recordRuntimeCombatCommand(next, commandId, 'combat-turn', actorId, operation, resultValue);
      return { ...result, result: resultValue };
    }
  }
  if (targets.length) {
    const targetId = nearestEntity(next, actorId, targets);
    const profile = nextCombat.participants[actorId];
    const actorEntity = requireEntity(next, actorId), targetEntity = requireEntity(next, targetId);
    const startingDistance = measureBoardReach(next.scene, actorEntity, targetEntity).distanceFeet;
    const rangedAttack = profile.attacks.find((item) => item.ranged);
    // A creature with Nimble Escape can use Disengage as a Bonus Action, retreat, then throw/fire if range and LOS permit.
    if (profile.bonusActions.includes('disengage') && nextCombat.turnResources[actorId].bonusActionAvailable
      && nextCombat.turnResources[actorId].movementRemainingFeet > 0 && startingDistance <= 5 && rangedAttack?.ranged) {
      const effects = deriveConditionMovementEffects(next.actors[actorId].conditions);
      const retreat = findReachableBoardPositions(next.scene, actorId, {
        speedFeet: effectiveSpeed(profile, next.actors[actorId].conditions) + effects.speedReductionFeet,
        conditionState: next.actors[actorId].conditions, cannotApproachEntityIds: effects.cannotApproachSourceIds,
      }).map((path) => {
        const movedActor = entityAfterPath(next.scene, actorId, path.path.at(-1)!);
        const movedScene = sceneAfterPath(next.scene, path.path);
        const movedTarget = movedScene.entities.find((item) => item.id === targetId)!;
        return { path, distance: measureBoardReach(movedScene, movedActor, movedTarget).distanceFeet,
          clear: hasClearBoardLineOfSight(movedScene, movedActor, movedTarget) };
      }).filter((item) => item.distance > startingDistance && item.distance <= rangedAttack.ranged!.normalRangeFeet && item.clear)
        .sort((a, b) => b.distance - a.distance || a.path.movementCostFeet - b.path.movementCostFeet)[0];
      if (retreat) {
        nextCombat.turnResources[actorId].bonusActionAvailable = false;
        nextCombat.turnResources[actorId].disengaged = true;
        next.scene = sceneAfterPath(next.scene, retreat.path.path);
        nextCombat.turnResources[actorId].movementRemainingFeet = retreat.path.remainingMovementFeet;
        steps.push({ kind: 'bonus-action', action: 'disengage' },
          { kind: 'move', path: retreat.path.path, movementCostFeet: retreat.path.movementCostFeet, reason: 'nimble-escape' });
      }
    }
    let attack = chooseAttack(next, actorId, targetId);
    if (!attack && nextCombat.turnResources[actorId].actionAvailable) {
      const movementEffects = deriveConditionMovementEffects(next.actors[actorId].conditions);
      const reachable = findReachableBoardPositions(next.scene, actorId, {
        speedFeet: effectiveSpeed(nextCombat.participants[actorId], next.actors[actorId].conditions) + movementEffects.speedReductionFeet,
        conditionState: next.actors[actorId].conditions, cannotApproachEntityIds: movementEffects.cannotApproachSourceIds });
      const candidates = reachable.map((path) => ({ path, distance: measureBoardReach(sceneAfterPath(next.scene, path.path),
        entityAfterPath(next.scene, actorId, path.path.at(-1)!), next.scene.entities.find((item) => item.id === targetId)!).distanceFeet }))
        .filter((item) => item.distance < measureBoardReach(next.scene, next.scene.entities.find((item) => item.id === actorId)!, next.scene.entities.find((item) => item.id === targetId)!).distanceFeet)
        .sort((a, b) => a.distance - b.distance || a.path.movementCostFeet - b.path.movementCostFeet);
      if (candidates.length) {
        const chosen = candidates[0].path;
        next.scene = sceneAfterPath(next.scene, chosen.path);
        nextCombat.turnResources[actorId].movementRemainingFeet = chosen.remainingMovementFeet;
        steps.push({ kind: 'move', path: chosen.path, movementCostFeet: chosen.movementCostFeet });
        attack = chooseAttack(next, actorId, targetId);
      }
      if (!attack && nextCombat.turnResources[actorId].actionAvailable) {
        nextCombat.turnResources[actorId].movementRemainingFeet += effectiveSpeed(nextCombat.participants[actorId], next.actors[actorId].conditions);
        nextCombat.turnResources[actorId].actionAvailable = false;
        steps.push({ kind: 'dash' });
        const extra = findReachableBoardPositions(next.scene, actorId, { speedFeet: nextCombat.turnResources[actorId].movementRemainingFeet + movementEffects.speedReductionFeet,
          conditionState: next.actors[actorId].conditions, cannotApproachEntityIds: movementEffects.cannotApproachSourceIds });
        const approach = extra.map((path) => ({ path, distance: measureBoardReach(sceneAfterPath(next.scene, path.path),
          entityAfterPath(next.scene, actorId, path.path.at(-1)!), next.scene.entities.find((item) => item.id === targetId)!).distanceFeet }))
          .filter((item) => item.distance < measureBoardReach(next.scene, next.scene.entities.find((item) => item.id === actorId)!, next.scene.entities.find((item) => item.id === targetId)!).distanceFeet)
          .sort((a, b) => a.distance - b.distance || a.path.movementCostFeet - b.path.movementCostFeet)[0];
        if (approach) {
          next.scene = sceneAfterPath(next.scene, approach.path.path);
          nextCombat.turnResources[actorId].movementRemainingFeet = approach.path.remainingMovementFeet;
          steps.push({ kind: 'dash-move', path: approach.path.path, movementCostFeet: approach.path.movementCostFeet });
        }
      }
    }
    if (attack && nextCombat.turnResources[actorId].actionAvailable) {
      const result = resolveAttackInPlace(next, actorId, targetId, attack, attack.melee && measureBoardReach(next.scene,
        next.scene.entities.find((item) => item.id === actorId)!, next.scene.entities.find((item) => item.id === targetId)!).distanceFeet <= attack.melee.reachFeet
          ? 'melee' : 'ranged', random, false);
      nextCombat.turnResources[actorId].actionAvailable = false;
      steps.push({ kind: 'attack', result });
    }
  }
  updateCombatOutcome(next);
  const resultValue = { actorId, steps };
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-turn', actorId, operation, resultValue,
    steps.flatMap((step) => isAttackStep(step) ? step.result.conditionSources : []));
  return { ...result, result: resultValue };
}

/** Applies a validated healing effect through the shared F03 hit-point engine. */
export function applyCombatHealing(state: AdventureRuntimeState, targetId: string, amount: number,
  source: { id: string; name: string }, commandId: string): RuntimeCommandResult<{ targetId: string; restored: number; hitPoints: number }> {
  const operation = { targetId, amount, source };
  const replay = replayCombatCommand<{ targetId: string; restored: number; hitPoints: number }>(state, 'combat-action', targetId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state), combat = activeCombat(next), actor = next.actors[targetId];
  if (!Number.isSafeInteger(amount) || amount < 0 || !validSource(source) || !actor?.hitPoints) throw new CombatRuleError('Efeito de cura inválido ou alvo sem PV.');
  const result = healHitPoints(actor.hitPoints, amount);
  actor.hitPoints = result.track;
  if (result.track.current > 0) {
    const unconscious = actor.conditions.applications.find((item) => item.condition === 'unconscious' && item.id === `combat-zero:${targetId}`);
    if (unconscious) actor.conditions = removeConditionSource(actor.conditions, unconscious.id);
    const saves = combat.deathSaves[targetId];
    saves.successes = 0; saves.failures = 0; saves.stable = false;
  }
  updateCombatOutcome(next);
  const resultValue = { targetId, restored: result.restored, hitPoints: result.track.current };
  const recorded = recordRuntimeCombatCommand(next, commandId, 'combat-action', targetId, operation, resultValue, [source]);
  return { ...recorded, result: resultValue };
}

/** Ends a solo encounter only at an open, reachable scene door; leaving reach requires prior Disengage. */
export function escapeCombat(state: AdventureRuntimeState, actorId: string, doorId: string,
  exploration: AdventureExplorationState, commandId: string): RuntimeCommandResult<{ actorId: string; doorId: string; status: 'escaped' }> {
  const operation = { doorId, explorationSceneId: exploration?.sceneId };
  const replay = replayCombatCommand<{ actorId: string; doorId: string; status: 'escaped' }>(state, 'combat-action', actorId, operation, commandId);
  if (replay) return replay;
  const next = structuredClone(state), combat = activeCombat(next);
  requireCurrentActor(combat, actorId);
  if (combat.participants[actorId].team !== 'party' || !next.actors[actorId].hitPoints || next.actors[actorId].hitPoints!.current <= 0) {
    throw new CombatRuleError('Somente um personagem ativo pode fugir do combate.');
  }
  ensureCanAct(next, actorId);
  const door = next.scene.objects.find((item) => item.id === doorId && item.kind === 'door');
  const status = exploration?.objects?.[doorId];
  if (!door || exploration.sceneId !== next.scene.id || !status?.open) throw new CombatRuleError('A saída precisa ser uma porta aberta nesta cena.');
  const entity = requireEntity(next, actorId);
  if (!measureBoardObjectReach(next.scene, entity, door).adjacent || !isBoardObjectAccessible(next.scene, entity, door, 5)) {
    throw new CombatRuleError('A saída está fora do alcance ou bloqueada.');
  }
  if (!combat.turnResources[actorId].disengaged && hostileWithinFiveFeet(next, actorId)) {
    throw new CombatRuleError('Um adversário ainda ameaça o personagem; Desengaje ou saia do alcance antes de fugir.');
  }
  combat.status = 'escaped'; combat.escapedActorId = actorId;
  const resultValue = { actorId, doorId, status: 'escaped' as const };
  const result = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, operation, resultValue,
    [{ id: door.id, name: door.name }]);
  return { ...result, result: resultValue };
}

export function combatTurnActor(state: AdventureRuntimeState): string | undefined {
  return state.combat?.status === 'active' ? state.combat.initiativeOrder[state.combat.turnIndex] : undefined;
}

export function currentCombatResources(state: AdventureRuntimeState, actorId: string): CombatTurnResources | undefined {
  const resources = state.combat?.turnResources[actorId];
  return resources ? structuredClone(resources) : undefined;
}

function resolveAttackInPlace(state: AdventureRuntimeState, attackerId: string, targetId: string, attack: CombatAttackDefinition,
  requestedMode: 'melee' | 'ranged' | undefined, random: RandomSource, opportunity: boolean,
  damageOverride?: CombatDamageComponent[]): CombatAttackResolution {
  const combat = activeCombat(state), attackerProfile = combat.participants[attackerId], targetProfile = combat.participants[targetId];
  const attackerActor = state.actors[attackerId], targetActor = state.actors[targetId];
  const attackerEntity = requireEntity(state, attackerId), targetEntity = requireEntity(state, targetId);
  if (!targetProfile || !targetActor?.hitPoints || targetActor.hitPoints.dead
    || targetActor.hitPoints.current <= 0 && targetProfile.team !== 'party'
    || !isHostilePair(attackerProfile, targetProfile)) throw new CombatRuleError('Alvo inválido, fora do combate ou derrotado.');
  if (!targetCanBeAttacked(state, attackerId, targetId)) throw new CombatRuleError('O alvo não pode ser atacado por este combatente.');
  const distance = measureBoardReach(state.scene, attackerEntity, targetEntity).distanceFeet;
  const mode = requestedMode ?? (attack.melee && distance <= attack.melee.reachFeet ? 'melee' : 'ranged');
  if (!hasClearBoardLineOfSight(state.scene, attackerEntity, targetEntity)) throw new CombatRuleError('Um obstáculo bloqueia a linha até o alvo.');
  if (mode === 'melee') {
    if (!attack.melee || distance > attack.melee.reachFeet) throw new CombatRuleError('O alvo está fora do alcance corpo a corpo.');
  } else {
    if (!attack.ranged || distance > attack.ranged.longRangeFeet) throw new CombatRuleError('O alvo está além do alcance do ataque à distância.');
  }
  // Attacks beyond long range were rejected above; attacks between normal and long range take Disadvantage below.

  const attackRoll = resolveCombatAttackRollInContext(state, attackerId, targetId, attack, mode, distance, random);
  const natural = attackRoll.natural;
  const total = attackRoll.total;
  const critical = attackRoll.critical;
  const hit = attackRoll.hit;
  const before = targetActor.hitPoints.current;
  const damageRolls: CombatAttackResolution['damageRolls'] = [];
  const concentration = attackerActor.concentration;
  let deathSaveFailuresAdded = 0;
  if (hit) {
    const components = [...(damageOverride ?? attack.damage)];
    if (!damageOverride && concentration?.spellId === 'spells.hunters-mark' && concentration.targetId === targetId) {
      components.push({ diceCount: 1, dieSides: 6, modifier: 0, damageType: 'force' });
    }
    for (const component of components) {
      const count = component.diceCount * (critical ? 2 : 1);
      const roll = count ? rollDiceExpression(`${count}d${component.dieSides}`, 'normal', random) : undefined;
      const requested = Math.max(0, (roll?.total ?? 0) + component.modifier);
      const defense = defenseProfile(targetProfile);
      const damage = applyDamageWithDefenses(targetActor.hitPoints, requested, component.damageType, targetActor.conditions,
        defense ? [defense] : EMPTY_DEFENSES);
      targetActor.hitPoints = damage.track;
      const wasAtZero = before === 0;
      if (wasAtZero && requested > 0 && !targetActor.hitPoints.dead && targetProfile.team === 'party') {
        const saves = combat.deathSaves[targetId];
        deathSaveFailuresAdded += critical ? 2 : 1;
        saves.failures = Math.min(3, saves.failures + (critical ? 2 : 1));
        saves.stable = false;
        if (saves.failures >= 3) targetActor.hitPoints.dead = true;
      }
      damageRolls.push({ damageType: component.damageType, dice: roll?.rolls ?? [], modifier: component.modifier,
        requested, applied: damage.damageAfterMitigation, resisted: damage.resistanceSources.length > 0,
        immune: damage.immunitySources.length > 0 });
    }
    if (targetActor.hitPoints.current === 0 && !targetActor.hitPoints.dead) {
      if (targetProfile.team === 'hostile') targetActor.hitPoints.dead = true;
      else applyCombatUnconscious(targetActor.conditions, targetId);
    }
  }
  let concentrationSave: CombatAttackResolution['concentrationSave'];
  const concentrationDamage = damageRolls.reduce((sum, item) => sum + item.applied, 0);
  if (hit && concentrationDamage > 0 && targetActor.concentration) {
    const dc = Math.max(10, Math.floor(concentrationDamage / 2));
    const die = rollDiceExpression('1d20', 'normal', random);
    const total = die.total + (targetProfile.savingThrows?.constitution ?? 0);
    const maintained = total >= dc;
    if (!maintained) targetActor.concentration = undefined;
    concentrationSave = { dc, total, maintained };
  }
  return { attackerId, targetId, attackId: attack.id, attackName: attack.name, mode,
    roll: { rolls: attackRoll.rolls, selected: attackRoll.selected, mode: attackRoll.mode, total, natural }, armorClass: targetProfile.armorClass, hit, critical,
    damageRolls, hitPointsBefore: before, hitPointsAfter: targetActor.hitPoints.current, deathSaveFailuresAdded, opportunity, ...(concentrationSave ? { concentrationSave } : {}),
    conditionSources: attackRoll.conditionSources };
}

/** Resolves the shared attack-roll modifiers for spell attacks that do not use a weapon profile. */
export function resolveCombatSpellAttackRoll(state: AdventureRuntimeState, attackerId: string, targetId: string,
  attack: CombatAttackDefinition, random: RandomSource = Math.random): CombatAttackRollResolution {
  const combat = activeCombat(state), attackerProfile = combat.participants[attackerId], targetProfile = combat.participants[targetId];
  const attackerActor = state.actors[attackerId], targetActor = state.actors[targetId];
  const attackerEntity = requireEntity(state, attackerId), targetEntity = requireEntity(state, targetId);
  if (!attackerProfile || !targetProfile || !attackerActor || !targetActor?.hitPoints || targetActor.hitPoints.dead
    || targetActor.hitPoints.current <= 0 || !isHostilePair(attackerProfile, targetProfile)
    || !targetCanBeAttacked(state, attackerId, targetId)) throw new CombatRuleError('Alvo inválido, fora do combate ou derrotado.');
  if (!attack.ranged) throw new CombatRuleError('O ataque mágico exige alcance à distância.');
  const distance = measureBoardReach(state.scene, attackerEntity, targetEntity).distanceFeet;
  if (distance > attack.ranged.longRangeFeet || !hasClearBoardLineOfSight(state.scene, attackerEntity, targetEntity)) {
    throw new CombatRuleError('Alvo fora de alcance ou sem linha desobstruída.');
  }
  return resolveCombatAttackRollInContext(state, attackerId, targetId, attack, 'ranged', distance, random);
}

function resolveCombatAttackRollInContext(state: AdventureRuntimeState, attackerId: string, targetId: string, attack: CombatAttackDefinition,
  mode: 'melee' | 'ranged', distance: number, random: RandomSource): CombatAttackRollResolution & { conditionSources: Array<{ id: string; name: string }> } {
  const combat = state.combat!, attackerProfile = combat.participants[attackerId], targetProfile = combat.participants[targetId];
  const attackerActor = state.actors[attackerId], targetActor = state.actors[targetId];
  const conditionEffects = deriveConditionAttackEffects(attackerActor.conditions, targetActor.conditions, {
    targetId, distanceFeet: distance, ranged: mode === 'ranged', targetCanSeeInvisible: !!targetProfile.canSeeInvisible,
    visibleFearSourceIds: visibleConditionSources(state, attackerId, 'frightened'),
  });
  const advantage = [...conditionEffects.advantage];
  const disadvantage = [...conditionEffects.disadvantage, ...(attack.disadvantageSources ?? [])];
  if (mode === 'ranged' && distance > attack.ranged!.normalRangeFeet) disadvantage.push({ id: 'range:long', name: 'Alcance longo' });
  if (mode === 'ranged' && hostileWithinFiveFeet(state, attackerId)) disadvantage.push({ id: 'ranged:enemy-within-five-feet', name: 'Adversário a até 5 pés' });
  if (targetCanSeeAttacker(state, targetId, attackerId) && combat.turnResources[targetId]?.dodging) disadvantage.push({ id: `dodge:${targetId}`, name: 'Alvo esquivando' });
  if (activeConditions(targetActor.conditions).has('invisible') && !attackerProfile.canSeeInvisible) {
    disadvantage.push({ id: `condition:invisible:${targetId}`, name: 'Alvo invisível' });
  }
  const modeRoll: RollMode = advantage.length && disadvantage.length ? 'normal'
    : advantage.length ? 'advantage' : disadvantage.length ? 'disadvantage' : 'normal';
  const d20 = rollDiceExpression('1d20', modeRoll, random);
  const natural = d20.naturalResult;
  const total = d20.total + attack.attackBonus + conditionEffects.modifiers.reduce((sum, modifier) => sum + modifier.amount, 0);
  const paralyzedOrUnconscious = (['paralyzed', 'unconscious'] as const).some((condition) => activeConditions(targetActor.conditions).has(condition));
  const critical = natural === 20 || (natural !== 1 && paralyzedOrUnconscious && distance <= 5 && mode === 'melee' && total >= targetProfile.armorClass);
  const hit = natural === 20 || natural !== 1 && total >= targetProfile.armorClass;
  return { rolls: d20.rolls, selected: d20.kept[0], mode: modeRoll, natural, total, targetArmorClass: targetProfile.armorClass, hit, critical,
    conditionSources: [...conditionEffects.advantage, ...conditionEffects.disadvantage, ...conditionEffects.modifiers.flatMap((item) => item.sources)]
      .map(({ id, name }) => ({ id, name })) };
}

function resolveDeathSave(state: AdventureRuntimeState, actorId: string, random: RandomSource): NonNullable<CombatTurnResolution['deathSave']> {
  const combat = activeCombat(state), actor = state.actors[actorId], saves = combat.deathSaves[actorId];
  if (saves.stable) return { actorId, roll: 0, total: 0, outcome: 'stable', successes: saves.successes, failures: saves.failures };
  const effects = deriveD20ConditionEffects(actor.conditions, { testType: 'saving-throw', ability: 'constitution' });
  const advantage = effects.advantage.length > 0, disadvantage = effects.disadvantage.length > 0;
  const mode: RollMode = advantage && disadvantage ? 'normal' : advantage ? 'advantage' : disadvantage ? 'disadvantage' : 'normal';
  const die = rollDiceExpression('1d20', mode, random), roll = die.kept[0];
  const modifier = effects.modifiers.reduce((sum, item) => sum + item.amount, 0);
  const total = roll + modifier;
  let outcome: NonNullable<CombatTurnResolution['deathSave']>['outcome'];
  if (roll === 20) {
    actor.hitPoints!.current = 1; actor.hitPoints!.dead = false; saves.successes = 0; saves.failures = 0; saves.stable = false;
    const unconscious = actor.conditions.applications.find((item) => item.condition === 'unconscious' && item.id === `combat-zero:${actorId}`);
    if (unconscious) state.actors[actorId].conditions = removeConditionSource(actor.conditions, unconscious.id);
    outcome = 'natural-twenty';
  } else if (roll === 1) {
    saves.failures = Math.min(3, saves.failures + 2); outcome = 'critical-failure';
  } else if (total >= 10) {
    saves.successes = Math.min(3, saves.successes + 1); outcome = 'success';
  } else {
    saves.failures = Math.min(3, saves.failures + 1); outcome = 'failure';
  }
  if (saves.failures >= 3) { actor.hitPoints!.dead = true; outcome = 'dead'; }
  else if (saves.successes >= 3) { saves.stable = true; outcome = 'stable'; }
  return { actorId, roll, total, outcome, successes: saves.successes, failures: saves.failures };
}

function rollInitiative(definition: CombatantDefinition, conditions: ConditionState, random: RandomSource): CombatInitiativeResult {
  const effects = deriveD20ConditionEffects(conditions, { testType: 'ability', ability: 'dexterity' });
  const hasAdvantage = effects.advantage.length > 0, hasDisadvantage = effects.disadvantage.length > 0;
  const mode: RollMode = hasAdvantage && hasDisadvantage ? 'normal' : hasAdvantage ? 'advantage' : hasDisadvantage ? 'disadvantage' : 'normal';
  const roll = rollDiceExpression('1d20', mode, random), selected = roll.kept[0];
  const modifier = definition.initiativeModifier + effects.modifiers.reduce((sum, item) => sum + item.amount, 0);
  return { actorId: definition.id, rolls: roll.rolls, mode, selected, modifier, total: selected + modifier };
}

function freshTurnResources(definition: CombatantDefinition, conditions: ConditionState): CombatTurnResources {
  return { actionAvailable: true, bonusActionAvailable: true, reactionAvailable: true,
    movementRemainingFeet: effectiveSpeed(definition, conditions), disengaged: false, dodging: false, lightAttackAvailable: false };
}

function effectiveSpeed(definition: CombatantDefinition, conditions: ConditionState): number {
  const effects = deriveConditionMovementEffects(conditions);
  return effects.speedIsZero ? 0 : Math.max(0, definition.speedFeet - effects.speedReductionFeet);
}

function ensureCanAct(state: AdventureRuntimeState, actorId: string): void {
  const actor = state.actors[actorId];
  if (!actor?.hitPoints || actor.hitPoints.current <= 0 || actor.hitPoints.dead || activeConditions(actor.conditions).has('incapacitated')) {
    throw new CombatRuleError('Este combatente está incapacitado e não pode agir.');
  }
}

function ensureCanMove(state: AdventureRuntimeState, actorId: string): void {
  ensureCanAct(state, actorId);
  if (activeConditions(state.actors[actorId].conditions).has('grappled') || state.combat!.turnResources[actorId].movementRemainingFeet <= 0) {
    throw new CombatRuleError('Este combatente não tem deslocamento disponível.');
  }
}

function requireCurrentActor(combat: AdventureCombatState, actorId: string): void {
  if (combat.initiativeOrder[combat.turnIndex] !== actorId) throw new CombatRuleError('Não é o turno deste combatente.');
}

function requireAttack(combat: AdventureCombatState, actorId: string, attackId: string): CombatAttackDefinition {
  const attack = combat.participants[actorId]?.attacks.find((item) => item.id === attackId);
  if (!attack) throw new CombatRuleError('Ataque não disponível para este combatente.');
  return attack;
}

function activeCombat(state: AdventureRuntimeState): AdventureCombatState {
  if (!state.combat || state.combat.status !== 'active') throw new CombatRuleError('Não há combate ativo.');
  return state.combat;
}

function targetCanBeAttacked(state: AdventureRuntimeState, attackerId: string, targetId: string): boolean {
  const target = state.actors[targetId], attacker = state.actors[attackerId];
  if (!target || !attacker) return false;
  const charmer = attacker.conditions.applications.find((item) => item.condition === 'charmed'
    && item.source.responsibleActorId === targetId);
  if (charmer) return false;
  if (activeConditions(target.conditions).has('invisible') && !state.combat!.participants[attackerId].canSeeInvisible) return true;
  return true;
}

function visibleConditionSources(state: AdventureRuntimeState, actorId: string, condition: 'frightened'): string[] {
  const sourceIds = state.actors[actorId].conditions.applications.filter((item) => item.condition === condition)
    .map((item) => item.source.responsibleActorId ?? item.source.id);
  return sourceIds.filter((id) => {
    const entity = state.scene.entities.find((item) => item.id === id), actorEntity = state.scene.entities.find((item) => item.id === actorId);
    return !!entity && !!actorEntity && hasClearBoardLineOfSight(state.scene, actorEntity, entity);
  });
}

function hostileWithinFiveFeet(state: AdventureRuntimeState, actorId: string): boolean {
  const combat = state.combat!, entity = requireEntity(state, actorId);
  return combat.initiativeOrder.some((id) => isHostilePair(combat.participants[actorId], combat.participants[id])
    && state.actors[id].hitPoints?.current! > 0 && !activeConditions(state.actors[id].conditions).has('incapacitated')
    && measureBoardReach(state.scene, entity, requireEntity(state, id)).distanceFeet <= 5
    && targetCanSeeAttacker(state, id, actorId));
}

function targetCanSeeAttacker(state: AdventureRuntimeState, targetId: string, attackerId: string): boolean {
  const target = state.actors[targetId];
  return !activeConditions(target.conditions).has('blinded')
    && (!activeConditions(state.actors[attackerId].conditions).has('invisible') || !!state.combat?.participants[targetId].canSeeInvisible)
    && hasClearBoardLineOfSight(state.scene, requireEntity(state, targetId), requireEntity(state, attackerId));
}

function defenseProfile(definition: CombatantDefinition): DamageDefenseProfile | undefined {
  if (!definition.damageResistances.length && !definition.damageImmunities.length && !definition.damageVulnerabilities.length) return undefined;
  return { source: definition.defenseSource ?? { id: definition.id, name: definition.name },
    ...(definition.damageResistances.length ? { resistances: definition.damageResistances } : {}),
    ...(definition.damageImmunities.length ? { immunities: definition.damageImmunities } : {}),
    ...(definition.damageVulnerabilities.length ? { vulnerabilities: definition.damageVulnerabilities } : {}) };
}

function applyCombatUnconscious(conditions: ConditionState, actorId: string): void {
  const application: ConditionApplication = { id: `combat-zero:${actorId}`, condition: 'unconscious',
    source: { id: 'combat-zero-hit-points', name: '0 pontos de vida' }, duration: { kind: 'indefinite' } };
  conditions.applications = applyCondition(conditions, application).applications;
}

function updateCombatOutcome(state: AdventureRuntimeState): void {
  const combat = state.combat!;
  if (combat.status !== 'active') return;
  const livingHostile = Object.values(combat.participants).some((item) => item.team === 'hostile'
    && (state.actors[item.id].hitPoints?.current ?? 0) > 0 && !state.actors[item.id].hitPoints?.dead);
  const livingParty = Object.values(combat.participants).some((item) => item.team === 'party'
    && !state.actors[item.id].hitPoints?.dead);
  if (!livingHostile) combat.status = 'victory';
  else if (!livingParty) combat.status = 'defeat';
}

function nearestEntity(state: AdventureRuntimeState, actorId: string, targets: readonly string[]): string {
  const actor = requireEntity(state, actorId);
  return [...targets].sort((a, b) => measureBoardReach(state.scene, actor, requireEntity(state, a)).distanceFeet
    - measureBoardReach(state.scene, actor, requireEntity(state, b)).distanceFeet || a.localeCompare(b))[0];
}

function chooseAttack(state: AdventureRuntimeState, actorId: string, targetId: string): CombatAttackDefinition | undefined {
  const actor = requireEntity(state, actorId), target = requireEntity(state, targetId), distance = measureBoardReach(state.scene, actor, target).distanceFeet;
  return state.combat!.participants[actorId].attacks.find((attack) => attack.melee && distance <= attack.melee.reachFeet)
    ?? state.combat!.participants[actorId].attacks.find((attack) => attack.ranged && distance <= attack.ranged.longRangeFeet
      && hasClearBoardLineOfSight(state.scene, actor, target));
}

function sceneAfterPath(scene: AdventureRuntimeState['scene'], path: readonly { column: number; row: number }[]): AdventureRuntimeState['scene'] {
  const actorId = path.length ? scene.entities.find((entity) => entity.position.column === path[0].column && entity.position.row === path[0].row)?.id : undefined;
  if (!actorId) return scene;
  return { ...scene, entities: scene.entities.map((entity) => entity.id === actorId ? { ...entity, position: { ...path.at(-1)! } } : entity) };
}

function entityAfterPath(scene: AdventureRuntimeState['scene'], actorId: string, position: { column: number; row: number }): BoardEntity {
  const entity = scene.entities.find((item) => item.id === actorId)!;
  return { ...entity, position: { ...position } };
}

function requireEntity(state: AdventureRuntimeState, actorId: string): BoardEntity {
  const entity = state.scene.entities.find((item) => item.id === actorId);
  if (!entity) throw new CombatRuleError('Combatente não está presente na cena.');
  return entity;
}

function isHostilePair(first: CombatantDefinition | undefined, second: CombatantDefinition | undefined): boolean {
  return !!first && !!second && first.team !== second.team && first.team !== 'neutral' && second.team !== 'neutral';
}

function replayCombatCommand<T>(state: AdventureRuntimeState, kind: 'combat-started' | 'combat-action' | 'combat-turn', actorId: string | undefined,
  operation: unknown, commandId: string): RuntimeCommandResult<T> | undefined {
  if (!commandId?.trim()) throw new CombatRuleError('ID de comando obrigatório.');
  const signature = JSON.stringify([kind, actorId, operation]);
  const event = state.events.find((item) => item.commandId === commandId);
  if (!event) return undefined;
  if (event.signature !== signature) throw new CombatRuleError('ID de comando já usado com outra operação.');
  const eventResult = event.details['result'] as Record<string, unknown> | undefined;
  const result = kind === 'combat-started' ? eventResult?.['initiative']
    : kind === 'combat-action' ? eventResult?.['attack'] ?? eventResult
      : eventResult;
  return { state: structuredClone(state), result: structuredClone(result) as T, event: structuredClone(event), replayed: true };
}

function validateCombatant(profile: CombatantDefinition): void {
  if (!profile || typeof profile.id !== 'string' || !profile.id.trim() || !Array.isArray(profile.attacks)
    || !Array.isArray(profile.damageResistances) || !Array.isArray(profile.damageImmunities) || !Array.isArray(profile.damageVulnerabilities)) {
    throw new CombatRuleError('Perfil de combatente inválido.');
  }
}

function validSource(source: unknown): source is { id: string; name: string } {
  return !!source && typeof source === 'object' && typeof (source as { id?: unknown }).id === 'string'
    && !!(source as { id: string }).id.trim() && typeof (source as { name?: unknown }).name === 'string'
    && !!(source as { name: string }).name.trim();
}

function isAttackStep(step: Record<string, unknown>): step is Record<string, unknown> & { result: CombatAttackResolution } {
  return step['kind'] === 'attack' && !!step['result'] && typeof step['result'] === 'object';
}
