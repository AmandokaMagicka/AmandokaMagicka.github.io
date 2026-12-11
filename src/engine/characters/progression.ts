import { CharacterCatalogIndex, CharacterRecord, CharacterCatalogReference, getCharacterLevel } from './character';
import { acquireCharacterItem, transactCharacterCurrency } from './inventory-economy';
import { AbilityName, effectiveAbilityScore } from '../rules/abilities';
import { gainHitPointLevel, SrdClassId } from '../rules/hit-points-armor';
import { getAvailableClassFeatureNames } from './origins';
import { getCharacterSubclassOptions } from './class-species';
import { classFeatureContracts, reconcileClassFeatureResources } from './class-features';

/** D&D 2024 SRD XP thresholds for character levels 1–20. */
export const LEVEL_XP_THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000] as const;

export interface AdventureReward {
  id: string;
  experience: number;
  copper?: number;
  item?: { reference: CharacterCatalogReference; quantity: number };
}
export interface LevelUpResult {
  character: CharacterRecord;
  previousLevel: number;
  newLevel: number;
  classId: SrdClassId;
  hitPointGain: number;
  hitPointMethod: 'fixed' | 'rolled';
  newlyAvailableClassFeatures: string[];
  unsupportedFeatureEffects: string[];
  partialFeatureEffects: string[];
}
export interface LevelUpChoices {
  subclassId?: string;
  abilityIncreases?: readonly { ability: AbilityName; amount: 1 | 2 }[];
}

/** Small authored F17-A rewards attached to existing playable triggers; F16-A will add its mission table. */
export const ADVENTURE_REWARDS = {
  moonAltar: { id: 'exploration:moon-altar:activated', experience: 50 } satisfies AdventureReward,
  hollowBellInvestigation: { id: 'investigation:mystery.hollow-bell:resolved', experience: 75 } satisfies AdventureReward,
  hollowBellObjective: { id: 'objective:mystery.hollow-bell:completed', experience: 150, copper: 500,
    item: { reference: { id: 'equipment.component-pouch', category: 'equipment' }, quantity: 1 } } satisfies AdventureReward,
  hollowBellClimax: { id: 'objective:mystery.hollow-bell:guardian-defeated', experience: 25 } satisfies AdventureReward,
} as const;

export class ProgressionError extends Error {
  constructor(message: string, readonly code: 'invalid-reward' | 'not-eligible' | 'invalid-choice' | 'unsupported') {
    super(message); this.name = 'ProgressionError';
  }
}

/** Applies XP, copper, and catalog items as one immutable, repeat-safe reward. */
export function applyAdventureReward(character: CharacterRecord, index: CharacterCatalogIndex, reward: AdventureReward): CharacterRecord {
  if (!reward || typeof reward.id !== 'string' || !/^[\w:.-]{1,160}$/.test(reward.id)
    || !Number.isSafeInteger(reward.experience) || reward.experience < 0 || reward.experience > 1_000_000
    || reward.copper !== undefined && (!Number.isSafeInteger(reward.copper) || reward.copper < 0 || reward.copper > 1_000_000)
    || reward.item !== undefined && (!reward.item.reference || !Number.isSafeInteger(reward.item.quantity) || reward.item.quantity < 1)) {
    throw new ProgressionError('Recompensa inválida.', 'invalid-reward');
  }
  if ((character.experienceEventIds ?? []).includes(reward.id)) return character;
  let next: CharacterRecord = { ...character, experience: character.experience + reward.experience,
    experienceEventIds: [...(character.experienceEventIds ?? []), reward.id] };
  if (!Number.isSafeInteger(next.experience)) throw new ProgressionError('Experiência excede o limite seguro.', 'invalid-reward');
  if (reward.copper) next = transactCharacterCurrency(next, reward.copper, `reward:${reward.id}:currency`);
  if (reward.item) next = acquireCharacterItem(next, index, reward.item.reference, reward.item.quantity, `reward:${reward.id}:item`);
  return next;
}

export function experienceRequiredForLevel(level: number): number {
  if (!Number.isSafeInteger(level) || level < 1 || level > 20) throw new ProgressionError('Nível deve estar entre 1 e 20.', 'invalid-choice');
  return LEVEL_XP_THRESHOLDS[level - 1];
}

export function canAdvanceCharacterLevel(character: CharacterRecord): boolean {
  const level = getCharacterLevel(character);
  return level > 0 && level < 20 && character.experience >= LEVEL_XP_THRESHOLDS[level];
}

