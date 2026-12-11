import { RandomSource, rollDiceExpression } from '../dice/dice-engine';
import { AbilityName, AbilityScoreSet, calculateAbilityModifier, effectiveAbilityScore } from './abilities';
import { ProficiencyGrant, hasArmorTraining, validateProficiencyGrants } from './proficiencies';
import { ConditionSource, ConditionState, deriveConditionDamageEffects } from './conditions';

export const HIT_DIE_SIZES = [6, 8, 10, 12] as const;
export type HitDieSize = typeof HIT_DIE_SIZES[number];
const ABILITY_LABELS: Readonly<Record<AbilityName, string>> = {
  strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição',
  intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
};

/** Hit Dice associated with the twelve classes included in SRD 5.2.1. */
export const CLASS_HIT_DICE = {
  barbarian: 12,
  bard: 8,
  cleric: 8,
  druid: 8,
  fighter: 10,
  monk: 8,
  paladin: 10,
  ranger: 10,
  rogue: 8,
  sorcerer: 6,
  warlock: 8,
  wizard: 6,
} as const satisfies Record<string, HitDieSize>;
export type SrdClassId = keyof typeof CLASS_HIT_DICE;

export type HitPointGainMethod = 'level-one-maximum' | 'fixed' | 'rolled';
export interface HitPointLevel {
  classId: SrdClassId;
  hitDie: HitDieSize;
  method: HitPointGainMethod;
  /** The die face or fixed value before Constitution is applied. */
  baseHitPoints: number;
}
export interface HitDiceClassAllocation {
  classId: SrdClassId;
  levels: number;
  used: number;
}
export interface HitDicePoolEntry {
  hitDie: HitDieSize;
  classes: SrdClassId[];
  total: number;
  used: number;
  available: number;
}
export interface HitPointTrack {
  /** Creature stat blocks may provide hit points without character levels or Hit Dice. */
  kind?: 'creature';
  levels: HitPointLevel[];
  hitDiceAllocations: HitDiceClassAllocation[];
  constitutionModifier: number;
  maximum: number;
  current: number;
  temporary: number;
  dead: boolean;
}
export interface HitPointLevelGain {
  classId: SrdClassId;
  hitDie: HitDieSize;
  method: 'fixed' | 'rolled';
  baseHitPoints: number;
  constitutionModifier: number;
  gained: number;
}
export interface ConstitutionRecalculation {
  track: HitPointTrack;
  previousMaximum: number;
  maximumChange: number;
}

export class HitPointArmorRuleError extends Error {
  constructor(message: string) { super(message); this.name = 'HitPointArmorRuleError'; }
}

export function hitDieForClass(classId: SrdClassId): HitDieSize {
  if (typeof classId !== 'string' || !Object.hasOwn(CLASS_HIT_DICE, classId)) {
    throw new HitPointArmorRuleError('Classe sem dado de vida oficial válido.');
  }
  return CLASS_HIT_DICE[classId as SrdClassId];
}

/** Aggregates class Hit Dice by die size, preserving class-level detail for multiclass use. */
export function createHitDicePool(allocations: readonly HitDiceClassAllocation[]): HitDicePoolEntry[] {
  validateAllocations(allocations);
  const byDie = new Map<HitDieSize, HitDicePoolEntry>();
  for (const allocation of allocations) {
    const hitDie = hitDieForClass(allocation.classId);
    const entry = byDie.get(hitDie) ?? { hitDie, classes: [], total: 0, used: 0, available: 0 };
    entry.classes.push(allocation.classId);
    entry.total += allocation.levels;
    entry.used += allocation.used;
    entry.available += allocation.levels - allocation.used;
    byDie.set(hitDie, entry);
  }
  return [...byDie.values()].sort((left, right) => left.hitDie - right.hitDie);
}

