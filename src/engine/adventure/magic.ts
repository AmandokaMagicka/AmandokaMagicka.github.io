import { CharacterRecord, CharacterSpell, getCharacterProficiencyBonus, getCharacterSpellcastingStats } from '../characters/character';
import { SpellSlotKind, spendSpellSlot } from '../characters/spell-slots';
import { CatalogRecord } from '../catalog/catalog-types';
import { RandomSource, rollDiceExpression } from '../dice/dice-engine';
import { activeConditions } from '../rules/conditions';
import { AbilityName, effectiveAbilityScore } from '../rules/abilities';
import { applyDamageWithDefenses, healHitPoints, DamageType } from '../rules/hit-points-armor';
import { AdventureRuntimeState, RuntimeCommandResult, recordRuntimeCombatCommand } from './runtime';
import { measureBoardReach, hasClearBoardLineOfSight } from './movement';
import { resolveCombatSpellAttackRoll } from './combat';

/** Only these catalog entries have complete, audited effects in the F12-A adventure slice. */
export const ADVENTURE_EXECUTABLE_SPELLS = ['spells.fire-bolt', 'spells.sacred-flame', 'spells.cure-wounds', 'spells.healing-word', 'spells.hunters-mark'] as const;
export type AdventureSpellId = typeof ADVENTURE_EXECUTABLE_SPELLS[number];
export type AdventureSpellEffect = 'spell-attack-damage' | 'save-damage' | 'healing' | 'concentration-mark';
export interface AdventureSpellAvailability {
  id: string; name: string; available: boolean; reason: string; level: number; effect?: AdventureSpellEffect;
  castingTime?: 'action' | 'bonus-action'; rangeFeet?: number; concentration?: boolean; duration?: string;
}
export interface AdventureSpellResolution {
  spellId: string; spellName: string; actorId: string; targetId: string; effect: AdventureSpellEffect;
  slot?: { kind: SpellSlotKind; circle: number }; freeCasting: boolean;
  attack?: { natural: number; total: number; hit: boolean; critical: boolean; targetArmorClass: number; rollMode: 'normal' | 'advantage' | 'disadvantage' };
  save?: { ability: AbilityName; total: number; dc: number; success: boolean };
  damage?: { rolled: number; applied: number; damageType: DamageType };
  healing?: { rolled: number; restored: number; wasted: number };
  concentrationSave?: { dc: number; total: number; maintained: boolean };
}
export interface CastAdventureSpellRequest { spellId: string; targetId: string; slotKind?: SpellSlotKind; slotCircle?: number }
export interface AdventureFeatureAvailability { id: 'second-wind'; name: string; available: boolean; reason: string; uses: number; maximum: number }
export interface ActionSurgeAvailability { available: boolean; reason: string; uses: number; maximum: number }

const EFFECTS: Record<AdventureSpellId, { effect: AdventureSpellEffect; range: number; castingTime: 'action' | 'bonus-action'; damageType?: DamageType }> = {
  'spells.fire-bolt': { effect: 'spell-attack-damage', range: 120, castingTime: 'action', damageType: 'fire' },
  'spells.sacred-flame': { effect: 'save-damage', range: 60, castingTime: 'action', damageType: 'radiant' },
  'spells.cure-wounds': { effect: 'healing', range: 5, castingTime: 'action' },
  'spells.healing-word': { effect: 'healing', range: 60, castingTime: 'bonus-action' },
  'spells.hunters-mark': { effect: 'concentration-mark', range: 90, castingTime: 'bonus-action' },
};

