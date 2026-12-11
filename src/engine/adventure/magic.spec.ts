import { CharacterRecord } from '../characters/character';
import { CatalogRecord } from '../catalog/catalog-types';
import { createAbilityScoreSet } from '../rules/abilities';
import { applyCondition, createConditionState } from '../rules/conditions';
import { createCreatureHitPointTrack } from '../rules/hit-points-armor';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { endCombatTurn, startCombat, useCombatAction } from './combat';
import { CombatantDefinition } from './combat-state';
import { castAdventureSpell, getAdventureSpellAvailability, useAdventureActionSurge, useAdventureSecondWind } from './magic';
import { createAdventureRuntimeState } from './runtime';
import { resolveRuntimeRest } from './runtime';
import { advanceRuntimeTime } from './runtime';

const scores = createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 16, wisdom: 14, charisma: 10 });
const source = { id: 'class:classes.wizard', name: 'Mago' };
const spell = (id: string, name: string, mechanics: Record<string, unknown>): CatalogRecord => ({ id, name, category: 'spells', mechanics: {
  target_type: 'creature', target_count: 1, shape_type: null, shape_size: null, material_specified: '', material_consumed: false, damage_types: [], ...mechanics },
  source: { documentId: 'srd-5.2.1', reference: name }, relationships: [], execution: 'pending' });
const spells = [
  spell('spells.fire-bolt', 'Fire Bolt', { level: 0, range: 120, casting_time: 'action', concentration: false, ritual: false, verbal: true, somatic: true, material: false,
    duration: 'instantaneous', attack_roll: true, saving_throw_ability: '', damage_roll: '1d10', damage_types: ['fire'] }),
  spell('spells.sacred-flame', 'Sacred Flame', { level: 0, range: 60, casting_time: 'action', concentration: false, ritual: false, verbal: true, somatic: true, material: false,
    duration: 'instantaneous', attack_roll: false, saving_throw_ability: 'dexterity', damage_roll: '1d8', damage_types: ['radiant'] }),
  spell('spells.cure-wounds', 'Cure Wounds', { level: 1, range: 0, casting_time: 'action', concentration: false, ritual: false, verbal: true, somatic: true, material: false,
    duration: 'instantaneous', attack_roll: false, saving_throw_ability: '', damage_roll: '2d8' }),
  spell('spells.hunters-mark', "Hunter's Mark", { level: 1, range: 90, casting_time: 'bonus-action', concentration: true, ritual: false, verbal: true, somatic: false, material: false,
    duration: '1 hour', attack_roll: true, saving_throw_ability: '', damage_roll: '1d6', damage_types: ['force'] }),
  spell('spells.bless', 'Bless', { level: 1, range: 30, casting_time: 'action', concentration: true, ritual: false, verbal: true, material: true }),
];
const character = (updates: Partial<CharacterRecord> = {}): CharacterRecord => ({ id: 'character.test', name: 'Maga', status: 'complete', experience: 0,
  classProgression: [{ classId: 'classes.wizard', levels: 1 }], abilities: scores, proficiencies: [], spellSelections: [
    { spell: { id: 'spells.fire-bolt', category: 'spells' }, kind: 'cantrip', source, ability: 'intelligence' },
    { spell: { id: 'spells.sacred-flame', category: 'spells' }, kind: 'cantrip', source, ability: 'intelligence' },
    { spell: { id: 'spells.cure-wounds', category: 'spells' }, kind: 'prepared', source, ability: 'intelligence' },
    { spell: { id: 'spells.hunters-mark', category: 'spells' }, kind: 'prepared', source, ability: 'intelligence' },
    { spell: { id: 'spells.bless', category: 'spells' }, kind: 'prepared', source, ability: 'intelligence' },
  ], resources: [{ id: 'spell-slot:standard:1', name: 'Espaço de 1º círculo', source, current: 1, maximum: 1,
    recovery: { longRest: 'all', source } }], conditions: createConditionState('character.test'), inventory: [], equipment: {}, ...updates } as CharacterRecord);