export function createHitPointTrack(classId: SrdClassId, constitutionModifier: number): HitPointTrack {
  const hitDie = hitDieForClass(classId);
  validateConstitutionModifier(constitutionModifier);
  const levels: HitPointLevel[] = [{ classId, hitDie, method: 'level-one-maximum', baseHitPoints: hitDie }];
  const maximum = hitPointsFromLevels(levels, constitutionModifier);
  return {
    levels,
    hitDiceAllocations: [{ classId, levels: 1, used: 0 }],
    constitutionModifier,
    maximum,
    current: maximum,
    temporary: 0,
    dead: false,
  };
}

/** Adds one class level, rolling through F02 or using the SRD fixed value. Current HP is not healed. */
export function gainHitPointLevel(
  track: HitPointTrack,
  classId: SrdClassId,
  method: 'fixed' | 'rolled',
  random: RandomSource = Math.random,
): { track: HitPointTrack; gain: HitPointLevelGain; roll: number | null } {
  validateHitPointTrack(track);
  if (track.kind === 'creature') throw new HitPointArmorRuleError('Criaturas sem progressão de personagem não ganham nível neste motor.');
  const hitDie = hitDieForClass(classId);
  if (track.levels.length >= 20) throw new HitPointArmorRuleError('O personagem já atingiu o limite de 20 níveis do SRD.');
  if (method !== 'fixed' && method !== 'rolled') throw new HitPointArmorRuleError('Método de ganho de PV inválido.');
  const roll = method === 'rolled' ? rollDiceExpression(`1d${hitDie}`, 'normal', random).rolls[0] : null;
  const baseHitPoints = roll ?? fixedHitPointsForDie(hitDie);
  const gained = Math.max(1, baseHitPoints + track.constitutionModifier);
  const levels = [...track.levels, { classId, hitDie, method, baseHitPoints }];
  const allocations = addClassLevel(track.hitDiceAllocations, classId);
  const next = { ...track, levels, hitDiceAllocations: allocations, maximum: hitPointsFromLevels(levels, track.constitutionModifier) };
  validateHitPointTrack(next);
  return {
    track: next,
    gain: { classId, hitDie, method, baseHitPoints, constitutionModifier: track.constitutionModifier, gained },
    roll,
  };
}

/** Recalculates level-by-level minimum gains using the new Constitution modifier; an increase doesn't heal. */
export function recalculateHitPointsForConstitution(
  track: HitPointTrack,
  constitutionModifier: number,
): ConstitutionRecalculation {
  validateHitPointTrack(track);
  if (track.kind === 'creature') throw new HitPointArmorRuleError('A trilha da criatura não usa progressão de PV por nível de personagem.');
  validateConstitutionModifier(constitutionModifier);
  const maximum = hitPointsFromLevels(track.levels, constitutionModifier);
  const next: HitPointTrack = {
    ...track,
    constitutionModifier,
    maximum,
    current: Math.min(track.current, maximum),
    levels: track.levels.map((level) => ({ ...level })),
    hitDiceAllocations: track.hitDiceAllocations.map((allocation) => ({ ...allocation })),
  };
  return { track: next, previousMaximum: track.maximum, maximumChange: maximum - track.maximum };
}

export function getHitDicePool(track: HitPointTrack): HitDicePoolEntry[] {
  validateHitPointTrack(track);
  if (track.kind === 'creature') return [];
  return createHitDicePool(track.hitDiceAllocations);
}

/** Creates the serializable HP state for a creature whose hit points come from a stat block. */
export function createCreatureHitPointTrack(maximum: number, current = maximum, temporary = 0): HitPointTrack {
  if (!validPositiveInteger(maximum) || !validNonnegativeInteger(current) || current > maximum
    || !validNonnegativeInteger(temporary)) throw new HitPointArmorRuleError('Pontos de vida da criatura inválidos.');
  return { kind: 'creature', levels: [], hitDiceAllocations: [], constitutionModifier: 0, maximum, current, temporary, dead: false };
}

