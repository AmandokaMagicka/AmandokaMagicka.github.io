import { ConditionId } from '../rules/conditions';
import { DamageType, DAMAGE_TYPES } from '../rules/hit-points-armor';
import { AbilityName } from '../rules/abilities';

export type CombatTeam = 'party' | 'hostile' | 'neutral';
export type CombatStatus = 'active' | 'victory' | 'defeat' | 'escaped';
export type CombatBonusAction = 'dash' | 'disengage';

export interface CombatDamageComponent {
  diceCount: number;
  dieSides: 4 | 6 | 8 | 10 | 12 | 20 | 100;
  modifier: number;
  damageType: DamageType;
}

export interface CombatAttackDefinition {
  id: string;
  name: string;
  attackBonus: number;
  damage: CombatDamageComponent[];
  bonusActionDamage?: CombatDamageComponent[];
  melee?: { reachFeet: number };
  ranged?: { normalRangeFeet: number; longRangeFeet: number };
  /** Optional provenance for a supported disadvantage, such as an unmet Heavy prerequisite. */
  disadvantageSources?: Array<{ id: string; name: string }>;
}

/** Static, explicitly executable combat data for one participant. */
export interface CombatantDefinition {
  id: string;
  name: string;
  team: CombatTeam;
  armorClass: number;
  initiativeModifier: number;
  speedFeet: number;
  attacks: CombatAttackDefinition[];
  bonusActions: CombatBonusAction[];
  /** Attack IDs that may be used as a Light-weapon Bonus Action attack. */
  bonusAttackIds: string[];
  lightAttackIds: string[];
  damageResistances: DamageType[];
  damageImmunities: DamageType[];
  damageVulnerabilities: DamageType[];
  conditionImmunities: ConditionId[];
  defenseSource?: { id: string; name: string };
  canSeeInvisible?: boolean;
  /** Audited creature save modifiers; omitted abilities use their Constitution/other ability modifier only when supplied by the profile. */
  savingThrows?: Partial<Record<AbilityName, number>>;
}

export interface CombatInitiativeResult {
  actorId: string;
  rolls: number[];
  mode: 'normal' | 'advantage' | 'disadvantage';
  selected: number;
  modifier: number;
  total: number;
}

export interface CombatTurnResources {
  actionAvailable: boolean;
  bonusActionAvailable: boolean;
  reactionAvailable: boolean;
  movementRemainingFeet: number;
  disengaged: boolean;
  dodging: boolean;
  lightAttackAvailable: boolean;
  lightAttackUsedId?: string;
  /** An Action Surge action is usable only by non-Magic actions. */
  actionSurgeActionAvailable?: boolean;
}

export interface DeathSaveTrack {
  successes: number;
  failures: number;
  stable: boolean;
}

/** All values are plain serializable data; hit points and conditions live on AdventureRuntimeActor. */
export interface AdventureCombatState {
  schemaVersion: 1;
  status: CombatStatus;
  round: number;
  initiativeOrder: string[];
  initiative: CombatInitiativeResult[];
  turnIndex: number;
  participants: Record<string, CombatantDefinition>;
  turnResources: Record<string, CombatTurnResources>;
  deathSaves: Record<string, DeathSaveTrack>;
  escapedActorId?: string;
}

export class CombatStateError extends Error {
  constructor(message: string) { super(message); this.name = 'CombatStateError'; }
}

export function validateCombatState(state: AdventureCombatState): void {
  if (!state || state.schemaVersion !== 1 || !['active', 'victory', 'defeat', 'escaped'].includes(state.status)
    || !Number.isSafeInteger(state.round) || state.round < 1 || !Array.isArray(state.initiativeOrder)
    || state.initiativeOrder.length < 2 || !Array.isArray(state.initiative) || !state.participants || !state.turnResources || !state.deathSaves) {
    throw new CombatStateError('Estado de combate inválido.');
  }
  const participantIds = Object.keys(state.participants);
  if (new Set(participantIds).size !== participantIds.length || participantIds.length !== state.initiativeOrder.length
    || new Set(state.initiativeOrder).size !== participantIds.length
    || participantIds.some((id) => !state.initiativeOrder.includes(id) || !Object.hasOwn(state.turnResources, id) || !Object.hasOwn(state.deathSaves, id))
    || Object.keys(state.turnResources).length !== participantIds.length || Object.keys(state.deathSaves).length !== participantIds.length) {
    throw new CombatStateError('Participantes, ordem e recursos de combate não correspondem.');
  }
  const teams = new Set<CombatTeam>();
  for (const [id, participant] of Object.entries(state.participants)) {
    validateCombatant(participant);
    if (participant.id !== id) throw new CombatStateError('Identificador do participante inconsistente.');
    teams.add(participant.team);
    const resources = state.turnResources[id];
    const saves = state.deathSaves[id];
    if (!resources || typeof resources.actionAvailable !== 'boolean' || typeof resources.bonusActionAvailable !== 'boolean'
      || typeof resources.reactionAvailable !== 'boolean' || !Number.isSafeInteger(resources.movementRemainingFeet)
      || resources.movementRemainingFeet < 0 || typeof resources.disengaged !== 'boolean' || typeof resources.dodging !== 'boolean'
      || typeof resources.lightAttackAvailable !== 'boolean'
      || resources.actionSurgeActionAvailable !== undefined && typeof resources.actionSurgeActionAvailable !== 'boolean'
      || resources.lightAttackUsedId !== undefined && !state.participants[id].attacks.some((attack) => attack.id === resources.lightAttackUsedId)
      || !saves || !Number.isSafeInteger(saves.successes) || saves.successes < 0 || saves.successes > 3
      || !Number.isSafeInteger(saves.failures) || saves.failures < 0 || saves.failures > 3 || typeof saves.stable !== 'boolean'
      || saves.stable && saves.failures === 3) throw new CombatStateError('Recursos ou salvaguardas contra a morte inválidos.');
  }
  if (!teams.has('party') || !teams.has('hostile')) throw new CombatStateError('O combate precisa de uma equipe e ao menos um oponente.');
  if (state.initiative.some((entry) => !entry || !participantIds.includes(entry.actorId) || !Array.isArray(entry.rolls)
    || entry.rolls.length < 1 || entry.rolls.length > 2 || entry.rolls.some((roll) => !Number.isSafeInteger(roll) || roll < 1 || roll > 20)
    || !['normal', 'advantage', 'disadvantage'].includes(entry.mode) || !Number.isSafeInteger(entry.selected) || entry.selected < 1 || entry.selected > 20
    || !Number.isSafeInteger(entry.modifier) || !Number.isSafeInteger(entry.total) || entry.total !== entry.selected + entry.modifier)
    || new Set(state.initiative.map((entry) => entry.actorId)).size !== participantIds.length) {
    throw new CombatStateError('Resultados de iniciativa inválidos.');
  }
  if (state.status === 'active') {
    if (!Number.isSafeInteger(state.turnIndex) || state.turnIndex < 0 || state.turnIndex >= state.initiativeOrder.length
      || state.escapedActorId !== undefined) throw new CombatStateError('Turno ativo inválido.');
  } else if (state.status === 'escaped' && (!state.escapedActorId || !participantIds.includes(state.escapedActorId))
    || state.status !== 'escaped' && state.escapedActorId !== undefined) {
    throw new CombatStateError('O encerramento por fuga deve identificar um participante válido.');
  }
}