/** Returns every selected spell and an explicit reason when the effect is not executable. */
export function getAdventureSpellAvailability(character: CharacterRecord, catalog: readonly CatalogRecord[], resources = character.resources): AdventureSpellAvailability[] {
  const selections = character.spellSelections ?? [];
  return selections.map((selection) => {
    const record = catalog.find((item) => item.id === selection.spell.id);
    const level = record?.mechanics['level'];
    const configured = (ADVENTURE_EXECUTABLE_SPELLS as readonly string[]).includes(selection.spell.id);
    const definition = configured ? EFFECTS[selection.spell.id as AdventureSpellId] : undefined;
    let reason = '';
    if (!record) reason = 'Registro ausente do catálogo.';
    else if (!configured) reason = 'Efeito de aventura ainda não suportado.';
    else if (!hasAuditedMechanics(record, definition!)) reason = 'Campos mecânicos não correspondem ao efeito auditado.';
    else if (!Number.isSafeInteger(level) || (level as number) < 0 || (level as number) > 9) reason = 'Círculo inválido no catálogo.';
    else if (character.classProgression.length === 0 || !character.abilities) reason = 'Ficha sem progressão ou atributos de conjuração.';
    else if (!getCharacterSpellcastingStats(character).some((entry) => entry.source.id === selection.source.id)) reason = 'Atributo de conjuração indisponível para esta origem.';
    else if (!selection.freeCasting?.unlimited && (level as number) > 0 && !hasSlot(resources, selection, level as number)) reason = 'Sem conjuração gratuita ou espaço de magia compatível.';
    return { id: selection.spell.id, name: record?.name ?? selection.spell.id, available: !reason, reason: reason || 'Disponível',
      level: typeof level === 'number' ? level : -1, ...(definition && !reason ? { effect: definition.effect,
        castingTime: definition.castingTime, rangeFeet: definition.range, concentration: definition.effect === 'concentration-mark',
        duration: String(record?.mechanics['duration'] ?? 'instantânea') } : {}) };
  });
}

export function getAdventureFeatureAvailability(character: CharacterRecord, resources = character.resources): AdventureFeatureAvailability[] {
  const fighterLevel = character.classProgression.find((entry) => entry.classId === 'classes.fighter')?.levels ?? 0;
  if (!fighterLevel) return [];
  const maximum = fighterLevel >= 10 ? 4 : fighterLevel >= 4 ? 3 : 2;
  const resource = resources.find((entry) => entry.id === 'class-resource:classes.fighter:second-wind');
  return [{ id: 'second-wind', name: 'Second Wind', available: !!resource && resource.current > 0,
    reason: !resource ? 'Recurso da característica ausente no runtime.' : resource.current <= 0 ? 'Usos esgotados; recupera 1 no descanso curto e todos no longo.' : 'Disponível',
    uses: resource?.current ?? 0, maximum: resource?.maximum ?? maximum }];
}

export function useAdventureSecondWind(state: AdventureRuntimeState, character: CharacterRecord, actorId: string,
  commandId: string, random: RandomSource = Math.random): RuntimeCommandResult<{ healed: number; usesRemaining: number }> {
  const signature = JSON.stringify(['combat-action', actorId, { feature: 'second-wind' }]);
  const prior = state.events.find((event) => event.commandId === commandId);
  if (prior) {
    if (prior.signature !== signature) throw new Error('ID de comando já usado com outra operação.');
    return { state: structuredClone(state), event: structuredClone(prior), replayed: true,
      result: structuredClone((prior.details['result'] as Record<string, unknown>)?.['resolution']) as { healed: number; usesRemaining: number } };
  }
  const actor = state.actors[actorId], fighterLevel = character.classProgression.find((entry) => entry.classId === 'classes.fighter')?.levels ?? 0;
  const resource = actor?.restProfile?.resources.find((entry) => entry.id === 'class-resource:classes.fighter:second-wind');
  if (!fighterLevel || !actor?.hitPoints || actor.hitPoints.current <= 0 || actor.hitPoints.dead
    || activeConditions(actor.conditions).has('incapacitated') || !resource || resource.current <= 0
    || actor.hitPoints.current >= actor.hitPoints.maximum) throw new Error('Second Wind indisponível neste estado.');
  const combat = state.combat;
  const bonus = combat?.status === 'active' ? combat.turnResources[actorId] : undefined;
  if (combat?.status === 'active' && (combat.initiativeOrder[combat.turnIndex] !== actorId || !bonus?.bonusActionAvailable)) {
    throw new Error('Second Wind exige ação bônus disponível no turno do personagem.');
  }
  const next = structuredClone(state), nextActor = next.actors[actorId];
  const roll = rollDiceExpression('1d10', 'normal', random);
  const healed = healHitPoints(nextActor.hitPoints!, roll.total + fighterLevel);
  nextActor.hitPoints = healed.track;
  nextActor.restProfile!.resources = nextActor.restProfile!.resources.map((entry) => entry.id === resource.id
    ? { ...entry, current: entry.current - 1 } : entry);
  if (next.combat?.status === 'active') next.combat.turnResources[actorId].bonusActionAvailable = false;
  const result = { healed: healed.restored, usesRemaining: resource.current - 1 };
  const command = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, { feature: 'second-wind' },
    { feature: 'second-wind', resolution: result }, [resource.source]);
  return { ...command, result };
}