function profile(id: 'player' | 'goblin-minion', team: 'party' | 'hostile', armorClass: number): CombatantDefinition {
  return { id, name: id, team, armorClass, initiativeModifier: id === 'player' ? 10 : 0, speedFeet: 30, attacks: [], bonusActions: [],
    bonusAttackIds: [], lightAttackIds: [], damageResistances: [], damageImmunities: [], damageVulnerabilities: [], conditionImmunities: [],
    savingThrows: { dexterity: 2, constitution: 0, wisdom: -1 } };
}
function activeRuntime(char: CharacterRecord) {
  const scene = structuredClone(ADVENTURE_BOARD_SCENES[0]);
  const resources = structuredClone(char.resources);
  let state = createAdventureRuntimeState('adventure.test', scene, [
    { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(8, 4), spellSelections: structuredClone(char.spellSelections),
      restProfile: { abilities: scores, resources, abilityReductions: [], hitPointMaximumReductions: [], lastLongRestCompletedAt: null, appliedRestIds: [] } },
    { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(7) },
  ]);
  state = startCombat(state, [profile('player', 'party', 10), profile('goblin-minion', 'hostile', 12)], 'combat.start', () => 0.5).state;
  return state;
}
const face = (number: number) => (number - 0.5) / 20;

describe('F12-A adventure spell engine', () => {
  it('executes Action Surge once, prohibits a Magic action for the surged action, and persists its resource', () => {
    const fighterResource = { id: 'class-resource:f17b:classes.fighter:action-surge', name: 'Action Surge',
      source: { id: 'class:classes.fighter:action-surge', name: 'Action Surge' }, current: 1, maximum: 1,
      recovery: { shortRest: 1, longRest: 'all' as const, source: { id: 'class:classes.fighter:action-surge', name: 'Action Surge' } } };
    const fighter = character({ classProgression: [{ classId: 'classes.fighter', levels: 2 }], resources: [fighterResource],
      spellSelections: [{ spell: { id: 'spells.fire-bolt', category: 'spells' }, kind: 'cantrip', source, ability: 'intelligence' }] });
    let state = activeRuntime(fighter);
    state.actors['player'].restProfile!.resources = [structuredClone(fighterResource)];
    state = useCombatAction(state, 'player', 'dodge', 'surge.base-action').state;
    const surge = useAdventureActionSurge(state, fighter, 'player', 'surge.use');
    expect(surge.result.usesRemaining).toBe(0);
    expect(surge.state.combat?.turnResources['player']).toMatchObject({ actionAvailable: true, actionSurgeActionAvailable: true });
    expect(() => castAdventureSpell(surge.state, fighter, spells, 'player', { spellId: 'spells.fire-bolt', targetId: 'goblin-minion' }, 'surge.magic'))
      .toThrow('não pode ser usada para conjurar');
    const replay = useAdventureActionSurge(surge.state, fighter, 'player', 'surge.use');
    expect(replay.replayed).toBe(true);
    expect(replay.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    const nonMagicAction = useCombatAction(replay.state, 'player', 'dash', 'surge.dash');
    expect(nonMagicAction.state.combat?.turnResources['player']).toMatchObject({ actionAvailable: false, actionSurgeActionAvailable: false });
    expect(() => useAdventureActionSurge(nonMagicAction.state, fighter, 'player', 'surge.twice')).toThrow('Action Surge exige');
  });

  it('marks only the audited effect whitelist executable and explains unsupported catalog selections', () => {
    const availability = getAdventureSpellAvailability(character(), spells);
    expect(availability.map((entry) => [entry.id, entry.available])).toEqual([
      ['spells.fire-bolt', true], ['spells.sacred-flame', true], ['spells.cure-wounds', true], ['spells.hunters-mark', true], ['spells.bless', false],
    ]);
    expect(availability[4].reason).toContain('ainda não suportado');
  });

  it('validates target before consuming a slot, then heals and spends exactly once with replay', () => {
    const char = character();
    const state = activeRuntime(char);
    expect(() => castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.cure-wounds', targetId: 'goblin-minion' },
      'spell.invalid-target', () => face(10))).toThrow('Alvo incompatível');
    expect(state.actors['player'].restProfile?.resources[0].current).toBe(1);
    const healed = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.cure-wounds', targetId: 'player' },
      'spell.cure', (() => { const values = [face(4), face(4)]; return () => values.shift() ?? face(1); })());
    expect(healed.result.healing).toMatchObject({ rolled: 7, restored: 4 });
    expect(healed.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    expect(healed.state.combat?.turnResources['player'].actionAvailable).toBe(false);
    const replay = castAdventureSpell(healed.state, char, spells, 'player', { spellId: 'spells.cure-wounds', targetId: 'player' }, 'spell.cure', () => face(20));
    expect(replay.replayed).toBe(true);
    expect(replay.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    expect(replay.state.actors['player'].hitPoints?.current).toBe(8);
  });

  it('resolves ranged spell attacks with spell attack bonus, resistance, action cost and no slot for a cantrip', () => {
    const char = character();
    const state = activeRuntime(char);
    const result = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.fire-bolt', targetId: 'goblin-minion' }, 'spell.fire',
      (() => { const values = [face(15), face(6)]; return () => values.shift() ?? face(1); })());
    expect(result.result.attack).toMatchObject({ total: 20, hit: true });
    expect(result.result.damage).toMatchObject({ rolled: 3, applied: 3, damageType: 'fire' });
    expect(result.state.actors['player'].restProfile?.resources[0].current).toBe(1);
    expect(result.state.actors['goblin-minion'].hitPoints?.current).toBe(4);
    expect(result.state.combat?.turnResources['player'].actionAvailable).toBe(false);
  });

  it('applies disadvantage to a ranged spell attack when a hostile creature is within 5 feet', () => {
    const char = character();
    const state = activeRuntime(char);
    state.scene.entities = state.scene.entities.map((entity) => entity.id === 'goblin-minion'
      ? { ...entity, position: { column: 3.5, row: 2.5 } } : entity);
    const rolls = [face(18), face(4)];
    const result = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.fire-bolt', targetId: 'goblin-minion' },
      'spell.fire.adjacent', () => rolls.shift() ?? face(1));

    expect(result.result.attack).toMatchObject({ natural: 4, rollMode: 'disadvantage', hit: false });
    expect(result.state.actors['goblin-minion'].hitPoints?.current).toBe(7);
  });

  it('does not apply close-combat disadvantage from an incapacitated adjacent hostile', () => {
    const char = character();
    const state = activeRuntime(char);
    state.scene.entities = state.scene.entities.map((entity) => entity.id === 'goblin-minion'
      ? { ...entity, position: { column: 3.5, row: 2.5 } } : entity);
    state.actors['goblin-minion'].conditions = applyCondition(state.actors['goblin-minion'].conditions, { id: 'spell.test.incapacitated',
      condition: 'incapacitated', source: { id: 'spell.test', name: 'Condição de teste' }, duration: { kind: 'indefinite' } });
    const rolls = [face(18), face(6)];
    const result = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.fire-bolt', targetId: 'goblin-minion' },
      'spell.fire.adjacent.incapacitated', () => rolls.shift() ?? face(1));

    expect(result.result.attack).toMatchObject({ natural: 18, rollMode: 'normal', hit: true });
  });

  it('resolves Sacred Flame using the target Dexterity save and radiant damage', () => {
    const char = character();
    const state = activeRuntime(char);
    const result = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.sacred-flame', targetId: 'goblin-minion' }, 'spell.sacred-flame',
      (() => { const values = [face(2), 0.6875]; return () => values.shift() ?? face(1); })());
    expect(result.result.save).toMatchObject({ ability: 'dexterity', total: 4, dc: 13, success: false });
    expect(result.result.damage).toMatchObject({ rolled: 6, applied: 6, damageType: 'radiant' });
    expect(result.state.actors['goblin-minion'].hitPoints?.current).toBe(1);
    expect(result.state.actors['player'].restProfile?.resources[0].current).toBe(1);
  });

  it('starts Hunter’s Mark concentration with a slot, expires it on game time, and persists as plain JSON', () => {
    const char = character();
    const state = activeRuntime(char);
    const marked = castAdventureSpell(state, char, spells, 'player', { spellId: 'spells.hunters-mark', targetId: 'goblin-minion' },
      'spell.mark', () => face(5));
    expect(marked.result.effect).toBe('concentration-mark');
    expect(marked.state.actors['player'].concentration).toMatchObject({ spellId: 'spells.hunters-mark', targetId: 'goblin-minion', expiresAtMinute: 60 });
    expect(marked.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    expect(marked.state.combat?.turnResources['player'].bonusActionAvailable).toBe(false);
    expect(JSON.parse(JSON.stringify(marked.state)).actors.player.concentration.spellId).toBe('spells.hunters-mark');
    const expired = advanceRuntimeTime(marked.state, 60, 'spell.mark.expire');
    expect(expired.state.actors['player'].concentration).toBeUndefined();
  });

  it('consumes Ranger free casts in both runtime ledgers and keeps depletion after command replay', () => {
    const source = { id: 'grant:class:classes.ranger:favored-enemy', name: 'Favored Enemy' };
    const mark = { spell: { id: 'spells.hunters-mark', category: 'spells' as const }, kind: 'feature' as const, source, ability: 'wisdom' as const,
      freeCasting: { maximum: 2, current: 2, recovery: 'longRest' as const, canUseSpellSlots: true } };
    const freeResourceId = `spell-free:${source.id}:${mark.spell.id}`;
    const ranger = character({ classProgression: [{ classId: 'classes.ranger', levels: 1 }], spellSelections: [mark], resources: [
      { id: freeResourceId, name: 'Conjuração gratuita: Hunter’s Mark', source, maximum: 2, current: 2,
        recovery: { longRest: 'all', source } },
    ] });
    const state = activeRuntime(ranger);
    const first = castAdventureSpell(state, ranger, spells, 'player', { spellId: mark.spell.id, targetId: 'goblin-minion' }, 'ranger.mark.first', () => face(10));
    expect(first.state.actors['player'].spellSelections?.[0].freeCasting?.current).toBe(1);
    expect(first.state.actors['player'].restProfile?.resources[0].current).toBe(1);
    const replay = castAdventureSpell(first.state, ranger, spells, 'player', { spellId: mark.spell.id, targetId: 'goblin-minion' }, 'ranger.mark.first', () => face(20));
    expect(replay.replayed).toBe(true);
    expect(replay.state.actors['player'].restProfile?.resources[0].current).toBe(1);

    let nextTurn = endCombatTurn(first.state, 'ranger.turn.end-player', () => face(10)).state;
    nextTurn = endCombatTurn(nextTurn, 'ranger.turn.end-hostile', () => face(10)).state;
    const second = castAdventureSpell(nextTurn, ranger, spells, 'player', { spellId: mark.spell.id, targetId: 'goblin-minion' }, 'ranger.mark.second', () => face(10));
    expect(second.state.actors['player'].spellSelections?.[0].freeCasting?.current).toBe(0);
    expect(second.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    const availability = getAdventureSpellAvailability({ ...ranger, spellSelections: second.state.actors['player'].spellSelections }, spells,
      second.state.actors['player'].restProfile?.resources);
    expect(availability[0]).toMatchObject({ available: false, reason: 'Sem conjuração gratuita ou espaço de magia compatível.' });
    let exhaustedTurn = endCombatTurn(second.state, 'ranger.turn.end-player-2', () => face(10)).state;
    exhaustedTurn = endCombatTurn(exhaustedTurn, 'ranger.turn.end-hostile-2', () => face(10)).state;
    expect(() => castAdventureSpell(exhaustedTurn, ranger, spells, 'player', { spellId: mark.spell.id, targetId: 'goblin-minion' },
      'ranger.mark.exhausted', () => face(10))).toThrow('indisponível');
  });

  it('runs Second Wind from its recoverable resource and prevents reuse after spending', () => {
    const char = character({ classProgression: [{ classId: 'classes.fighter', levels: 4 }], spellSelections: [],
      resources: [{ id: 'class-resource:classes.fighter:second-wind', name: 'Second Wind', source, maximum: 3, current: 1,
        recovery: { shortRest: 1, longRest: 'all', source } }] });
    const state = activeRuntime(char);
    const result = useAdventureSecondWind(state, char, 'player', 'feature.second-wind', () => face(5));
    expect(result.result).toEqual({ healed: 4, usesRemaining: 0 });
    expect(result.state.actors['player'].restProfile?.resources[0].current).toBe(0);
    expect(() => useAdventureSecondWind(result.state, char, 'player', 'feature.second-wind-again', () => face(5))).toThrow('indisponível');
    const rested = resolveRuntimeRest(result.state, 'player', { type: 'short', restId: 'feature.short-rest', startedAt: 0, endedAt: 60 },
      'feature.rest', () => face(5));
    expect(rested.state.actors['player'].restProfile?.resources[0].current).toBe(1);
  });
});
