import { localizedCatalogName } from '../catalog/catalog-localization';
import { CatalogLocaleBundle, CatalogRecord } from '../catalog/catalog-types';
import { RandomSource, RollMode, rollDiceExpression } from '../dice/dice-engine';
import { AbilityName } from '../rules/abilities';
import { activeConditions, ConditionEffectDomain, ConditionId, CONDITION_EFFECT_CONTRACTS, CONDITION_IDS,
  createConditionState, deriveConditionMovementEffects, deriveConditionAttackEffects, deriveD20ConditionEffects, expireConditions, removeConditionSource } from '../rules/conditions';
import { CheckResolution, D20TestRequest, DifficultyClass, resolveD20Test, SkillTestRequest, SavingThrowRequest, AbilityTestRequest } from '../rules/checks';
import { SkillName } from '../rules/proficiencies';
import { applyDamageWithConditions, ConditionAwareDamageApplication, DamageType, healHitPoints, HealingApplication, receiveTemporaryHitPoints, TemporaryHitPointChoice } from '../rules/hit-points-armor';
import { CharacterCatalogIndex, CharacterCatalogReference, CharacterRecord, CharacterRestProgress, getCharacterHitDice, getCharacterLevel,
  getCharacterProficiencyBonus, getCharacterSpellcastingStats } from './character';
import { deriveCharacterAbilityValues } from './ability-distribution';
import { getCharacterEquipmentEffects } from './starting-equipment';
import { SpellSlotKind, spendSpellSlot } from './spell-slots';
import { RestResult, RestType, createRestState, performRest } from '../rules/rests';
import { classFeatureContracts } from './class-features';
import { buildCharacterCombatant } from '../adventure/combat-participants';
import { applySpecialSpellResourceState } from './special-spells';
import { CombatAttackDefinition } from '../adventure/combat-state';

export const CHARACTER_ABILITY_LABELS: Readonly<Record<AbilityName, string>> = {
  strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição',
  intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
};

export const CHARACTER_CONDITION_LABELS: Readonly<Record<ConditionId, string>> = {
  blinded: 'Cego', charmed: 'Enfeitiçado', deafened: 'Surdo', exhaustion: 'Exaustão', frightened: 'Amedrontado',
  grappled: 'Agarrado', incapacitated: 'Incapacitado', invisible: 'Invisível', paralyzed: 'Paralisado',
  petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Caído', restrained: 'Restringido', stunned: 'Atordoado',
  unconscious: 'Inconsciente',
};
const SKILL_LABELS_PT: Readonly<Record<SkillName, string>> = {
  acrobatics: 'Acrobacia', animalHandling: 'Lidar com Animais', arcana: 'Arcanismo', athletics: 'Atletismo', deception: 'Enganação',
  history: 'História', insight: 'Intuição', intimidation: 'Intimidação', investigation: 'Investigação', medicine: 'Medicina',
  nature: 'Natureza', perception: 'Percepção', performance: 'Atuação', persuasion: 'Persuasão', religion: 'Religião',
  sleightOfHand: 'Prestidigitação', stealth: 'Furtividade', survival: 'Sobrevivência',
};
const CONDITION_DOMAIN_LABELS: Readonly<Record<ConditionEffectDomain, string>> = {
  'd20-test': 'testes d20', attack: 'ataques', movement: 'movimento', action: 'ações e reações', targeting: 'seleção de alvos',
  damage: 'dano', 'condition-immunity': 'imunidades', fatality: 'morte', awareness: 'percepção sensorial', other: 'outros efeitos',
};

export interface CharacterSheetCondition {
  id: ConditionId;
  label: string;
  derived: boolean;
  exhaustionLevels: number;
  applications: Array<{ id: string; source: string; duration: string }>;
  unavailableEffects: string[];
}