/** Grants the non-Magic action after the base action was spent; the combat engine consumes it exactly once. */
export function getActionSurgeAvailability(character: CharacterRecord, resources = character.resources): ActionSurgeAvailability {
  const level = character.classProgression.find(entry => entry.classId === 'classes.fighter')?.levels ?? 0;
  const resource = resources.find(entry => entry.id === 'class-resource:f17b:classes.fighter:action-surge');
  return { available: level >= 2 && !!resource && resource.current > 0,
    reason: level < 2 ? 'Requer Guerreiro de nível 2.' : !resource ? 'Recurso Action Surge ausente.'
      : resource.current < 1 ? 'Uso gasto; recupera no descanso curto ou longo.' : 'Disponível após gastar a ação normal; a ação adicional não pode conjurar magia.',
    uses: resource?.current ?? 0, maximum: resource?.maximum ?? (level >= 2 ? 1 : 0) };
}

export function useAdventureActionSurge(state: AdventureRuntimeState, character: CharacterRecord, actorId: string,
  commandId: string): RuntimeCommandResult<{ usesRemaining: number }> {
  const operation = { feature: 'action-surge' };
  const signature = JSON.stringify(['combat-action', actorId, operation]);
  const prior = state.events.find(event => event.commandId === commandId);
  if (prior) {
    if (prior.signature !== signature) throw new Error('ID de comando já usado com outra operação.');
    return { state: structuredClone(state), event: structuredClone(prior), replayed: true,
      result: structuredClone((prior.details['result'] as Record<string, unknown>)?.['resolution']) as { usesRemaining: number } };
  }
  const actor = state.actors[actorId], fighterLevel = character.classProgression.find(entry => entry.classId === 'classes.fighter')?.levels ?? 0;
  const resource = actor?.restProfile?.resources.find(entry => entry.id === 'class-resource:f17b:classes.fighter:action-surge');
  const combat = state.combat;
  if (fighterLevel < 2 || !resource || resource.current < 1 || !combat || combat.status !== 'active'
    || combat.initiativeOrder[combat.turnIndex] !== actorId || !combat.turnResources[actorId]
    || combat.turnResources[actorId].actionAvailable || combat.turnResources[actorId].actionSurgeActionAvailable) {
    throw new Error('Action Surge exige uso disponível e ação normal já gasta no turno do Guerreiro.');
  }
  const next = structuredClone(state), nextCombat = next.combat!, nextActor = next.actors[actorId];
  nextCombat.turnResources[actorId].actionAvailable = true;
  nextCombat.turnResources[actorId].actionSurgeActionAvailable = true;
  const persistedResource = nextActor.restProfile!.resources.find(entry => entry.id === resource.id)!;
  persistedResource.current -= 1;
  const resolution = { usesRemaining: persistedResource.current };
  const command = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, operation,
    { feature: 'action-surge', resolution }, [resource.source]);
  return { ...command, result: resolution };
}