/** Spends one available Hit Die for the rest engine while preserving the existing class allocation. */
export function spendHitDie(track: HitPointTrack, classId: SrdClassId): HitPointTrack {
  validateHitPointTrack(track);
  hitDieForClass(classId);
  const allocation = track.hitDiceAllocations.find((entry) => entry.classId === classId);
  if (!allocation || allocation.used >= allocation.levels) throw new HitPointArmorRuleError('Não há dado de vida disponível para esta classe.');
  return {
    ...track,
    levels: track.levels.map((level) => ({ ...level })),
    hitDiceAllocations: track.hitDiceAllocations.map((entry) => ({ ...entry, used: entry.classId === classId ? entry.used + 1 : entry.used })),
  };
}

/** A Long Rest restores all expended Hit Dice, including across multiclass allocations. */
export function restoreAllHitDice(track: HitPointTrack): HitPointTrack {
  validateHitPointTrack(track);
  return {
    ...track,
    levels: track.levels.map((level) => ({ ...level })),
    hitDiceAllocations: track.hitDiceAllocations.map((entry) => ({ ...entry, used: 0 })),
  };
}

export interface DamageApplication {
  track: HitPointTrack;
  damageReceived: number;
  absorbedByTemporary: number;
  appliedToHitPoints: number;
  remainderAfterZero: number;
  atZeroHitPoints: boolean;
  instantDeath: boolean;
}

export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'] as const;
export type DamageType = typeof DAMAGE_TYPES[number];
export interface ConditionAwareDamageApplication extends DamageApplication {
  requestedDamage: number;
  damageType: DamageType;
  damageAfterMitigation: number;
  resistanceSources: ConditionSource[];
  immunitySources: ConditionSource[];
  conditionSources: ConditionSource[];
  vulnerabilitySources?: ConditionSource[];
}

export interface DamageDefenseProfile {
  resistances?: readonly DamageType[];
  immunities?: readonly DamageType[];
  vulnerabilities?: readonly DamageType[];
  source: ConditionSource;
}

/** Applies damage to temporary HP first, then real HP, and checks only the SRD massive-damage rule. */
export function applyDamage(track: HitPointTrack, damage: number): DamageApplication {
  validateHitPointTrack(track);
  validateNonnegativeAmount(damage, 'Dano');
  if (track.dead) return damageResult(track, damage, 0, 0, 0, track.current === 0, false);

  const absorbedByTemporary = Math.min(track.temporary, damage);
  const remaining = damage - absorbedByTemporary;
  const appliedToHitPoints = Math.min(track.current, remaining);
  const remainderAfterZero = track.current > 0 ? Math.max(0, remaining - track.current) : 0;
  const instantDeath = track.current > 0 && appliedToHitPoints === track.current && remainderAfterZero >= track.maximum;
  const next: HitPointTrack = {
    ...track,
    temporary: track.temporary - absorbedByTemporary,
    current: track.current - appliedToHitPoints,
    dead: instantDeath,
    levels: track.levels.map((level) => ({ ...level })),
    hitDiceAllocations: track.hitDiceAllocations.map((allocation) => ({ ...allocation })),
  };
  return damageResult(next, damage, absorbedByTemporary, appliedToHitPoints, remainderAfterZero, next.current === 0, instantDeath);
}

/** Applies the supported condition-derived resistance/immunity before temporary or real HP. */
export function applyDamageWithConditions(track: HitPointTrack, damage: number, damageType: DamageType,
  conditions: ConditionState): ConditionAwareDamageApplication {
  return applyDamageWithDefenses(track, damage, damageType, conditions);
}