export interface CharacterSheetProjection {
  id: string;
  name: string;
  status: CharacterRecord['status'];
  level: number;
  experience: number;
  species: string;
  background: string;
  classes: Array<{ name: string; level: number }>;
  proficiencyBonus: number;
  initiativeModifier: number;
  abilities: Array<{ id: AbilityName; label: string; score: number; modifier: number }>;
  skills: Array<{ id: string; name: string; ability: AbilityName; modifier: number; proficient: boolean; expertise: boolean }>;
  savingThrows: Array<{ id: AbilityName; label: string; modifier: number; proficient: boolean }>;
  passivePerception: number;
  hitPoints: { current: number; maximum: number; temporary: number; dead: boolean };
  hitDice: ReturnType<typeof getCharacterHitDice>;
  armorClass: { total: number; formula: string; armorTrainingImpediment: boolean; stealthDisadvantage: boolean };
  movement: Array<{ label: string; feet: number }>;
  attacks: CombatAttackDefinition[];
  conditions: CharacterSheetCondition[];
  resources: Array<{ id: string; name: string; current: number; maximum: number; source: string; isSpellSlot: boolean }>;
  equipment: Array<{ slot: string; item: string }>;
  inventory: Array<{ item: string; quantity: number; equippedSlots: string[] }>;
  spells: Array<{ id: string; name: string; kind: string; source: string; ability?: AbilityName; freeCasting?: { current: number; maximum: number } }>;
  spellcasting: Array<{ source: string; ability: AbilityName; abilityModifier: number; saveDC: number; attackBonus: number }>;
  classFeatures: Array<{ classId: string; feature: string; status: 'supported' | 'partial' | 'unavailable'; reason: string }>;
}

export interface CharacterSheetInitiativeRoll {
  rolls: number[];
  mode: RollMode;
  modifier: number;
  total: number;
  sources: string[];
}
export interface CharacterSheetAttackRoll {
  attackId: string;
  attackName: string;
  rolls: number[];
  mode: RollMode;
  modifier: number;
  total: number;
  staticDisadvantage: string[];
  conditionSources: string[];
}
export interface CharacterSheetDamageRoll {
  attackId: string;
  attackName: string;
  critical: boolean;
  components: Array<{ damageType: string; expression: string; rolls: number[]; total: number }>;
  total: number;
}

export type CharacterSheetCheck =
  | { type: 'ability'; ability: AbilityName; difficultyClass: DifficultyClass }
  | { type: 'saving-throw'; ability: AbilityName; difficultyClass: DifficultyClass }
  | { type: 'skill'; skill: SkillName; difficultyClass: DifficultyClass };

