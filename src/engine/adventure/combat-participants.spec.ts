import { CatalogRecord } from '../catalog/catalog-types';
import { createConditionState } from '../rules/conditions';
import { createCreatureHitPointTrack } from '../rules/hit-points-armor';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { endCombatTurn, performCombatAttack, resolveBasicOpponentTurn, startCombat } from './combat';
import { buildSupportedCreature } from './combat-participants';
import { createAdventureRuntimeState, validateAdventureRuntimeState } from './runtime';

function creature(id: string, name: string, actions: unknown[], overrides: Record<string, unknown> = {}): CatalogRecord {
  return { id, name, category: 'monsters', mechanics: { armor_class: 14, hit_points: 13, initiative_bonus: 3,
    size: { name: 'Medium', key: 'medium' }, speed: { walk: 30 }, actions,
    resistances_and_immunities: { damage_immunities: [], damage_resistances: [], damage_vulnerabilities: [], condition_immunities: [] },
    ...overrides }, source: { documentId: 'srd-5.2.1', reference: 'SRD 5.2.1', page: 254 }, relationships: [], execution: 'pending' } as CatalogRecord;
}

function attack(name: string, values: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { name, action_type: 'ACTION', attacks: [{ attack_type: 'WEAPON', to_hit_mod: 5, reach: null, range: null, long_range: null,
    damage_die_count: 1, damage_die_type: 'D6', damage_bonus: 3, damage_type: null,
    extra_damage_type: { key: 'piercing' }, extra_damage_die_count: null, ...values }], ...extra };
}