/** Applies condition and stat-block defenses before temporary and real HP. */
export function applyDamageWithDefenses(track: HitPointTrack, damage: number, damageType: DamageType,
  conditions: ConditionState, defenses: readonly DamageDefenseProfile[] = []): ConditionAwareDamageApplication {
  validateHitPointTrack(track);
  validateNonnegativeAmount(damage, 'Dano');
  if (!DAMAGE_TYPES.includes(damageType)) throw new HitPointArmorRuleError('Tipo de dano inválido.');
  if (!Array.isArray(defenses) || defenses.some((defense) => !defense || !defense.source || !validIdName(defense.source.id, defense.source.name)
    || !validDamageTypeList(defense.resistances) || !validDamageTypeList(defense.immunities) || !validDamageTypeList(defense.vulnerabilities))) {
    throw new HitPointArmorRuleError('Defesas de dano inválidas.');
  }
  const effects = deriveConditionDamageEffects(conditions);
  const conditionImmune = effects.immunityTypes.includes(damageType as 'poison');
  const conditionResisted = effects.resistanceTypes.includes('all');
  const immunitySources = defenses.filter((defense) => defense.immunities?.includes(damageType)).map((defense) => defense.source);
  const resistanceSources = defenses.filter((defense) => defense.resistances?.includes(damageType)).map((defense) => defense.source);
  const vulnerabilitySources = defenses.filter((defense) => defense.vulnerabilities?.includes(damageType)).map((defense) => defense.source);
  const immune = conditionImmune || immunitySources.length > 0;
  const resisted = conditionResisted || resistanceSources.length > 0;
  // Resistance and vulnerability to the same damage cancel, regardless of source order.
  let damageAfterMitigation = immune ? 0 : resisted && vulnerabilitySources.length ? damage
    : resisted ? Math.floor(damage / 2) : damage;
  if (!immune && !resisted && vulnerabilitySources.length) damageAfterMitigation *= 2;
  const application = applyDamage(track, damageAfterMitigation);
  return { ...application, requestedDamage: damage, damageType, damageAfterMitigation,
    resistanceSources: uniqueConditionSources([...(conditionResisted ? effects.sources : []), ...(resistanceSources.length ? resistanceSources : [])]),
    immunitySources: uniqueConditionSources([...(conditionImmune ? effects.sources : []), ...immunitySources]),
    conditionSources: uniqueConditionSources([...(conditionImmune || conditionResisted ? effects.sources : []), ...resistanceSources, ...immunitySources,
      ...vulnerabilitySources]),
    ...(vulnerabilitySources.length ? { vulnerabilitySources: uniqueConditionSources(vulnerabilitySources) } : {}) };
}

function damageResult(
  track: HitPointTrack,
  damageReceived: number,
  absorbedByTemporary: number,
  appliedToHitPoints: number,
  remainderAfterZero: number,
  atZeroHitPoints: boolean,
  instantDeath: boolean,
): DamageApplication {
  return { track, damageReceived, absorbedByTemporary, appliedToHitPoints, remainderAfterZero, atZeroHitPoints, instantDeath };
}

export interface HealingApplication {
  track: HitPointTrack;
  requested: number;
  restored: number;
  wasted: number;
  atZeroHitPoints: boolean;
}

export function healHitPoints(track: HitPointTrack, amount: number): HealingApplication {
  validateHitPointTrack(track);
  validateNonnegativeAmount(amount, 'Cura');
  const restored = track.dead ? 0 : Math.min(amount, track.maximum - track.current);
  const next = { ...track, current: track.current + restored };
  return { track: next, requested: amount, restored, wasted: amount - restored, atZeroHitPoints: next.current === 0 };
}

export type TemporaryHitPointChoice = 'keep-current' | 'take-new';
export function receiveTemporaryHitPoints(
  track: HitPointTrack,
  amount: number,
  choice: TemporaryHitPointChoice,
): HitPointTrack {
  validateHitPointTrack(track);
  validateNonnegativeAmount(amount, 'PV temporários');
  if (!['keep-current', 'take-new'].includes(choice)) throw new HitPointArmorRuleError('Escolha de PV temporários inválida.');
  return { ...track, temporary: choice === 'take-new' ? amount : track.temporary };
}

export type DexterityContribution = 'unlimited' | 'none' | { maximum: number };
export type ArmorCategory = 'light' | 'medium' | 'heavy';
export interface ArmorProfile {
  id: string;
  name: string;
  category: ArmorCategory;
  baseAC: number;
  dexterity: DexterityContribution;
}
export interface ArmorClassAbilityTerm {
  ability: AbilityName;
  maximum?: number;
}
export interface AlternativeArmorClassFormula {
  id: string;
  name: string;
  baseAC: number;
  abilityTerms: readonly ArmorClassAbilityTerm[];
  shieldCompatible?: boolean;
}
export interface ArmorClassModifier {
  id: string;
  name: string;
  amount: number;
  /** Stable key for the source/effect; duplicate keys are rejected to prevent repeated application. */
  stackingKey: string;
}
export type ArmorClassBase =
  | { kind: 'unarmored' }
  | { kind: 'armor'; armor: ArmorProfile }
  | { kind: 'alternative'; formula: AlternativeArmorClassFormula };