export function validateCombatant(participant: CombatantDefinition): void {
  if (!participant || !validId(participant.id) || !validId(participant.name) || !['party', 'hostile', 'neutral'].includes(participant.team)
    || !Number.isSafeInteger(participant.armorClass) || participant.armorClass < 1 || participant.armorClass > 100
    || !Number.isSafeInteger(participant.initiativeModifier) || Math.abs(participant.initiativeModifier) > 30
    || !Number.isSafeInteger(participant.speedFeet) || participant.speedFeet < 0 || participant.speedFeet > 1000
    || !Array.isArray(participant.attacks) || !Array.isArray(participant.bonusActions) || !Array.isArray(participant.bonusAttackIds)
    || !Array.isArray(participant.lightAttackIds)
    || !validUniqueList(participant.damageResistances, DAMAGE_TYPES) || !validUniqueList(participant.damageImmunities, DAMAGE_TYPES)
    || !validUniqueList(participant.damageVulnerabilities, DAMAGE_TYPES)
    || !validUniqueList(participant.conditionImmunities, ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated',
      'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'] as const)
    || !participant.bonusActions.every((action) => action === 'disengage' || action === 'dash')
    || new Set(participant.attacks.map((attack) => attack?.id)).size !== participant.attacks.length
    || participant.attacks.some((attack) => !attack || !validId(attack.id) || !validId(attack.name)
      || !Number.isSafeInteger(attack.attackBonus) || Math.abs(attack.attackBonus) > 30 || !Array.isArray(attack.damage) || attack.damage.length < 1
      || !attack.melee && !attack.ranged || attack.melee !== undefined && (!Number.isSafeInteger(attack.melee.reachFeet) || attack.melee.reachFeet < 5)
      || attack.ranged !== undefined && (!Number.isSafeInteger(attack.ranged.normalRangeFeet) || attack.ranged.normalRangeFeet < 1
        || !Number.isSafeInteger(attack.ranged.longRangeFeet) || attack.ranged.longRangeFeet < attack.ranged.normalRangeFeet)
      || attack.damage.some((part) => !part || !Number.isSafeInteger(part.diceCount) || part.diceCount < 0 || part.diceCount > 100
        || ![4, 6, 8, 10, 12, 20, 100].includes(part.dieSides) || !Number.isSafeInteger(part.modifier)
        || !DAMAGE_TYPES.includes(part.damageType))
      || attack.bonusActionDamage !== undefined && (!Array.isArray(attack.bonusActionDamage) || attack.bonusActionDamage.length !== attack.damage.length
        || attack.bonusActionDamage.some((part) => !part || !Number.isSafeInteger(part.diceCount) || part.diceCount < 0 || part.diceCount > 100
          || ![4, 6, 8, 10, 12, 20, 100].includes(part.dieSides) || !Number.isSafeInteger(part.modifier) || !DAMAGE_TYPES.includes(part.damageType)))
      || attack.disadvantageSources !== undefined && (!Array.isArray(attack.disadvantageSources)
        || attack.disadvantageSources.some((source) => !source || !validId(source.id) || !validId(source.name))))
    || participant.bonusAttackIds.some((id) => !participant.attacks.some((attack) => attack.id === id))
    || participant.lightAttackIds.some((id) => !participant.attacks.some((attack) => attack.id === id))) {
    throw new CombatStateError('Perfil de combatente inválido ou contém regra não executável.');
  }
  if (participant.defenseSource && (!validId(participant.defenseSource.id) || !validId(participant.defenseSource.name))) {
    throw new CombatStateError('Proveniência das defesas inválida.');
  }
  if (participant.canSeeInvisible !== undefined && typeof participant.canSeeInvisible !== 'boolean') {
    throw new CombatStateError('Capacidade de percepção do combatente inválida.');
  }
}

function validUniqueList<T extends string>(values: readonly T[], allowed: readonly T[]): boolean {
  return Array.isArray(values) && values.every((value) => allowed.includes(value)) && new Set(values).size === values.length;
}
function validId(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