describe('F13 creature combat adapters', () => {
  it('maps the audited skeleton bow and sword, including poison immunity and bludgeoning vulnerability', () => {
    const skeleton = creature('monsters.skeleton', 'Skeleton', [
      attack('Shortsword', { reach: 5 }), attack('Shortbow', { range: 80, long_range: 320 }),
    ], { resistances_and_immunities: { damage_immunities: [{ key: 'poison' }], damage_resistances: [],
      damage_vulnerabilities: [{ key: 'bludgeoning' }], condition_immunities: [{ key: 'poisoned' }, { key: 'exhaustion' }] } });
    const result = buildSupportedCreature(skeleton, 'crypt-wisp');
    expect(result.hitPoints).toBe(13);
    expect(result.combatant.attacks.map((item) => [item.id, item.melee?.reachFeet, item.ranged?.normalRangeFeet])).toEqual([
      ['shortsword', 5, undefined], ['shortbow', undefined, 80],
    ]);
    expect(result.combatant.damageImmunities).toEqual(['poison']);
    expect(result.combatant.damageVulnerabilities).toEqual(['bludgeoning']);
    expect(result.combatant.conditionImmunities).toEqual(['poisoned', 'exhaustion']);
  });

  it('keeps the zombie melee-only profile and rejects unselected or non-SRD records', () => {
    const zombie = creature('monsters.zombie', 'Zombie', [attack('Slam', { reach: 5, range: null, long_range: null,
      damage_die_type: 'D8', damage_bonus: 1, extra_damage_type: { key: 'bludgeoning' } })],
    { armor_class: 8, hit_points: 15, initiative_bonus: -2, speed: { walk: 20 },
      resistances_and_immunities: { damage_immunities: [{ key: 'poison' }], damage_resistances: [], damage_vulnerabilities: [],
        condition_immunities: [{ key: 'exhaustion' }, { key: 'poisoned' }] } });
    const result = buildSupportedCreature(zombie, 'crypt-wisp');
    expect(result.combatant.speedFeet).toBe(20);
    expect(result.combatant.attacks[0].melee).toEqual({ reachFeet: 5 });
    expect(result.combatant.attacks[0].ranged).toBeUndefined();
    expect(result.combatant.damageImmunities).toEqual(['poison']);
    expect(() => buildSupportedCreature({ ...zombie, id: 'monsters.stone-golem' }, 'crypt-wisp')).toThrow('bloco auditado');
    expect(() => buildSupportedCreature({ ...zombie, source: { documentId: 'other', reference: '', page: 254 } }, 'crypt-wisp')).toThrow('bloco auditado');
  });

  it('adapts a Goblin Minion dagger with both legal attack modes', () => {
    const goblin = creature('monsters.goblin-minion', 'Goblin Minion', [
      attack('Dagger', { reach: 5, range: 20, long_range: 60, damage_die_type: 'D4', damage_bonus: 2 },
      { desc: 'Disengage', action_type: 'ACTION' }),
      { name: 'Nimble Escape', action_type: 'BONUS_ACTION', attacks: [], desc: 'Disengage' },
    ], { armor_class: 12, hit_points: 7, initiative_bonus: 2, size: { name: 'Small', key: 'small' } });
    const result = buildSupportedCreature(goblin, 'goblin-minion');
    expect(result.combatant.attacks[0]).toMatchObject({ melee: { reachFeet: 5 }, ranged: { normalRangeFeet: 20, longRangeFeet: 60 },
      damage: [{ diceCount: 1, dieSides: 4, modifier: 2, damageType: 'piercing' }] });
    expect(result.combatant.bonusActions).toEqual(['disengage']);
  });

  it('uses the Goblin Minion Disengage bonus action to retreat and throw when trapped in melee', () => {
    const goblin = creature('monsters.goblin-minion', 'Goblin Minion', [
      attack('Dagger', { reach: 5, range: 20, long_range: 60, damage_die_type: 'D4', damage_bonus: 2 }),
      { name: 'Nimble Escape', action_type: 'BONUS_ACTION', attacks: [], desc: 'Disengage or Hide' },
    ], { armor_class: 12, hit_points: 7, initiative_bonus: 2, size: { name: 'Small', key: 'small' } });
    const opponent = buildSupportedCreature(goblin, 'goblin-minion');
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    scene.entities = scene.entities.map((entity) => entity.id === 'goblin-minion' ? { ...entity, position: { column: 3.5, row: 2.5 } } : entity);
    let combat = startCombat(createAdventureRuntimeState('f13:goblin-retreat', scene, [
      { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(30) },
      { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(7) },
    ]), [{ id: 'player', name: 'Personagem', team: 'party', armorClass: 10, initiativeModifier: 20,
      speedFeet: 30, attacks: [], bonusActions: [], bonusAttackIds: [], lightAttackIds: [], damageResistances: [], damageImmunities: [],
      damageVulnerabilities: [], conditionImmunities: [] }, opponent.combatant], 'start:goblin-retreat', () => 0.5).state;
    combat = endCombatTurn(combat, 'player-end:goblin-retreat', () => 0.5).state;
    const enemyTurn = resolveBasicOpponentTurn(combat, 'goblin-retreat', () => 0.5);
    expect(enemyTurn.result.steps.map((step) => step['kind'])).toEqual(['bonus-action', 'move', 'attack']);
    expect((enemyTurn.result.steps.at(-1)?.['result'] as { mode: string }).mode).toBe('ranged');
    expect(enemyTurn.state.combat?.turnResources['goblin-minion'].bonusActionAvailable).toBe(false);
    expect(enemyTurn.state.combat?.turnResources['goblin-minion'].disengaged).toBe(true);
  });

  it.each([
    { id: 'monsters.skeleton', name: 'Skeleton', actions: [attack('Shortsword', { reach: 5 }), attack('Shortbow', { range: 80, long_range: 320 })],
      hp: 13, attackId: 'shortbow', mode: 'ranged', speed: 30 },
    { id: 'monsters.zombie', name: 'Zombie', actions: [attack('Slam', { reach: 5, damage_die_type: 'D8', damage_bonus: 1,
      extra_damage_type: { key: 'bludgeoning' } })], hp: 15, attackId: 'slam', mode: 'melee', speed: 20 },
  ])('takes a legal $name turn and ends it through the shared combat runtime', ({ id, name, actions, hp, attackId, mode, speed }) => {
    const selected = creature(id, name, actions, { hit_points: hp, speed: { walk: speed },
      ...(id.endsWith('zombie') ? { armor_class: 8, initiative_bonus: -2 } : {}) });
    const opponent = buildSupportedCreature(selected, 'goblin-minion');
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    const state = createAdventureRuntimeState(`f13:${id}`, scene, [
      { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(30) },
      { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(hp) },
    ]);
    let combat = startCombat(state, [{ id: 'player', name: 'Personagem', team: 'party', armorClass: 10, initiativeModifier: 20,
      speedFeet: 30, attacks: [], bonusActions: [], bonusAttackIds: [], lightAttackIds: [], damageResistances: [], damageImmunities: [],
      damageVulnerabilities: [], conditionImmunities: [] }, opponent.combatant], `start:${id}`, () => 0.5).state;
    combat = endCombatTurn(combat, `player-end:${id}`, () => 0.5).state;
    const enemyTurn = resolveBasicOpponentTurn(combat, `enemy:${id}`, () => 0.5);
    const attackStep = enemyTurn.result.steps.find((step) => step['kind'] === 'attack')?.['result'] as { attackId: string; mode: string } | undefined;
    expect(attackStep).toMatchObject({ attackId, mode });
    expect(enemyTurn.state.actors['player'].hitPoints?.current).toBeLessThan(30);
    const ended = endCombatTurn(enemyTurn.state, `enemy-end:${id}`, () => 0.5);
    expect(ended.result.previousActorId).toBe('goblin-minion');
    expect(ended.result.actorId).toBe('player');
    expect(() => validateAdventureRuntimeState(JSON.parse(JSON.stringify(ended.state)))).not.toThrow();
  });

  it.each([
    { id: 'monsters.goblin-minion', name: 'Goblin Minion', actions: [attack('Dagger', { reach: 5, range: 20, long_range: 60,
      damage_die_type: 'D4', damage_bonus: 2 }), { name: 'Nimble Escape', action_type: 'BONUS_ACTION', attacks: [], desc: 'Disengage or Hide' }],
      hp: 7, armor: 12, initiative: 2, speed: 30, size: 'Small' },
    { id: 'monsters.skeleton', name: 'Skeleton', actions: [attack('Shortsword', { reach: 5 }), attack('Shortbow', { range: 80, long_range: 320 })],
      hp: 13, armor: 14, initiative: 3, speed: 30, size: 'Medium' },
    { id: 'monsters.zombie', name: 'Zombie', actions: [attack('Slam', { reach: 5, range: null, long_range: null,
      damage_die_type: 'D8', damage_bonus: 1, extra_damage_type: { key: 'bludgeoning' } })],
      hp: 15, armor: 8, initiative: -2, speed: 20, size: 'Medium' },
  ])('closes a supported $name encounter as victory through the shared engine', ({ id, name, actions, hp, armor, initiative, speed, size }) => {
    const record = creature(id, name, actions, { hit_points: hp, armor_class: armor, initiative_bonus: initiative, speed: { walk: speed },
      size: { name: size, key: size.toLowerCase() } });
    const opponent = buildSupportedCreature(record, 'goblin-minion');
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    scene.entities = scene.entities.map((entity) => entity.id === 'player' ? { ...entity, position: { column: 3.5, row: 2.5 } } : entity);
    const state = createAdventureRuntimeState(`f13:victory:${id}`, scene, [
      { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(30) },
      { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(hp) },
    ]);
    const player = { id: 'player', name: 'Personagem', team: 'party' as const, armorClass: 10, initiativeModifier: 20, speedFeet: 30,
      attacks: [{ id: 'finisher', name: 'Ataque de teste', attackBonus: 30, melee: { reachFeet: 5 },
        damage: [{ diceCount: 1, dieSides: 4 as const, modifier: 20, damageType: 'bludgeoning' as const }] }],
      bonusActions: [], bonusAttackIds: [], lightAttackIds: [], damageResistances: [], damageImmunities: [], damageVulnerabilities: [],
      conditionImmunities: [] };
    const started = startCombat(state, [player, opponent.combatant], `start:${id}`, () => 0.5).state;
    const victory = performCombatAttack(started, 'player', 'goblin-minion', 'finisher', `finish:${id}`, () => 0.5);

    expect(victory.result.hitPointsAfter).toBe(0);
    expect(victory.state.combat?.status).toBe('victory');
    expect(() => validateAdventureRuntimeState(JSON.parse(JSON.stringify(victory.state)))).not.toThrow();
  });
});