export function projectCharacterSheet(character: CharacterRecord, index: CharacterCatalogIndex, locale?: CatalogLocaleBundle): CharacterSheetProjection {
  if (!character || !['complete', 'in-adventure'].includes(character.status)) {
    throw new Error('A ficha de jogo só está disponível para personagens concluídos.');
  }
  const derived = deriveCharacterAbilityValues(character, index);
  if (!derived || derived.proficiencyBonus === null || !character.hitPoints || !derived.armorClass) {
    throw new Error('Os atributos, pontos de vida, proficiências e classe de armadura precisam estar completos.');
  }
  const findRecord = (reference: CharacterCatalogReference | undefined): CatalogRecord | undefined => reference
    ? index.catalogs.get(reference.category)?.records.find((record) => record.id === reference.id) : undefined;
  const referenceName = (reference: CharacterCatalogReference | undefined): string => {
    const record = findRecord(reference);
    return record ? localizedCatalogName(record, locale) : reference?.id ?? 'Não informado';
  };
  const equipmentEffects = getCharacterEquipmentEffects(character, index);
  const armorClass = equipmentEffects.armorClass ?? derived.armorClass;
  const movementEffects = deriveConditionMovementEffects(character.conditions);
  const initiativeEffects = deriveD20ConditionEffects(character.conditions, { testType: 'ability', ability: 'dexterity' });
  const active = activeConditions(character.conditions);
  const conditions = CONDITION_IDS.filter((id) => active.has(id)).map((id): CharacterSheetCondition => {
    const applications = character.conditions.applications.filter((item) => item.condition === id);
    const causes = applications.length ? applications : id === 'incapacitated'
      ? character.conditions.applications.filter((item) => ['paralyzed', 'petrified', 'stunned', 'unconscious'].includes(item.condition))
      : id === 'prone' ? character.conditions.applications.filter((item) => item.condition === 'unconscious') : [];
    return { id, label: id === 'exhaustion'
      ? `${CHARACTER_CONDITION_LABELS[id]} (nível ${applications.reduce((sum, item) => sum + (item.exhaustionLevels ?? 0), 0)})`
      : CHARACTER_CONDITION_LABELS[id], derived: applications.length === 0,
    exhaustionLevels: applications.reduce((sum, item) => sum + (item.exhaustionLevels ?? 0), 0),
    applications: causes.map((item) => ({ id: item.id, source: item.source.name, duration: durationLabel(item.duration) })),
    unavailableEffects: applications.length ? [...new Set(CONDITION_EFFECT_CONTRACTS.filter((contract) => contract.condition === id && contract.execution === 'pending')
      .map((contract) => CONDITION_DOMAIN_LABELS[contract.domain]))] : [] };
  });
  const spellSelections: Array<{ spell: CharacterCatalogReference; kind: string; source: string; ability?: AbilityName;
    freeCasting?: NonNullable<CharacterRecord['spellSelections']>[number]['freeCasting'] }> = character.spellSelections?.length
      ? character.spellSelections.map((selection) => ({ spell: selection.spell, kind: selection.kind, source: selection.source.name,
        ability: selection.ability, freeCasting: selection.freeCasting }))
      : character.spells.map((spell) => ({ spell, kind: 'Tipo não registrado', source: 'Origem não registrada' }));

  return {
    id: character.id, name: character.name, status: character.status, level: getCharacterLevel(character), experience: character.experience,
    species: referenceName(character.species), background: referenceName(character.background),
    classes: character.classProgression.map((entry) => ({ name: referenceName({ category: 'classes', id: entry.classId }), level: entry.levels })),
    proficiencyBonus: derived.proficiencyBonus,
    initiativeModifier: derived.modifiers.dexterity + initiativeEffects.modifiers.reduce((sum, item) => sum + item.amount, 0),
    abilities: Object.entries(derived.scores).map(([id, score]) => ({ id: id as AbilityName, label: CHARACTER_ABILITY_LABELS[id as AbilityName],
      score, modifier: derived.modifiers[id as AbilityName] })),
    skills: derived.skills.map((skill) => {
      const grants = character.proficiencies.filter((grant) => grant.kind === 'skill' && grant.target === skill.skill);
      const localeKey = skill.skill.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      return { id: skill.skill, name: locale?.translations[`skills.${localeKey}`] ?? SKILL_LABELS_PT[skill.skill], ability: skill.ability,
        modifier: skill.total, proficient: grants.some((grant) => grant.kind === 'skill' && (grant.rank === 'proficient' || grant.rank === 'expertise')),
        expertise: grants.some((grant) => grant.kind === 'skill' && grant.rank === 'expertise') };
    }),
    savingThrows: derived.savingThrows.map((save) => ({ id: save.ability, label: CHARACTER_ABILITY_LABELS[save.ability],
      modifier: save.total, proficient: save.proficient })),
    passivePerception: derived.passivePerception!,
    hitPoints: { current: character.hitPoints.current, maximum: character.hitPoints.maximum, temporary: character.hitPoints.temporary, dead: character.hitPoints.dead },
    hitDice: getCharacterHitDice(character),
    armorClass: { total: armorClass.total, formula: armorClass.formula.name,
      armorTrainingImpediment: equipmentEffects.armorTrainingImpediment, stealthDisadvantage: equipmentEffects.stealthDisadvantage },
    movement: Object.entries(character.movement ?? {}).map(([kind, feet]) => ({ label: movementLabel(kind),
      feet: movementEffects.speedIsZero ? 0 : Math.max(0, (feet ?? 0) - movementEffects.speedReductionFeet - (kind === 'walk' ? equipmentEffects.speedPenalty : 0)) })),
    attacks: character.hitPoints.current > 0 && !character.hitPoints.dead ? buildCharacterCombatant(character, index).attacks : [],
    conditions,
    resources: character.resources.map((resource) => ({ id: resource.id, name: resource.name, current: resource.current, maximum: resource.maximum,
      source: resource.source.name, isSpellSlot: resource.id.startsWith('spell-slot:') })),
    equipment: (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot) => character.equipment[slot]
      ? [{ slot: equipmentSlotLabel(slot), item: referenceName(character.equipment[slot]) }] : []),
    inventory: character.inventory.map((entry) => ({ item: referenceName(entry.item), quantity: entry.quantity,
      equippedSlots: (entry.equippedSlots ?? []).map(equipmentSlotLabel) })),
    spells: spellSelections.map((selection) => ({ id: selection.spell.id, name: referenceName(selection.spell),
      kind: selection.ability ? spellKindLabel(selection.kind) : selection.kind,
      source: selection.source, ...(selection.ability ? { ability: selection.ability } : {}),
      ...(selection.freeCasting ? { freeCasting: { current: selection.freeCasting.current, maximum: selection.freeCasting.maximum } } : {}) })),
    spellcasting: getCharacterSpellcastingStats(character).map((entry) => ({ source: entry.source.name, ability: entry.ability,
      abilityModifier: entry.abilityModifier, saveDC: entry.saveDC, attackBonus: entry.attackBonus })),
    classFeatures: classFeatureContracts(character),
  };
}