export interface ArmorClassRequest {
  scores: AbilityScoreSet;
  base: ArmorClassBase;
  proficiencyGrants: readonly ProficiencyGrant[];
  shield?: { id: string; name: string; bonus: number };
  modifiers?: readonly ArmorClassModifier[];
}
export interface AppliedArmorClassModifier {
  kind: 'base' | 'ability' | 'shield' | 'effect';
  amount: number;
  ability?: AbilityName;
  source: { id: string; name: string };
}
export interface ArmorClassResult {
  formula: { id: string; name: string; kind: ArmorClassBase['kind'] };
  baseAC: number;
  shield: {
    requested: boolean;
    bonus: number;
    applied: boolean;
    source?: { id: string; name: string };
    trainingSources: Array<{ id: string; name: string }>;
    reason?: 'not-trained' | 'incompatible-formula';
  };
  modifiers: AppliedArmorClassModifier[];
  total: number;
}

export function calculateArmorClass(request: ArmorClassRequest): ArmorClassResult {
  if (!request || typeof request !== 'object' || !request.scores || !request.base
    || !Array.isArray(request.proficiencyGrants)) throw new HitPointArmorRuleError('Dados para cálculo de CA obrigatórios.');
  validateProficiencyGrants(request.proficiencyGrants);
  const formula = resolveArmorClassBase(request.base, request.scores);
  const modifiers: AppliedArmorClassModifier[] = [{
    kind: 'base', amount: formula.baseAC, source: { id: formula.id, name: formula.name },
  }];
  for (const contribution of formula.abilityModifiers) if (contribution.amount !== 0) modifiers.push({
    kind: 'ability', amount: contribution.amount, ability: contribution.ability,
    source: { id: `ability:${contribution.ability}`, name: `Modificador de ${ABILITY_LABELS[contribution.ability]}` },
  });

  let shieldResult: ArmorClassResult['shield'] = { requested: false, bonus: 0, applied: false, trainingSources: [] };
  if (request.shield) {
    validateShield(request.shield);
    const trainingSources = [...new Map(request.proficiencyGrants
      .filter((grant) => grant.kind === 'armor-training' && grant.target === 'shields')
      .map((grant) => [grant.source.id, { ...grant.source }])).values()];
    const shieldSource = { id: request.shield.id, name: request.shield.name };
    if (!formula.shieldCompatible) shieldResult = { requested: true, bonus: 0, applied: false, source: shieldSource, trainingSources, reason: 'incompatible-formula' };
    else if (!hasArmorTraining(request.proficiencyGrants, 'shields')) {
      shieldResult = { requested: true, bonus: 0, applied: false, source: shieldSource, trainingSources, reason: 'not-trained' };
    } else {
      shieldResult = { requested: true, bonus: request.shield.bonus, applied: true, source: shieldSource, trainingSources };
      modifiers.push({ kind: 'shield', amount: request.shield.bonus, source: shieldSource });
    }
  }

  const acModifiers = request.modifiers ?? [];
  validateArmorClassModifiers(acModifiers);
  const baseSourceIds = [formula.id, ...formula.abilityModifiers.map(({ ability }) => `ability:${ability}`)];
  const sourceIds = new Set(baseSourceIds);
  if (sourceIds.size !== baseSourceIds.length) throw new HitPointArmorRuleError('A fórmula reutiliza uma fonte de CA mais de uma vez.');
  if (request.shield && shieldResult.applied && sourceIds.has(request.shield.id)) {
    throw new HitPointArmorRuleError('Uma fonte não pode contribuir mais de uma vez para a CA.');
  }
  if (request.shield) sourceIds.add(request.shield.id);
  if (acModifiers.some((modifier) => sourceIds.has(modifier.id))) {
    throw new HitPointArmorRuleError('Uma fonte não pode contribuir mais de uma vez para a CA.');
  }
  for (const modifier of acModifiers) modifiers.push({
    kind: 'effect', amount: modifier.amount, source: { id: modifier.id, name: modifier.name },
  });
  const total = modifiers.reduce((sum, modifier) => sum + modifier.amount, 0);
  if (!Number.isSafeInteger(total)) throw new HitPointArmorRuleError('O total de CA excede o intervalo inteiro seguro.');
  return {
    formula: { id: formula.id, name: formula.name, kind: request.base.kind },
    baseAC: formula.baseAC + formula.abilityModifiers.reduce((sum, contribution) => sum + contribution.amount, 0),
    shield: shieldResult,
    modifiers,
    total,
  };
}