/** Resolves a selected spell atomically: all legality checks happen on a clone before any cost is committed. */
export function castAdventureSpell(state: AdventureRuntimeState, character: CharacterRecord, catalog: readonly CatalogRecord[],
  actorId: string, request: CastAdventureSpellRequest, commandId: string, random: RandomSource = Math.random): RuntimeCommandResult<AdventureSpellResolution> {
  const signature = JSON.stringify(['combat-action', actorId, request]);
  const prior = state.events.find((event) => event.commandId === commandId);
  if (prior) {
    if (prior.signature !== signature) throw new Error('ID de comando já usado com outra operação.');
    return { state: structuredClone(state), event: structuredClone(prior), replayed: true,
      result: structuredClone((prior.details['result'] as Record<string, unknown>)?.['spell']) as AdventureSpellResolution };
  }
  const availability = getAdventureSpellAvailability(character, catalog, state.actors[actorId]?.restProfile?.resources ?? [])
    .find((entry) => entry.id === request.spellId);
  if (!availability?.available) throw new Error(availability?.reason ?? 'Magia não selecionada por este personagem.');
  const actor = state.actors[actorId], combat = state.combat;
  if (!actor?.hitPoints || actor.hitPoints.current <= 0 || actor.hitPoints.dead || activeConditions(actor.conditions).has('incapacitated')) {
    throw new Error('Personagem não pode conjurar enquanto estiver incapacitado ou sem PV.');
  }
  if (combat?.status === 'active' && (combat.initiativeOrder[combat.turnIndex] !== actorId || !combat.turnResources[actorId])) {
    throw new Error('A conjuração só pode ocorrer no turno do personagem.');
  }
  const selection = actor.spellSelections?.find((entry) => entry.spell.id === request.spellId)
    ?? character.spellSelections?.find((entry) => entry.spell.id === request.spellId);
  if (!selection) throw new Error('Magia não selecionada por este personagem.');
  const record = catalog.find((item) => item.id === request.spellId)!;
  const definition = EFFECTS[request.spellId as AdventureSpellId];
  const level = record.mechanics['level'] as number;
  const sourceStats = getCharacterSpellcastingStats(character).find((entry) => entry.source.id === selection.source.id);
  if (!sourceStats) throw new Error('Atributo de conjuração indisponível.');
  const target = state.scene.entities.find((entity) => entity.id === request.targetId);
  const targetActor = state.actors[request.targetId];
  const targetProfile = combat?.participants[request.targetId];
  if (!target || !targetActor?.hitPoints || targetActor.hitPoints.dead) throw new Error('Alvo sem perfil executável no runtime.');
  const healer = definition.effect === 'healing';
  if (healer ? (combat?.status === 'active' && targetProfile?.team !== 'party') || (!combat && request.targetId !== actorId)
    : !combat || !targetProfile || targetProfile.team === 'party' || targetActor.hitPoints.current <= 0) {
    throw new Error('Alvo incompatível com o efeito da magia.');
  }
  const casterEntity = state.scene.entities.find((entity) => entity.id === actorId);
  if (!casterEntity) throw new Error('Conjurador ausente da cena.');
  const distance = measureBoardReach(state.scene, casterEntity, target).distanceFeet;
  if (distance > definition.range || !hasClearBoardLineOfSight(state.scene, casterEntity, target)) throw new Error('Alvo fora de alcance ou sem linha desobstruída.');
  if (definition.effect === 'healing' && targetActor.hitPoints.current >= targetActor.hitPoints.maximum) throw new Error('O alvo não precisa de cura.');
  const resources = combat?.turnResources[actorId];
  const costsAction = definition.castingTime === 'action';
  if (combat?.status === 'active' && (costsAction ? !resources?.actionAvailable : !resources?.bonusActionAvailable)) {
    throw new Error(`A ${definition.castingTime === 'action' ? 'ação' : 'ação bônus'} deste turno já foi usada.`);
  }
  if (costsAction && resources?.actionSurgeActionAvailable) throw new Error('Action Surge não pode ser usada para conjurar uma magia.');
  let next = structuredClone(state);
  const nextActor = next.actors[actorId];
  const nextTargetActor = next.actors[request.targetId];
  const nextSelection = nextActor.spellSelections?.find((entry) => entry.spell.id === request.spellId);
  const free = selection.freeCasting?.unlimited === true || (nextSelection?.freeCasting?.current ?? selection.freeCasting?.current ?? 0) > 0;
  let chosenSlot: { kind: SpellSlotKind; circle: number } | undefined;
  if (level > 0 && !free) {
    const slots = nextActor.restProfile?.resources ?? [];
    const preferredKind = request.slotKind ?? (selection.source.id.includes('warlock') ? 'pact' : 'standard');
    const usable = slots.filter((slot) => slot.id.startsWith(`spell-slot:${preferredKind}:`) && slot.current > 0
      && Number(slot.id.split(':').at(-1)) >= level).sort((a, b) => Number(a.id.split(':').at(-1)) - Number(b.id.split(':').at(-1)));
    const kind = request.slotKind ?? (usable.length ? preferredKind : preferredKind === 'pact' ? 'standard' : 'pact');
    const circle = request.slotCircle ?? Number(usable.find((slot) => slot.id.startsWith(`spell-slot:${kind}:`))?.id.split(':').at(-1) ?? level);
    if (circle < level) throw new Error('O espaço escolhido é inferior ao círculo da magia.');
    const slotId = `spell-slot:${kind}:${circle}`;
    if (!slots.some((slot) => slot.id === slotId && slot.current > 0)) throw new Error('Espaço de magia indisponível.');
    nextActor.restProfile!.resources = spendSpellSlot(slots, circle, kind);
    chosenSlot = { kind, circle };
  } else if (free && !selection.freeCasting?.unlimited && nextSelection?.freeCasting) {
    nextSelection.freeCasting.current -= 1;
    const resourceId = nextSelection.freeCasting.resourceId ?? `spell-free:${nextSelection.source.id}:${nextSelection.spell.id}`;
    const freeResource = nextActor.restProfile?.resources.find((resource) => resource.id === resourceId);
    if (freeResource) freeResource.current = Math.max(0, freeResource.current - 1);
  }
  const spellAbilityScore = effectiveAbilityScore(character.abilities![selection.ability]);
  const abilityModifier = Math.floor((spellAbilityScore - 10) / 2);
  const resolution: AdventureSpellResolution = { spellId: record.id, spellName: record.name, actorId, targetId: request.targetId,
    effect: definition.effect, freeCasting: free, ...(chosenSlot ? { slot: chosenSlot } : {}) };
  if (definition.effect === 'spell-attack-damage') {
    if (!targetProfile) throw new Error('Perfil de combate ausente para ataque mágico.');
    const attackRoll = resolveCombatSpellAttackRoll(next, actorId, request.targetId, {
      id: record.id, name: record.name, attackBonus: sourceStats.attackBonus,
      ranged: { normalRangeFeet: definition.range, longRangeFeet: definition.range },
      damage: [{ diceCount: 1, dieSides: 10, modifier: 0, damageType: definition.damageType! }],
    }, random);
    const { total, critical, hit } = attackRoll;
    resolution.attack = { natural: attackRoll.selected, total, hit, critical, targetArmorClass: targetProfile.armorClass, rollMode: attackRoll.mode };
    if (hit) {
      const dice = level === 0 ? damageDiceForCantrip(character, level, record) : String(record.mechanics['damage_roll']);
      const parsed = rollDiceExpression(dice, 'normal', random);
      const amount = parsed.total * (critical ? 2 : 1);
      const damageType = definition.damageType!;
      const damage = applyDamageWithDefenses(nextTargetActor.hitPoints!, amount, damageType, nextTargetActor.conditions,
        [{ source: { id: targetProfile.id, name: targetProfile.name }, resistances: targetProfile.damageResistances,
          immunities: targetProfile.damageImmunities, vulnerabilities: targetProfile.damageVulnerabilities }]);
      nextTargetActor.hitPoints = damage.track;
      resolution.damage = { rolled: amount, applied: damage.damageAfterMitigation, damageType };
    }
  } else if (definition.effect === 'save-damage') {
    if (!targetProfile) throw new Error('Perfil de combate ausente para salvaguarda mágica.');
    const saveAbility = record.mechanics['saving_throw_ability'] as AbilityName;
    const saveModifier = targetProfile.savingThrows?.[saveAbility] ?? 0;
    const roll = rollDiceExpression('1d20', 'normal', random);
    const dc = sourceStats.saveDC;
    const success = roll.total + saveModifier >= dc;
    resolution.save = { ability: saveAbility, total: roll.total + saveModifier, dc, success };
    if (!success) {
      const parsed = rollDiceExpression(damageDiceForCantrip(character, level, record), 'normal', random);
      const damageType = definition.damageType!;
      const damage = applyDamageWithDefenses(nextTargetActor.hitPoints!, parsed.total, damageType, nextTargetActor.conditions,
        [{ source: { id: targetProfile.id, name: targetProfile.name }, resistances: targetProfile.damageResistances,
          immunities: targetProfile.damageImmunities, vulnerabilities: targetProfile.damageVulnerabilities }]);
      nextTargetActor.hitPoints = damage.track;
      resolution.damage = { rolled: parsed.total, applied: damage.damageAfterMitigation, damageType };
    }
  } else if (definition.effect === 'concentration-mark') {
    const durationMinutes = chosenSlot?.circle && chosenSlot.circle >= 5 ? 1440 : chosenSlot?.circle && chosenSlot.circle >= 3 ? 480 : 60;
    nextActor.concentration = { spellId: record.id, source: { id: record.id, name: record.name }, targetId: request.targetId,
      expiresAtMinute: next.elapsedMinutes + durationMinutes };
  } else {
    const diceExpression = record.mechanics['damage_roll'];
    if (typeof diceExpression !== 'string') throw new Error('Expressão de cura ausente no catálogo.');
    const roll = rollDiceExpression(upcastDice(diceExpression, level, chosenSlot?.circle ?? level), 'normal', random);
    const healed = healHitPoints(nextTargetActor.hitPoints!, Math.max(0, roll.total + abilityModifier));
    nextTargetActor.hitPoints = healed.track;
    resolution.healing = { rolled: Math.max(0, roll.total + abilityModifier), restored: healed.restored, wasted: healed.wasted };
    if (healed.track.current > 0) {
      const unconscious = nextTargetActor.conditions.applications.find((item) => item.condition === 'unconscious' && item.id === `combat-zero:${request.targetId}`);
      if (unconscious) nextTargetActor.conditions = { ...nextTargetActor.conditions, applications: nextTargetActor.conditions.applications.filter((item) => item.id !== unconscious.id) };
      if (next.combat?.deathSaves[request.targetId]) next.combat.deathSaves[request.targetId] = { successes: 0, failures: 0, stable: false };
    }
  }
  if ((resolution.damage?.applied ?? 0) > 0 && nextTargetActor.concentration) {
    const dc = Math.max(10, Math.floor(resolution.damage!.applied / 2));
    const die = rollDiceExpression('1d20', 'normal', random);
    const total = die.total + (targetProfile?.savingThrows?.constitution ?? 0);
    const maintained = total >= dc;
    if (!maintained) nextTargetActor.concentration = undefined;
    resolution.concentrationSave = { dc, total, maintained };
  }
  if (combat?.status === 'active') {
    if (costsAction) {
      next.combat!.turnResources[actorId].actionAvailable = false;
      next.combat!.turnResources[actorId].actionSurgeActionAvailable = false;
    }
    else next.combat!.turnResources[actorId].bonusActionAvailable = false;
  }
  const command = recordRuntimeCombatCommand(next, commandId, 'combat-action', actorId, request,
    { spell: resolution }, [{ id: selection.source.id, name: selection.source.name }, { id: record.id, name: record.name }]);
  return { ...command, result: resolution };
}