export function resolveCharacterSheetCheck(character: CharacterRecord, index: CharacterCatalogIndex, action: CharacterSheetCheck,
  random: AbilityTestRequest['random'] = Math.random): CheckResolution {
  return resolveD20Test({ ...buildCharacterSheetCheckRequest(character, index, action), random });
}

/** Builds the exact typed request used by the character sheet without rolling it. */
export function buildCharacterSheetCheckRequest(character: CharacterRecord, index: CharacterCatalogIndex,
  action: CharacterSheetCheck): D20TestRequest {
  const derived = deriveCharacterAbilityValues(character, index);
  if (!derived || derived.proficiencyBonus === null) throw new Error('Atributos e bônus de proficiência não estão disponíveis.');
  const common = { scores: character.abilities!, proficiencyBonus: derived.proficiencyBonus, proficiencyGrants: character.proficiencies,
    difficultyClass: action.difficultyClass, conditionState: character.conditions };
  if (action.type === 'skill') return { ...common, type: 'skill', skill: action.skill as SkillTestRequest['skill'] };
  if (action.type === 'saving-throw') return { ...common, type: 'saving-throw', ability: action.ability } as SavingThrowRequest;
  return { ...common, type: 'ability', ability: action.ability } as AbilityTestRequest;
}

export function applyCharacterSheetDamage(character: CharacterRecord, amount: number, damageType: DamageType = 'bludgeoning'): { character: CharacterRecord; result: ConditionAwareDamageApplication } {
  if (!character.hitPoints) throw new Error('O personagem não possui trilha de pontos de vida.');
  const result = applyDamageWithConditions(character.hitPoints, amount, damageType, character.conditions);
  return { character: { ...character, hitPoints: result.track }, result };
}

export function applyCharacterSheetHealing(character: CharacterRecord, amount: number): { character: CharacterRecord; result: HealingApplication } {
  if (!character.hitPoints) throw new Error('O personagem não possui trilha de pontos de vida.');
  const result = healHitPoints(character.hitPoints, amount);
  return { character: { ...character, hitPoints: result.track }, result };
}

export function applyCharacterSheetTemporaryHitPoints(character: CharacterRecord, amount: number, choice: TemporaryHitPointChoice): CharacterRecord {
  if (!character.hitPoints) throw new Error('O personagem não possui trilha de pontos de vida.');
  return { ...character, hitPoints: receiveTemporaryHitPoints(character.hitPoints, amount, choice) };
}

export function spendCharacterSheetSpellSlot(character: CharacterRecord, circle: number, kind: SpellSlotKind = 'standard'): CharacterRecord {
  return { ...character, resources: spendSpellSlot(character.resources, circle, kind) };
}

/** Spends one non-spell resource; spell slots must go through their circle-aware engine. */
export function spendCharacterSheetResource(character: CharacterRecord, resourceId: string): CharacterRecord {
  const resource = character.resources.find((item) => item.id === resourceId);
  if (!resource || resource.id.startsWith('spell-slot:')) throw new Error('Este recurso não pode ser gasto por esta ação.');
  if (resource.current < 1) throw new Error('Este recurso está esgotado.');
  return { ...character, resources: character.resources.map((item) => item.id === resourceId ? { ...item, current: item.current - 1 } : item) };
}

