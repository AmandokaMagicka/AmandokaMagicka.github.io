import { localizedCatalogName } from '../catalog/catalog-localization';
import { CatalogLocaleBundle, CatalogRecord } from '../catalog/catalog-types';
import { AbilityName } from '../rules/abilities';
import { activeConditions, ConditionEffectDomain, ConditionId, CONDITION_EFFECT_CONTRACTS, CONDITION_IDS } from '../rules/conditions';
import { CheckResolution, DifficultyClass, resolveD20Test, SkillTestRequest, SavingThrowRequest, AbilityTestRequest } from '../rules/checks';
import { SkillName } from '../rules/proficiencies';
import { applyDamageWithConditions, ConditionAwareDamageApplication, DamageType, healHitPoints, HealingApplication, receiveTemporaryHitPoints, TemporaryHitPointChoice } from '../rules/hit-points-armor';
import { CharacterCatalogIndex, CharacterCatalogReference, CharacterRecord, getCharacterHitDice, getCharacterLevel,
  getCharacterProficiencyBonus, getCharacterSpellcastingStats } from './character';
import { deriveCharacterAbilityValues } from './ability-distribution';
import { getCharacterEquipmentEffects } from './starting-equipment';
import { SpellSlotKind, spendSpellSlot } from './spell-slots';
import { classFeatureContracts } from './class-features';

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
  applications: Array<{ source: string; duration: string }>;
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
  abilities: Array<{ id: AbilityName; label: string; score: number; modifier: number }>;
  skills: Array<{ id: string; name: string; ability: AbilityName; modifier: number; proficient: boolean; expertise: boolean }>;
  savingThrows: Array<{ id: AbilityName; label: string; modifier: number; proficient: boolean }>;
  passivePerception: number;
  hitPoints: { current: number; maximum: number; temporary: number; dead: boolean };
  hitDice: ReturnType<typeof getCharacterHitDice>;
  armorClass: { total: number; formula: string; armorTrainingImpediment: boolean; stealthDisadvantage: boolean };
  movement: Array<{ label: string; feet: number }>;
  conditions: CharacterSheetCondition[];
  resources: Array<{ id: string; name: string; current: number; maximum: number; source: string; isSpellSlot: boolean }>;
  equipment: Array<{ slot: string; item: string }>;
  inventory: Array<{ item: string; quantity: number; equippedSlots: string[] }>;
  spells: Array<{ id: string; name: string; kind: string; source: string; ability?: AbilityName; freeCasting?: { current: number; maximum: number } }>;
  spellcasting: Array<{ source: string; ability: AbilityName; abilityModifier: number; saveDC: number; attackBonus: number }>;
  classFeatures: Array<{ classId: string; feature: string; status: 'supported' | 'partial' | 'unavailable'; reason: string }>;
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
    applications: causes.map((item) => ({ source: item.source.name, duration: durationLabel(item.duration) })),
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
    movement: Object.entries(character.movement ?? {}).map(([kind, feet]) => ({ label: movementLabel(kind), feet: feet ?? 0 })),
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
  const derived = deriveCharacterAbilityValues(character, index);
  if (!derived || derived.proficiencyBonus === null) throw new Error('Atributos e bônus de proficiência não estão disponíveis.');
  const common = { scores: character.abilities!, proficiencyBonus: derived.proficiencyBonus, proficiencyGrants: character.proficiencies,
    difficultyClass: action.difficultyClass, conditionState: character.conditions, random };
  if (action.type === 'skill') return resolveD20Test({ ...common, type: 'skill', skill: action.skill as SkillTestRequest['skill'] });
  if (action.type === 'saving-throw') return resolveD20Test({ ...common, type: 'saving-throw', ability: action.ability } as SavingThrowRequest);
  return resolveD20Test({ ...common, type: 'ability', ability: action.ability } as AbilityTestRequest);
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