function hasSlot(resources: CharacterRecord['resources'], selection: CharacterSpell, level: number): boolean {
  if (selection.freeCasting?.unlimited || (selection.freeCasting?.current ?? 0) > 0) return true;
  const kind: SpellSlotKind = selection.source.id.includes('warlock') ? 'pact' : 'standard';
  return resources.some((resource) => resource.id.startsWith(`spell-slot:${kind}:`) && Number(resource.id.split(':').at(-1)) >= level && resource.current > 0);
}
function hasAuditedMechanics(record: CatalogRecord, effect: { effect: AdventureSpellEffect; range: number; castingTime: string }): boolean {
  const m = record.mechanics;
  const catalogRange = effect.range === 5 ? 0 : effect.range;
  const common = record.execution === 'pending' && m['range'] === catalogRange && m['casting_time'] === effect.castingTime
    && m['concentration'] === (effect.effect === 'concentration-mark') && m['ritual'] === false
    && m['target_type'] === 'creature' && m['target_count'] === 1 && m['shape_type'] === null && m['shape_size'] === null
    && m['material'] === false && m['material_specified'] === '' && m['material_consumed'] === false;
  if (!common) return false;
  switch (record.id) {
    case 'spells.fire-bolt': return m['level'] === 0 && m['verbal'] === true && m['somatic'] === true && m['duration'] === 'instantaneous'
      && m['attack_roll'] === true && m['saving_throw_ability'] === '' && m['damage_roll'] === '1d10' && hasDamageType(m, 'fire');
    case 'spells.sacred-flame': return m['level'] === 0 && m['verbal'] === true && m['somatic'] === true && m['duration'] === 'instantaneous'
      && m['attack_roll'] === false && m['saving_throw_ability'] === 'dexterity' && m['damage_roll'] === '1d8' && hasDamageType(m, 'radiant');
    case 'spells.cure-wounds': return m['level'] === 1 && m['verbal'] === true && m['somatic'] === true && m['duration'] === 'instantaneous'
      && m['attack_roll'] === false && m['saving_throw_ability'] === '' && m['damage_roll'] === '2d8' && emptyDamageTypes(m);
    case 'spells.healing-word': return m['level'] === 1 && m['verbal'] === true && m['somatic'] === false && m['duration'] === 'instantaneous'
      && m['attack_roll'] === false && m['saving_throw_ability'] === '' && m['damage_roll'] === '2d4' && emptyDamageTypes(m);
    case 'spells.hunters-mark': return m['level'] === 1 && m['verbal'] === true && m['somatic'] === false && m['duration'] === '1 hour'
      && m['attack_roll'] === true && m['saving_throw_ability'] === '' && m['damage_roll'] === '1d6' && hasDamageType(m, 'force');
    default: return false;
  }
}
function hasDamageType(mechanics: Record<string, unknown>, type: string): boolean {
  return Array.isArray(mechanics['damage_types']) && mechanics['damage_types'].length === 1 && mechanics['damage_types'][0] === type;
}
function emptyDamageTypes(mechanics: Record<string, unknown>): boolean {
  return Array.isArray(mechanics['damage_types']) && mechanics['damage_types'].length === 0;
}
function damageDiceForCantrip(character: CharacterRecord, level: number, record: CatalogRecord): string {
  if ((record.mechanics['level'] as number) !== 0) return String(record.mechanics['damage_roll']);
  const total = character.classProgression.reduce((sum, entry) => sum + entry.levels, 0);
  const tier = total >= 17 ? 4 : total >= 11 ? 3 : total >= 5 ? 2 : 1;
  const base = String(record.mechanics['damage_roll']);
  return `${tier}${base.slice(base.indexOf('d'))}`;
}
function upcastDice(expression: string, baseLevel: number, slotLevel: number): string {
  const match = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/.exec(expression);
  if (!match) throw new Error('Expressão de efeito não suportada.');
  const extraDice = Math.max(0, slotLevel - baseLevel) * (baseLevel === 1 ? 2 : 0);
  return `${Number(match[1]) + extraDice}d${match[2]}${match[3] ? `${match[3]}${match[4]}` : ''}`;
}