/** Removes one named condition source without silently removing other active sources. */
export function removeCharacterSheetCondition(character: CharacterRecord, applicationId: string): CharacterRecord {
  return { ...character, conditions: removeConditionSource(character.conditions, applicationId) };
}

/** Rolls the character's initiative with the same d20 condition rules used by checks. */
export function rollCharacterSheetInitiative(character: CharacterRecord, index: CharacterCatalogIndex,
  random: RandomSource = Math.random): CharacterSheetInitiativeRoll {
  const derived = deriveCharacterAbilityValues(character, index);
  if (!derived) throw new Error('Atributos do personagem não estão disponíveis.');
  const effects = deriveD20ConditionEffects(character.conditions, { testType: 'ability', ability: 'dexterity' });
  const mode: RollMode = effects.advantage.length && effects.disadvantage.length ? 'normal'
    : effects.advantage.length ? 'advantage' : effects.disadvantage.length ? 'disadvantage' : 'normal';
  const roll = rollDiceExpression('1d20', mode, random);
  const modifier = derived.modifiers.dexterity + effects.modifiers.reduce((sum, item) => sum + item.amount, 0);
  return { rolls: roll.rolls, mode, modifier, total: roll.kept[0] + modifier,
    sources: [...effects.advantage, ...effects.disadvantage, ...effects.modifiers.flatMap((item) => item.sources)].map((source) => source.name) };
}

/** Rolls an attack bonus without claiming a hit; target, range, and target conditions belong to combat. */
export function rollCharacterSheetAttack(character: CharacterRecord, index: CharacterCatalogIndex, attackId: string,
  requestedMode: RollMode = 'normal', random: RandomSource = Math.random): CharacterSheetAttackRoll {
  if (activeConditions(character.conditions).has('incapacitated')) throw new Error('Este personagem está incapacitado e não pode atacar.');
  const attack = buildCharacterCombatant(character, index).attacks.find((item) => item.id === attackId);
  if (!attack) throw new Error('Ataque indisponível no equipamento atual.');
  const effects = deriveConditionAttackEffects(character.conditions, createConditionState('sheet-target-unknown'), {
    targetId: 'sheet-target-unknown', distanceFeet: 0, ranged: !!attack.ranged, targetKnown: false,
  });
  const advantages = (requestedMode === 'advantage' ? 1 : 0) + effects.advantage.length;
  const disadvantages = (requestedMode === 'disadvantage' ? 1 : 0) + (attack.disadvantageSources?.length ?? 0) + effects.disadvantage.length;
  const mode: RollMode = advantages && disadvantages ? 'normal' : advantages ? 'advantage' : disadvantages ? 'disadvantage' : 'normal';
  const roll = rollDiceExpression('1d20', mode, random);
  const conditionModifier = effects.modifiers.reduce((sum, item) => sum + item.amount, 0);
  return { attackId, attackName: attack.name, rolls: roll.rolls, mode, modifier: attack.attackBonus + conditionModifier,
    total: roll.kept[0] + attack.attackBonus + conditionModifier,
    staticDisadvantage: (attack.disadvantageSources ?? []).map((source) => source.name),
    conditionSources: [...effects.advantage, ...effects.disadvantage, ...effects.modifiers.flatMap((item) => item.sources)]
      .map((source) => source.name) };
}

/** Rolls listed damage dice only; hit resolution and damage application remain combat actions. */
export function rollCharacterSheetDamage(character: CharacterRecord, index: CharacterCatalogIndex, attackId: string,
  critical = false, random: RandomSource = Math.random): CharacterSheetDamageRoll {
  const attack = buildCharacterCombatant(character, index).attacks.find((item) => item.id === attackId);
  if (!attack) throw new Error('Ataque indisponível no equipamento atual.');
  const components = attack.damage.map((part) => {
    const count = part.diceCount * (critical ? 2 : 1);
    const roll = count ? rollDiceExpression(`${count}d${part.dieSides}`, 'normal', random) : undefined;
    const diceExpression = count ? `${count}d${part.dieSides}` : '';
    const modifierExpression = part.modifier ? `${diceExpression && part.modifier > 0 ? '+' : ''}${part.modifier}` : '';
    return { damageType: part.damageType, expression: `${diceExpression}${modifierExpression}` || '0',
      rolls: roll?.rolls ?? [], total: Math.max(0, (roll?.total ?? 0) + part.modifier) };
  });
  return { attackId, attackName: attack.name, critical, components, total: components.reduce((sum, item) => sum + item.total, 0) };
}

