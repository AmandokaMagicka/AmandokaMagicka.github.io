import { AbilityName, ABILITY_NAMES } from '../rules/abilities';
import { CLASS_HIT_DICE, hitDieForClass, SrdClassId } from '../rules/hit-points-armor';
import { SKILL_NAMES, SkillName } from '../rules/proficiencies';
import { CatalogRecord } from './catalog-types';

export interface EngineSkillReference {
  id: SkillName;
  ability: AbilityName;
}

/** Stable legacy catalog ID to engine contract; display/localized names never select an engine ID. */
export const LEGACY_SKILL_ENGINE_BINDINGS = {
  'skills.acrobatics': { id: 'acrobatics', ability: 'dexterity' },
  'skills.animal-handling': { id: 'animalHandling', ability: 'wisdom' },
  'skills.arcana': { id: 'arcana', ability: 'intelligence' },
  'skills.athletics': { id: 'athletics', ability: 'strength' },
  'skills.deception': { id: 'deception', ability: 'charisma' },
  'skills.history': { id: 'history', ability: 'intelligence' },
  'skills.insight': { id: 'insight', ability: 'wisdom' },
  'skills.intimidation': { id: 'intimidation', ability: 'charisma' },
  'skills.investigation': { id: 'investigation', ability: 'intelligence' },
  'skills.medicine': { id: 'medicine', ability: 'wisdom' },
  'skills.nature': { id: 'nature', ability: 'intelligence' },
  'skills.perception': { id: 'perception', ability: 'wisdom' },
  'skills.performance': { id: 'performance', ability: 'charisma' },
  'skills.persuasion': { id: 'persuasion', ability: 'charisma' },
  'skills.religion': { id: 'religion', ability: 'intelligence' },
  'skills.sleight-of-hand': { id: 'sleightOfHand', ability: 'dexterity' },
  'skills.stealth': { id: 'stealth', ability: 'dexterity' },
  'skills.survival': { id: 'survival', ability: 'wisdom' },
} as const satisfies Record<string, { id: SkillName; ability: AbilityName }>;

/** Bridges a stable legacy catalog ID to the existing skill engine identifier. */
export function toEngineSkillReference(record: CatalogRecord): EngineSkillReference {
  if (record.category !== 'skills') throw new Error('O registro não é uma perícia.');
  const binding = LEGACY_SKILL_ENGINE_BINDINGS[record.id as keyof typeof LEGACY_SKILL_ENGINE_BINDINGS];
  const ability = record.mechanics['ability'];
  if (!binding || !(SKILL_NAMES as readonly string[]).includes(binding.id)
      || !(ABILITY_NAMES as readonly string[]).includes(ability as string) || ability !== binding.ability) {
    throw new Error(`Perícia incompatível com o motor de regras: ${record.id}.`);
  }
  return { id: binding.id, ability: binding.ability };
}

/** Returns the already-supported class identifier and Hit Die without recalculating HP rules. */
export function toEngineClassReference(record: CatalogRecord): { id: SrdClassId; hitDie: number } {
  if (record.category !== 'classes') throw new Error('O registro não é uma classe.');
  const id = record.id.slice('classes.'.length) as SrdClassId;
  if (!(id in CLASS_HIT_DICE)) throw new Error(`Classe incompatível com o motor de pontos de vida: ${record.id}.`);
  return { id, hitDie: hitDieForClass(id) };
}