function resolveArmorClassBase(
  base: ArmorClassBase,
  scores: AbilityScoreSet,
): { id: string; name: string; baseAC: number; abilityModifiers: Array<{ ability: AbilityName; amount: number }>; shieldCompatible: boolean } {
  if (!base || typeof base !== 'object') throw new HitPointArmorRuleError('Fórmula base de CA inválida.');
  if (base.kind === 'unarmored') {
    return {
      id: 'unarmored', name: 'Sem armadura', baseAC: 10,
      abilityModifiers: [{ ability: 'dexterity', amount: abilityModifier(scores, 'dexterity') }], shieldCompatible: true,
    };
  }
  if (base.kind === 'armor') {
    const armor = base.armor;
    validateArmorProfile(armor);
    const dexterity = armor.dexterity === 'none' ? 0
      : armor.dexterity === 'unlimited' ? abilityModifier(scores, 'dexterity')
        : Math.min(abilityModifier(scores, 'dexterity'), armor.dexterity.maximum);
    return {
      id: armor.id, name: armor.name, baseAC: armor.baseAC,
      abilityModifiers: [{ ability: 'dexterity', amount: dexterity }], shieldCompatible: true,
    };
  }
  if (base.kind === 'alternative') {
    const formula = base.formula;
    validateAlternativeFormula(formula);
    const abilityModifiers = formula.abilityTerms.map((term) => ({
      ability: term.ability,
      amount: Math.min(abilityModifier(scores, term.ability), term.maximum ?? Number.POSITIVE_INFINITY),
    }));
    if (abilityModifiers.some((contribution) => !Number.isSafeInteger(contribution.amount))) {
      throw new HitPointArmorRuleError('Os modificadores da fórmula de CA são inválidos.');
    }
    return {
      id: formula.id, name: formula.name, baseAC: formula.baseAC, abilityModifiers,
      shieldCompatible: formula.shieldCompatible !== false,
    };
  }
  throw new HitPointArmorRuleError('Tipo de fórmula base de CA inválido.');
}

function validateArmorProfile(armor: ArmorProfile): void {
  if (!armor || typeof armor !== 'object' || !validIdName(armor.id, armor.name)
    || !['light', 'medium', 'heavy'].includes(armor.category) || !validPositiveInteger(armor.baseAC)) {
    throw new HitPointArmorRuleError('Perfil de armadura inválido.');
  }
  if (armor.dexterity !== 'unlimited' && armor.dexterity !== 'none'
    && (!armor.dexterity || typeof armor.dexterity !== 'object' || !validNonnegativeInteger(armor.dexterity.maximum))) {
    throw new HitPointArmorRuleError('Limite de Destreza da armadura inválido.');
  }
  if (armor.category === 'light' && armor.dexterity !== 'unlimited') throw new HitPointArmorRuleError('Armadura leve usa o modificador de Destreza sem limite.');
  if (armor.category === 'medium' && (armor.dexterity === 'none' || armor.dexterity === 'unlimited'
    || armor.dexterity.maximum !== 2)) throw new HitPointArmorRuleError('Armadura média limita o bônus de Destreza a +2.');
  if (armor.category === 'heavy' && armor.dexterity !== 'none') throw new HitPointArmorRuleError('Armadura pesada não aplica modificador de Destreza.');
}

