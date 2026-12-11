import { parseDiceExpression } from '../dice/dice-engine';
import { CharacterCatalogIndex, CharacterRecord, getCharacterProficiencyBonus } from '../characters/character';
import { deriveCharacterAbilityValues } from '../characters/ability-distribution';
import { getCharacterEquipmentEffects } from '../characters/starting-equipment';
import { CatalogRecord } from '../catalog/catalog-types';
import { DAMAGE_TYPES } from '../rules/hit-points-armor';
import { AbilityName, calculateAbilityModifier, effectiveAbilityScore } from '../rules/abilities';
import { hasSavingThrowProficiency } from '../rules/proficiencies';
import { CombatAttackDefinition, CombatantDefinition, CombatStateError } from './combat-state';

/** Builds only attacks whose weapon fields and resource costs are represented by the current combat engine. */
export function buildCharacterCombatant(character: CharacterRecord, index: CharacterCatalogIndex): CombatantDefinition {
  if (!character.abilities || !character.hitPoints || character.hitPoints.current < 1 || character.hitPoints.dead) {
    throw new CombatStateError('Um personagem sem atributos ou com 0 PV não pode iniciar combate.');
  }
  const derived = deriveCharacterAbilityValues(character, index);
  const proficiencyBonus = getCharacterProficiencyBonus(character);
  const equipment = getCharacterEquipmentEffects(character, index);
  if (!derived || proficiencyBonus === null || !equipment.armorClass) throw new CombatStateError('CA e bônus de proficiência não estão disponíveis.');

  const weapons = new Map<string, { record: CatalogRecord; properties: string[]; proficient: boolean; attackDisadvantage: boolean }>();
  for (const slot of ['mainHand', 'offHand'] as const) {
    const equipped = character.equipment[slot];
    if (!equipped) continue;
    const item = index.catalogs.get(equipped.category)?.records.find((record) => record.id === equipped.id);
    if (!item) continue;
    const weaponId = item.category === 'weapons' ? item.id : item.mechanics['weaponReference'];
    if (typeof weaponId !== 'string') continue;
    const weapon = index.catalogs.get('weapons')?.records.find((record) => record.id === weaponId);
    const equipmentProjection = equipment.weapons.find((entry) => entry.item.id === equipped.id);
    if (!weapon || !equipmentProjection) continue;
    weapons.set(slot, { record: weapon, properties: [...equipmentProjection.properties], proficient: equipmentProjection.proficient,
      attackDisadvantage: equipmentProjection.attackDisadvantage });
  }

  const attacks: CombatAttackDefinition[] = [];
  for (const slot of ['mainHand', 'offHand'] as const) {
    const held = weapons.get(slot);
    if (!held) continue;
    const attack = characterWeaponAttack(held.record, slot, held.proficient, held.attackDisadvantage, derived.modifiers, proficiencyBonus);
    if (attack) attacks.push(attack);
  }
  const abilityModifier = derived.modifiers.strength;
  attacks.push({ id: 'unarmed-strike', name: 'Golpe desarmado', attackBonus: abilityModifier + proficiencyBonus,
    melee: { reachFeet: 5 }, damage: [{ diceCount: 0, dieSides: 4, modifier: 1 + abilityModifier, damageType: 'bludgeoning' }] });
  const main = weapons.get('mainHand'), off = weapons.get('offHand');
  const hasTwoLightWeapons = main && off && main.properties.includes('Light') && off.properties.includes('Light');
  const bonusAttackIds = hasTwoLightWeapons ? ['weapon:mainHand', 'weapon:offHand'] : [];
  const lightAttackIds = hasTwoLightWeapons ? ['weapon:mainHand', 'weapon:offHand'] : [];
  const savingThrows = Object.fromEntries((['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const)
    .map((ability) => [ability, calculateAbilityModifier(effectiveAbilityScore(character.abilities![ability]))
      + (hasSavingThrowProficiency(character.proficiencies, ability) ? proficiencyBonus : 0)])) as Record<AbilityName, number>;
  return { id: 'player', name: character.name, team: 'party', armorClass: equipment.armorClass.total,
    initiativeModifier: derived.modifiers.dexterity, speedFeet: Math.max(0, (character.movement?.walk ?? 0) - equipment.speedPenalty), attacks,
    bonusActions: character.classProgression.some(entry => entry.classId === 'classes.rogue' && entry.levels >= 2) ? ['dash', 'disengage'] : [],
    bonusAttackIds, lightAttackIds, damageResistances: [], damageImmunities: [], damageVulnerabilities: [], conditionImmunities: [], savingThrows };
}

const SUPPORTED_CREATURES = {
  'monsters.goblin-minion': { page: 290, actions: ['Dagger'], bonus: ['Nimble Escape'], ac: 12, hp: 7, initiative: 2, speed: 30, size: 'Small' },
  'monsters.skeleton': { page: 325, actions: ['Shortsword', 'Shortbow'], bonus: [], ac: 14, hp: 13, initiative: 3, speed: 30, size: 'Medium' },
  'monsters.zombie': { page: 343, actions: ['Slam'], bonus: [], ac: 8, hp: 15, initiative: -2, speed: 20, size: 'Medium' },
} as const;

export function isSupportedCreatureId(id: string): id is keyof typeof SUPPORTED_CREATURES {
  return Object.hasOwn(SUPPORTED_CREATURES, id);
}

/** F13-A adapter: only the three blocks audited for the MVP encounter may become combat rules. */
export function buildSupportedCreature(record: CatalogRecord, entityId: string): { combatant: CombatantDefinition; hitPoints: number } {
  const audit = record && SUPPORTED_CREATURES[record.id as keyof typeof SUPPORTED_CREATURES];
  if (!audit || record.category !== 'monsters' || record.execution !== 'pending'
    || record.source?.documentId !== 'srd-5.2.1' || record.source.page !== 254
    || !entityId?.trim()) {
    throw new CombatStateError('A criatura não corresponde a um bloco auditado e executável para F13-A.');
  }
  const mechanics = record.mechanics;
  const actions = mechanics['actions'];
  if (mechanics['armor_class'] !== audit.ac || mechanics['hit_points'] !== audit.hp || mechanics['initiative_bonus'] !== audit.initiative
    || !isRecord(mechanics['speed']) || mechanics['speed']['walk'] !== audit.speed || !isRecord(mechanics['size'])
    || mechanics['size']['name'] !== audit.size || !Array.isArray(actions)) {
    throw new CombatStateError('Os campos essenciais da criatura não passaram pela auditoria F13-A.');
  }
  const selectedActions = actions.filter((action) => isRecord(action) && audit.actions.includes(action['name'] as never));
  if (selectedActions.length !== audit.actions.length || !audit.actions.every((name) => selectedActions.some((action) => isRecord(action) && action['name'] === name))) {
    throw new CombatStateError('As ações da criatura diferem do bloco auditado para F13-A.');
  }
  const attacks = selectedActions.map((action) => buildCreatureAttack(action as Record<string, unknown>));
  if (!attacks.length) throw new CombatStateError('Nenhum ataque suportado foi encontrado no bloco da criatura.');
  const bonusActions = actions.filter((action) => isRecord(action) && audit.bonus.includes(action['name'] as never));
  if (bonusActions.length !== audit.bonus.length || actions.length !== audit.actions.length + audit.bonus.length
    || bonusActions.some((action) => !isRecord(action) || action['action_type'] !== 'BONUS_ACTION'
      || typeof action['desc'] !== 'string' || !action['desc'].includes('Disengage'))) {
    throw new CombatStateError('Habilidade ou característica da criatura difere do bloco auditado para F13-A.');
  }
  const defenses = isRecord(mechanics['resistances_and_immunities']) ? mechanics['resistances_and_immunities'] : {};
  const damageList = (key: string): string[] => Array.isArray(defenses[key]) ? (defenses[key] as unknown[])
    .flatMap((item) => isRecord(item) && typeof item['key'] === 'string' ? [item['key']] : []) : [];
  const allConditionKeys = damageList('condition_immunities');
  if (allConditionKeys.some((key) => !CONDITION_IDS.includes(key as typeof CONDITION_IDS[number]))) {
    throw new CombatStateError('O bloco contém imunidade a condição fora do motor de combate.');
  }
  const conditionKeys = allConditionKeys as CombatantDefinition['conditionImmunities'];
  const combatant: CombatantDefinition = { id: entityId, name: record.name, team: 'hostile',
    armorClass: mechanics['armor_class'] as number, initiativeModifier: mechanics['initiative_bonus'] as number,
    speedFeet: (mechanics['speed'] as Record<string, unknown>)['walk'] as number, attacks,
    bonusActions: bonusActions.length ? ['disengage'] : [], bonusAttackIds: [], lightAttackIds: [],
    damageResistances: damageList('damage_resistances') as CombatantDefinition['damageResistances'],
    damageImmunities: damageList('damage_immunities') as CombatantDefinition['damageImmunities'],
    damageVulnerabilities: damageList('damage_vulnerabilities') as CombatantDefinition['damageVulnerabilities'],
    conditionImmunities: conditionKeys, defenseSource: { id: record.id, name: record.name },
    savingThrows: readAbilityNumberMap(mechanics['saving_throws']) };
  return { combatant, hitPoints: mechanics['hit_points'] as number };
}

/** Backward-compatible name for the F11 fixture; F13 callers use the allowlisted adapter above. */
export function buildF11GoblinMinion(record: CatalogRecord): { combatant: CombatantDefinition; hitPoints: number } {
  return buildSupportedCreature(record, 'goblin-minion');
}

const CONDITION_IDS = ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'] as const;

function buildCreatureAttack(action: Record<string, unknown>): CombatAttackDefinition {
  const values = action['attacks'];
  if (action['action_type'] !== 'ACTION' || !Array.isArray(values) || values.length !== 1 || !isRecord(values[0])) {
    throw new CombatStateError('Ação de criatura não suportada pelo motor de ataques simples.');
  }
  const value = values[0];
  const dieSides = typeof value['damage_die_type'] === 'string' ? Number(value['damage_die_type'].slice(1)) : NaN;
  const baseType = isRecord(value['damage_type']) ? value['damage_type']['key']
    : isRecord(value['extra_damage_type']) ? value['extra_damage_type']['key'] : undefined;
  if (value['attack_type'] !== 'WEAPON' || !Number.isSafeInteger(value['to_hit_mod'])
    || ![4, 6, 8, 10, 12, 20].includes(dieSides) || !Number.isSafeInteger(value['damage_die_count'])
    || !Number.isSafeInteger(value['damage_bonus'] ?? 0) || typeof baseType !== 'string'
    || !DAMAGE_TYPES.includes(baseType as typeof DAMAGE_TYPES[number])) throw new CombatStateError('Ataque de criatura inválido ou não suportado.');
  const damage: CombatAttackDefinition['damage'] = [{ diceCount: value['damage_die_count'] as number, dieSides: dieSides as 4 | 6 | 8 | 10 | 12 | 20,
    modifier: (value['damage_bonus'] as number | null) ?? 0, damageType: baseType as typeof DAMAGE_TYPES[number] }];
  if (value['extra_damage_die_count'] !== null && value['extra_damage_die_count'] !== undefined) {
    const type = isRecord(value['extra_damage_type']) ? value['extra_damage_type']['key'] : undefined;
    const extraSides = typeof value['extra_damage_die_type'] === 'string' ? Number(value['extra_damage_die_type'].slice(1)) : NaN;
    if (!Number.isSafeInteger(value['extra_damage_die_count']) || ![4, 6, 8, 10, 12, 20].includes(extraSides)
      || typeof type !== 'string' || !DAMAGE_TYPES.includes(type as typeof DAMAGE_TYPES[number])) {
      throw new CombatStateError('Dano adicional da criatura não é suportado.');
    }
    damage.push({ diceCount: value['extra_damage_die_count'] as number, dieSides: extraSides as 4 | 6 | 8 | 10 | 12 | 20,
      modifier: (value['extra_damage_bonus'] as number | null) ?? 0, damageType: type as typeof DAMAGE_TYPES[number] });
  }
  const melee = Number.isSafeInteger(value['reach']) && (value['reach'] as number) > 0 ? { reachFeet: value['reach'] as number } : undefined;
  const ranged = Number.isSafeInteger(value['range']) && Number.isSafeInteger(value['long_range'])
    ? { normalRangeFeet: value['range'] as number, longRangeFeet: value['long_range'] as number } : undefined;
  return { id: String(action['name']).toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: String(action['name']),
    attackBonus: value['to_hit_mod'] as number, damage, ...(melee ? { melee } : {}), ...(ranged ? { ranged } : {}) };
}

function readAbilityNumberMap(value: unknown): Partial<Record<AbilityName, number>> {
  if (!isRecord(value)) return {};
  return Object.fromEntries((['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const)
    .flatMap((ability) => Number.isSafeInteger(value[ability]) ? [[ability, value[ability] as number]] : [])) as Partial<Record<AbilityName, number>>;
}

function characterWeaponAttack(record: CatalogRecord, slot: 'mainHand' | 'offHand', proficient: boolean, heavyDisadvantage: boolean,
  modifiers: Record<AbilityName, number>, proficiencyBonus: number): CombatAttackDefinition | undefined {
  const mechanics = record.mechanics;
  const dice = mechanics['damage_dice'];
  const type = isRecord(mechanics['damage_type']) ? mechanics['damage_type']['key'] : undefined;
  if (typeof dice !== 'string' || typeof type !== 'string' || !DAMAGE_TYPES.includes(type as typeof DAMAGE_TYPES[number])) return undefined;
  let parsed;
  try { parsed = parseDiceExpression(dice); } catch { return undefined; }
  const properties = readPropertyNames(mechanics['properties']);
  const thrown = properties.includes('Thrown');
  const ammunition = properties.includes('Ammunition');
  // The character inventory stores ammunition as packs, so individual ranged attacks cannot spend an arrow or bolt yet.
  if (ammunition) return undefined;
  const rangedWeapon = !thrown && typeof mechanics['range'] === 'number' && mechanics['range'] > 0;
  const finesse = properties.includes('Finesse');
  const selectedAbility: AbilityName = rangedWeapon ? 'dexterity'
    : finesse && modifiers.dexterity > modifiers.strength ? 'dexterity' : 'strength';
  const abilityModifier = modifiers[selectedAbility];
  const range = rangedWeapon ? { normalRangeFeet: mechanics['range'] as number, longRangeFeet: mechanics['long_range'] as number }
    : thrown && typeof mechanics['range'] === 'number' && typeof mechanics['long_range'] === 'number'
      ? { normalRangeFeet: mechanics['range'], longRangeFeet: mechanics['long_range'] } : undefined;
  const attack: CombatAttackDefinition = { id: slot === 'mainHand' ? 'weapon:mainHand' : 'weapon:offHand', name: record.name,
    attackBonus: abilityModifier + (proficient ? proficiencyBonus : 0), damage: [{ diceCount: parsed.count, dieSides: parsed.sides,
      modifier: parsed.modifier + abilityModifier, damageType: type as typeof DAMAGE_TYPES[number] }],
    ...(properties.includes('Light') ? { bonusActionDamage: [{ diceCount: parsed.count, dieSides: parsed.sides,
      modifier: parsed.modifier + Math.min(0, abilityModifier), damageType: type as typeof DAMAGE_TYPES[number] }] } : {}),
    ...(rangedWeapon ? {} : { melee: { reachFeet: 5 } }),
    ...(range ? { ranged: range } : {}),
    ...(heavyDisadvantage ? { disadvantageSources: [{ id: `weapon-heavy:${record.id}`, name: 'Arma Pesada: atributo insuficiente' }] } : {}) };
  return attack;
}

function readPropertyNames(value: unknown): string[] {
  return Array.isArray(value) ? value.flatMap((entry) => isRecord(entry) && isRecord(entry['property'])
    && typeof entry['property']['name'] === 'string' ? [entry['property']['name']] : []) : [];
}
function isRecord(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