/** Advances one class level and reuses the shared hit-point and character feature projection rules. */
export function advanceCharacterLevel(character: CharacterRecord, index: CharacterCatalogIndex,
  classId: string, method: 'fixed' | 'rolled', random?: () => number, choices: LevelUpChoices = {}): LevelUpResult {
  const previousLevel = getCharacterLevel(character);
  if (!canAdvanceCharacterLevel(character)) throw new ProgressionError('Experiência insuficiente ou limite de nível atingido.', 'not-eligible');
  const entryIndex = character.classProgression.findIndex((entry) => entry.classId === classId);
  const classKey = classId.replace(/^classes\./, '') as SrdClassId;
  if (entryIndex < 0 || !Object.hasOwn({ barbarian:1,bard:1,cleric:1,druid:1,fighter:1,monk:1,paladin:1,ranger:1,rogue:1,sorcerer:1,warlock:1,wizard:1 }, classKey)) {
    throw new ProgressionError('Escolha uma classe SRD já presente na ficha.', 'invalid-choice');
  }
  if (!character.hitPoints) throw new ProgressionError('A ficha não possui progressão de pontos de vida.', 'unsupported');
  const previousFeatures = new Set(getAvailableClassFeatureNames(character.classProgression, index));
  const targetClassLevel = character.classProgression[entryIndex].levels + 1;
  const subclassOptions = targetClassLevel === 3 ? getCharacterSubclassOptions(index, classId) : [];
  if (subclassOptions.length && (!choices.subclassId || !subclassOptions.some((item) => item.id === choices.subclassId))) {
    throw new ProgressionError('Escolha uma subclasse desta classe para avançar ao 3º nível.', 'invalid-choice');
  }
  const progression = character.classProgression.map((entry, i) => i === entryIndex
    ? { ...entry, levels: entry.levels + 1, ...(choices.subclassId ? { subclassId: choices.subclassId } : {}) } : { ...entry });
  const gain = gainHitPointLevel(character.hitPoints, classKey, method, random);
  let next: CharacterRecord = reconcileClassFeatureResources({ ...character, classProgression: progression, hitPoints: gain.track });
  const newlyAvailableClassFeatures = getAvailableClassFeatureNames(progression, index).filter((name) => !previousFeatures.has(name));
  if (newlyAvailableClassFeatures.includes('Ability Score Improvement')) {
    if (!choices.abilityIncreases) throw new ProgressionError('Escolha +2 em um atributo ou +1 em dois atributos para o Ability Score Improvement.', 'invalid-choice');
    next = applyAbilityScoreImprovement(next, choices.abilityIncreases, `level:${previousLevel + 1}:asi:${classId}`);
  }
  // Features outside this execution boundary remain visible as explicitly unavailable.
  const featureStatus = new Map(classFeatureContracts(next).map(feature => [feature.feature, feature.status]));
  return { character: next, previousLevel, newLevel: previousLevel + 1, classId: classKey,
    hitPointGain: gain.gain.gained, hitPointMethod: method, newlyAvailableClassFeatures,
    unsupportedFeatureEffects: newlyAvailableClassFeatures.filter((name) => !['supported','partial'].includes(featureStatus.get(name) ?? 'unavailable')),
    partialFeatureEffects: newlyAvailableClassFeatures.filter((name) => featureStatus.get(name) === 'partial') };
}

/** Builds a legal ASI choice; increases are permanently sourced and obey the SRD score cap. */
export function applyAbilityScoreImprovement(character: CharacterRecord,
  increases: readonly { ability: AbilityName; amount: 1 | 2 }[], sourceId: string): CharacterRecord {
  if (!character.abilities || !Array.isArray(increases) || !increases.length || increases.length > 2
    || increases.reduce((sum, choice) => sum + choice.amount, 0) !== 2
    || new Set(increases.map((choice) => choice.ability)).size !== increases.length
    || !/^[\w:.-]{1,120}$/.test(sourceId)) throw new ProgressionError('Escolha de melhoria de atributo inválida.', 'invalid-choice');
  const abilities = structuredClone(character.abilities);
  for (const choice of increases as readonly { ability: AbilityName; amount: 1 | 2 }[]) {
    if (effectiveAbilityScore(abilities[choice.ability]) + choice.amount > 20) throw new ProgressionError('A melhoria não pode elevar atributo acima de 20.', 'invalid-choice');
    abilities[choice.ability].modifications.push({ id: `${sourceId}:${choice.ability}`, source: 'Ability Score Improvement',
      amount: choice.amount, kind: 'bonus', duration: 'permanent' });
  }
  return { ...character, abilities };
}