function validateAlternativeFormula(formula: AlternativeArmorClassFormula): void {
  if (!formula || typeof formula !== 'object' || !validIdName(formula.id, formula.name) || !validPositiveInteger(formula.baseAC)
    || !Array.isArray(formula.abilityTerms) || formula.abilityTerms.some((term) => !term || !isAbilityName(term.ability)
      || (term.maximum !== undefined && (!Number.isSafeInteger(term.maximum) || term.maximum < 0)))
    || new Set(formula.abilityTerms.map((term) => term.ability)).size !== formula.abilityTerms.length
    || (formula.shieldCompatible !== undefined && typeof formula.shieldCompatible !== 'boolean')) {
    throw new HitPointArmorRuleError('Fórmula alternativa de CA inválida.');
  }
}

function validateShield(shield: { id: string; name: string; bonus: number }): void {
  if (!shield || !validIdName(shield.id, shield.name) || !validPositiveInteger(shield.bonus)) {
    throw new HitPointArmorRuleError('Escudo inválido.');
  }
}

function validateArmorClassModifiers(modifiers: readonly ArmorClassModifier[]): void {
  if (!Array.isArray(modifiers)) throw new HitPointArmorRuleError('Modificadores de CA devem ser uma lista.');
  const ids = new Set<string>();
  const stackingKeys = new Set<string>();
  for (const modifier of modifiers) {
    if (!modifier || !validIdName(modifier.id, modifier.name) || !Number.isSafeInteger(modifier.amount)
      || Math.abs(modifier.amount) > 1_000_000 || ids.has(modifier.id)
      || typeof modifier.stackingKey !== 'string' || !modifier.stackingKey.trim() || stackingKeys.has(modifier.stackingKey)) {
      throw new HitPointArmorRuleError('Modificador de CA inválido ou duplicado.');
    }
    ids.add(modifier.id);
    stackingKeys.add(modifier.stackingKey);
  }
}

export function validateHitPointTrack(track: HitPointTrack): void {
  if (!track || typeof track !== 'object' || !Array.isArray(track.levels) || track.levels.length > 20
    || !Array.isArray(track.hitDiceAllocations) || typeof track.dead !== 'boolean') throw new HitPointArmorRuleError('Trilha de pontos de vida inválida.');
  validateConstitutionModifier(track.constitutionModifier);
  if (track.kind === 'creature') {
    if (track.levels.length !== 0 || track.hitDiceAllocations.length !== 0 || !validPositiveInteger(track.maximum)
      || !validNonnegativeInteger(track.current) || track.current > track.maximum || !validNonnegativeInteger(track.temporary)
      || (track.dead && track.current !== 0)) throw new HitPointArmorRuleError('Trilha de pontos de vida da criatura inválida.');
    return;
  }
  if (track.kind !== undefined || track.levels.length < 1) throw new HitPointArmorRuleError('Trilha de personagem inválida.');
  track.levels.forEach((level, index) => {
    if (!level || typeof level !== 'object') throw new HitPointArmorRuleError('Progressão de PV inválida.');
    const die = hitDieForClass(level.classId);
    if (level.hitDie !== die || !Number.isInteger(level.baseHitPoints) || level.baseHitPoints < 1 || level.baseHitPoints > die
      || (index === 0 && (level.method !== 'level-one-maximum' || level.baseHitPoints !== die))
      || (index > 0 && !['fixed', 'rolled'].includes(level.method))
      || (level.method === 'fixed' && level.baseHitPoints !== fixedHitPointsForDie(die))) {
      throw new HitPointArmorRuleError('Dado ou contribuição de nível inválido.');
    }
  });
  validateAllocations(track.hitDiceAllocations);
  const byClass = new Map<SrdClassId, number>();
  for (const level of track.levels) byClass.set(level.classId, (byClass.get(level.classId) ?? 0) + 1);
  if (byClass.size !== track.hitDiceAllocations.length
    || track.hitDiceAllocations.some((allocation) => byClass.get(allocation.classId) !== allocation.levels)) {
    throw new HitPointArmorRuleError('Os dados de vida não correspondem aos níveis registrados.');
  }
  const expectedMaximum = hitPointsFromLevels(track.levels, track.constitutionModifier);
  if (track.maximum !== expectedMaximum || !Number.isSafeInteger(track.current) || track.current < 0 || track.current > track.maximum
    || !Number.isSafeInteger(track.temporary) || track.temporary < 0 || (track.dead && track.current !== 0)) {
    throw new HitPointArmorRuleError('Valores atuais, máximos ou temporários de PV inválidos.');
  }
}