/** Applies a rest to the persisted character using the existing rest and spell-resource engines. */
export function performCharacterSheetRest(character: CharacterRecord, type: RestType, restId: string,
  options: { minutesBefore?: number; hitDiceToSpend?: readonly import('../rules/hit-points-armor').SrdClassId[]; random?: RandomSource } = {}):
  { character: CharacterRecord; result: RestResult } {
  if (!character.hitPoints || !character.abilities) throw new Error('Pontos de vida e atributos são necessários para descansar.');
  const minutesBefore = options.minutesBefore ?? 0;
  if (!Number.isSafeInteger(minutesBefore) || minutesBefore < 0 || minutesBefore > 1_000_000) throw new Error('Tempo transcorrido inválido.');
  const previous = character.restProgress;
  const startedAt = (previous?.elapsedMinutes ?? 0) + minutesBefore;
  const duration = type === 'short' ? 60 : 480;
  const endedAt = startedAt + duration;
  if (!Number.isSafeInteger(endedAt) || endedAt > 1_000_000_000) throw new Error('Tempo de jogo fora do limite permitido.');
  const state = createRestState({ hitPoints: character.hitPoints, abilities: character.abilities, conditions: character.conditions,
    resources: character.resources, abilityReductions: previous?.abilityReductions ?? [],
    hitPointMaximumReductions: previous?.hitPointMaximumReductions ?? [],
    lastLongRestCompletedAt: previous?.lastLongRestCompletedAt ?? null, appliedRestIds: previous?.appliedRestIds ?? [] });
  const result = performRest(state, type === 'short'
    ? { type, restId, startedAt, endedAt, hitDiceToSpend: options.hitDiceToSpend ?? [] }
    : { type, restId, startedAt, endedAt, completed: true, sleepMinutes: 360, lightActivityMinutes: 120 }, options.random);
  const expiredConditions = expireConditions(result.stateAfter.conditions, { kind: 'time', now: endedAt });
  const restProgress: CharacterRestProgress = { elapsedMinutes: endedAt,
    abilityReductions: result.stateAfter.abilityReductions, hitPointMaximumReductions: result.stateAfter.hitPointMaximumReductions,
    lastLongRestCompletedAt: result.stateAfter.lastLongRestCompletedAt, appliedRestIds: result.stateAfter.appliedRestIds };
  const spellSelections = character.spellSelections
    ? applySpecialSpellResourceState(character.spellSelections, result.stateAfter.resources) : character.spellSelections;
  return { character: { ...character, hitPoints: result.stateAfter.hitPoints, abilities: result.stateAfter.abilities,
    conditions: expiredConditions, resources: result.stateAfter.resources, restProgress,
    ...(spellSelections ? { spellSelections } : {}) }, result };
}

function durationLabel(duration: CharacterRecord['conditions']['applications'][number]['duration']): string {
  switch (duration.kind) {
    case 'indefinite': return 'Duração indefinida';
    case 'turn': return `Até o turno ${duration.endsAtTurn} de ${duration.actorId}`;
    case 'time': return `Até o marco ${duration.expiresAt} do tempo de jogo`;
    case 'event': return `Até o evento ${duration.eventId}`;
  }
}

function movementLabel(value: string): string {
  return ({ walk: 'Caminhada', climb: 'Escalada', fly: 'Voo', swim: 'Natação', burrow: 'Escavação' })[value] ?? value;
}
function equipmentSlotLabel(value: 'armor' | 'shield' | 'mainHand' | 'offHand'): string {
  return ({ armor: 'Armadura', shield: 'Escudo', mainHand: 'Mão principal', offHand: 'Mão secundária' })[value];
}
function spellKindLabel(value: string): string {
  return ({ cantrip: 'Truque', prepared: 'Preparada', spellbook: 'Grimório', feature: 'Característica' })[value] ?? value;
}