function validateAllocations(allocations: readonly HitDiceClassAllocation[]): void {
  if (!Array.isArray(allocations) || allocations.length < 1) throw new HitPointArmorRuleError('Alocações de dados de vida obrigatórias.');
  const classes = new Set<SrdClassId>();
  for (const allocation of allocations) {
    if (!allocation || typeof allocation !== 'object') throw new HitPointArmorRuleError('Alocação de dados de vida inválida.');
    hitDieForClass(allocation.classId);
    if (!Number.isInteger(allocation.levels) || allocation.levels < 1 || allocation.levels > 20
      || !Number.isInteger(allocation.used) || allocation.used < 0 || allocation.used > allocation.levels
      || classes.has(allocation.classId)) throw new HitPointArmorRuleError('Quantidade de dados de vida inválida.');
    classes.add(allocation.classId);
  }
  if (allocations.reduce((sum, allocation) => sum + allocation.levels, 0) > 20) {
    throw new HitPointArmorRuleError('O total de níveis não pode exceder 20.');
  }
}

function addClassLevel(allocations: readonly HitDiceClassAllocation[], classId: SrdClassId): HitDiceClassAllocation[] {
  const existing = allocations.find((allocation) => allocation.classId === classId);
  return existing
    ? allocations.map((allocation) => allocation.classId === classId ? { ...allocation, levels: allocation.levels + 1 } : { ...allocation })
    : [...allocations.map((allocation) => ({ ...allocation })), { classId, levels: 1, used: 0 }];
}

function hitPointsFromLevels(levels: readonly HitPointLevel[], constitutionModifier: number): number {
  const total = levels.reduce((sum, level) => sum + Math.max(1, level.baseHitPoints + constitutionModifier), 0);
  if (!Number.isSafeInteger(total)) throw new HitPointArmorRuleError('PV máximos excedem o intervalo inteiro seguro.');
  return total;
}

function fixedHitPointsForDie(hitDie: HitDieSize): number { return Math.floor(hitDie / 2) + 1; }
function validateConstitutionModifier(modifier: number): void {
  if (!Number.isInteger(modifier) || modifier < -5 || modifier > 10) throw new HitPointArmorRuleError('Modificador de Constituição inválido.');
}
function validateNonnegativeAmount(amount: number, name: string): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new HitPointArmorRuleError(`${name} deve ser inteiro não negativo.`);
}
function validPositiveInteger(value: number): boolean { return Number.isSafeInteger(value) && value > 0 && value <= 1_000_000; }
function validNonnegativeInteger(value: number): boolean { return Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000; }
function validIdName(id: string, name: string): boolean {
  return typeof id === 'string' && id.trim().length > 0 && typeof name === 'string' && name.trim().length > 0;
}
function validDamageTypeList(value: readonly DamageType[] | undefined): boolean {
  return value === undefined || Array.isArray(value) && value.every((item) => DAMAGE_TYPES.includes(item)) && new Set(value).size === value.length;
}
function uniqueConditionSources(sources: readonly ConditionSource[]): ConditionSource[] {
  return [...new Map(sources.map((source) => [source.id, { ...source }])).values()];
}
function isAbilityName(ability: string): ability is AbilityName {
  return ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].includes(ability);
}
function abilityModifier(scores: AbilityScoreSet, ability: AbilityName): number {
  const state = scores?.[ability];
  if (!state) throw new HitPointArmorRuleError(`Atributo ${ability} inválido ou ausente.`);
  return calculateAbilityModifier(effectiveAbilityScore(state));
}
