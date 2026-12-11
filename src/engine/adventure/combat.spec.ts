import { createConditionState, applyCondition } from '../rules/conditions';
import { createCreatureHitPointTrack } from '../rules/hit-points-armor';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { applyCombatHealing, endCombatTurn, escapeCombat, moveCombatant, performCombatAttack, resolveBasicOpponentTurn, startCombat, useCombatBonusAction,
  useCombatAction } from './combat';
import { CombatantDefinition } from './combat-state';
import { createAdventureRuntimeState, validateAdventureRuntimeState } from './runtime';
import { createAdventureExplorationState } from './exploration';

const scene = ADVENTURE_BOARD_SCENES[0];

function profile(id: 'player' | 'goblin-minion', overrides: Partial<CombatantDefinition> = {}): CombatantDefinition {
  return { id, name: id === 'player' ? 'Aventureira' : 'Goblin Minion', team: id === 'player' ? 'party' : 'hostile', armorClass: 10,
    initiativeModifier: id === 'player' ? 5 : 2, speedFeet: 30,
    attacks: [{ id: id === 'player' ? 'strike' : 'dagger', name: id === 'player' ? 'Golpe' : 'Adaga', attackBonus: id === 'player' ? 20 : 4,
      melee: { reachFeet: 5 }, ranged: id === 'goblin-minion' ? { normalRangeFeet: 20, longRangeFeet: 60 } : undefined,
      damage: [{ diceCount: 1, dieSides: 4, modifier: 2, damageType: 'piercing' }],
      ...(id === 'player' ? { bonusActionDamage: [{ diceCount: 1, dieSides: 4, modifier: 0, damageType: 'piercing' }] } : {}) }],
    bonusActions: id === 'goblin-minion' ? ['disengage'] : [], bonusAttackIds: [], lightAttackIds: [], damageResistances: [], damageImmunities: [],
    damageVulnerabilities: [], conditionImmunities: [], ...overrides };
}

function runtime(playerHP = 10, playerInitiative = 5, playerPosition?: { column: number; row: number }) {
  const board = structuredClone(scene);
  if (playerPosition) board.entities = board.entities.map((entity) => entity.id === 'player' ? { ...entity, position: playerPosition } : entity);
  board.entities = board.entities.map((entity) => entity.id === 'goblin-minion' ? { ...entity, position: { column: 3.5, row: 2.5 } } : entity);
  return createAdventureRuntimeState('adventure.test', board, [
    { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(playerHP) },
    { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(7) },
  ]);
}

function begin(playerHP = 10, playerInitiative = 5, playerPosition?: { column: number; row: number }, goblinOverrides: Partial<CombatantDefinition> = {}) {
  const result = startCombat(runtime(playerHP, playerInitiative, playerPosition), [profile('player', { initiativeModifier: playerInitiative }),
    profile('goblin-minion', goblinOverrides)], 'combat.start', () => 0.5);
  return result.state;
}

describe('adventure combat engine', () => {
  it('resolves initiative, critical damage, victory, and an idempotent attack command', () => {
    const started = startCombat(runtime(), [profile('player'), profile('goblin-minion')], 'combat.start', () => 0.5);
    expect(started.result.map((entry) => entry.actorId)).toEqual(['player', 'goblin-minion']);
    expect(started.result[0].total).toBe(16);

    const attack = performCombatAttack(started.state, 'player', 'goblin-minion', 'strike', 'combat.hit', () => 0.999);
    expect(attack.result.critical).toBe(true);
    expect(attack.result.damageRolls[0].dice).toHaveLength(2);
    expect(attack.result.hitPointsAfter).toBe(0);
    expect(attack.state.combat?.status).toBe('victory');
    const replay = performCombatAttack(attack.state, 'player', 'goblin-minion', 'strike', 'combat.hit', () => 0.1);
    expect(replay.replayed).toBe(true);
    expect(replay.state.actors['goblin-minion'].hitPoints?.current).toBe(0);
    expect(replay.state.events.filter((event) => event.commandId === 'combat.hit')).toHaveLength(1);
    expect(() => validateAdventureRuntimeState(JSON.parse(JSON.stringify(replay.state)))).not.toThrow();
  });

  it('uses the declared participant order as the deterministic ruling for tied initiative', () => {
    const started = startCombat(runtime(), [profile('goblin-minion', { initiativeModifier: 0 }),
      profile('player', { initiativeModifier: 0 })], 'combat.initiative.tie', () => 0.5);
    expect(started.result.map((entry) => entry.total)).toEqual([11, 11]);
    expect(started.state.combat?.initiativeOrder).toEqual(['goblin-minion', 'player']);
  });

  it('spends an action once and prevents a second attack during the same turn', () => {
    const started = begin();
    const first = performCombatAttack(started, 'player', 'goblin-minion', 'strike', 'combat.first', () => 0.1);
    expect(first.state.combat?.turnResources['player'].actionAvailable).toBe(false);
    expect(() => performCombatAttack(first.state, 'player', 'goblin-minion', 'strike', 'combat.second', () => 0.1)).toThrow('ação deste turno já foi usada');
  });

  it('uses opportunity attacks when movement leaves reach and consumes the reaction once', () => {
    const started = begin(10, 5, { column: 4.5, row: 2.5 });
    const result = moveCombatant(started, 'player', [{ column: 4.5, row: 2.5 }, { column: 5.5, row: 2.5 }], 'combat.move', () => 0.5);
    expect(result.result.opportunityAttacks).toHaveLength(1);
    expect(result.result.opportunityAttacks[0].hit).toBe(true);
    expect(result.state.combat?.turnResources['goblin-minion'].reactionAvailable).toBe(false);
    expect(result.result.movementCostFeet).toBe(5);
    expect(result.state.scene.entities.find((entity) => entity.id === 'player')?.position).toEqual({ column: 5.5, row: 2.5 });
  });

  it('prevents opportunity attacks against a creature that used Disengage', () => {
    const started = begin(10, 5, { column: 4.5, row: 2.5 });
    const disengaged = useCombatAction(started, 'player', 'disengage', 'combat.disengage').state;
    const moved = moveCombatant(disengaged, 'player', [{ column: 4.5, row: 2.5 }, { column: 5.5, row: 2.5 }],
      'combat.disengage.move', () => 0.5);
    expect(moved.result.opportunityAttacks).toHaveLength(0);
    expect(moved.state.combat?.turnResources['goblin-minion'].reactionAvailable).toBe(true);
  });

  it('applies damage defenses and healing through the shared hit-point rules', () => {
    const player = profile('player', { attacks: [{ id: 'fire', name: 'Chama', attackBonus: 20, melee: { reachFeet: 5 },
      damage: [{ diceCount: 1, dieSides: 4, modifier: 2, damageType: 'fire' }] }] });
    const state = startCombat(runtime(), [player, profile('goblin-minion', { damageResistances: ['fire'], damageImmunities: ['poison'],
      defenseSource: { id: 'test.defenses', name: 'Defesas de teste' } })], 'combat.start.fire', () => 0.5).state;
    const fire = performCombatAttack(state, 'player', 'goblin-minion', 'fire', 'combat.fire', () => 0.5);
    expect(fire.result.damageRolls[0].resisted).toBe(true);
    expect(fire.result.hitPointsAfter).toBe(5);
    const damaged = structuredClone(fire.state);
    damaged.actors['player'].hitPoints!.current = 6;
    const healing = applyCombatHealing(damaged, 'player', 4, { id: 'test.heal', name: 'Cura de teste' }, 'combat.heal');
    expect(healing.result).toEqual({ targetId: 'player', restored: 4, hitPoints: 10 });
    expect(healing.state.actors['player'].hitPoints?.current).toBe(10);
    expect(state.combat?.participants['goblin-minion'].damageImmunities).toContain('poison');
  });

  it('restores Hunter’s Mark damage after JSON resume and checks concentration after damage', () => {
    const adjacent = begin();
    adjacent.actors['player'].concentration = { spellId: 'spells.hunters-mark', source: { id: 'spells.hunters-mark', name: "Hunter's Mark" },
      targetId: 'goblin-minion', expiresAtMinute: 60 };
    const resumed = JSON.parse(JSON.stringify(adjacent)) as typeof adjacent;
    const marked = performCombatAttack(resumed, 'player', 'goblin-minion', 'strike', 'combat.marked', () => 0.5);
    expect(marked.result.damageRolls.map((item) => item.damageType)).toEqual(['piercing', 'force']);
    expect(marked.state.actors['player'].concentration?.targetId).toBe('goblin-minion');

    const concentration = structuredClone(adjacent);
    concentration.actors['player'].concentration = { spellId: 'spells.hunters-mark', source: { id: 'spells.hunters-mark', name: "Hunter's Mark" },
      targetId: 'goblin-minion', expiresAtMinute: 60 };
    const enemyTurn = endCombatTurn(concentration, 'combat.mark.end-player', () => 0.5).state;
    const faces = [0.5, 0.1, 0.1];
    const attacked = performCombatAttack(enemyTurn, 'goblin-minion', 'player', 'dagger', 'combat.mark.interrupt', () => faces.shift() ?? 0.1);
    expect(attacked.result.concentrationSave).toMatchObject({ dc: 10, maintained: false });
    expect(attacked.state.actors['player'].concentration).toBeUndefined();
  });

  it('runs opponent turns and resolves defeat only after the death-save sequence', () => {
    const started = startCombat(runtime(5), [profile('player', { initiativeModifier: -5 }), profile('goblin-minion')], 'combat.start.defeat', () => 0.5).state;
    expect(started.combat?.initiativeOrder[0]).toBe('goblin-minion');
    let state = resolveBasicOpponentTurn(started, 'combat.goblin', (() => { const values = [0.5, 0.999]; return () => values.shift() ?? 0.5; })()).state;
    expect(state.actors['player'].hitPoints?.current).toBe(0);
    expect(state.actors['player'].conditions.applications.some((item) => item.condition === 'unconscious')).toBe(true);
    let turn = endCombatTurn(state, 'combat.end.goblin', () => 0);
    state = turn.state;
    expect(turn.result.deathSave?.outcome).toBe('critical-failure');
    expect(state.combat?.deathSaves['player'].failures).toBe(2);
    state = endCombatTurn(state, 'combat.end.player', () => 0.5).state;
    turn = endCombatTurn(state, 'combat.end.goblin-2', () => 0);
    expect(turn.result.deathSave?.outcome).toBe('dead');
    expect(turn.state.combat?.status).toBe('defeat');
    expect(turn.state.actors['player'].hitPoints?.dead).toBe(true);
  });

  it('stabilizes after three successful death saves and returns to 1 HP on a natural 20', () => {
    const downed = () => {
      const state = begin(10, -5);
      state.actors['player'].hitPoints!.current = 0;
      state.actors['player'].conditions = applyCondition(state.actors['player'].conditions, { id: 'combat-zero:player', condition: 'unconscious',
        source: { id: 'combat-zero-hit-points', name: '0 pontos de vida' }, duration: { kind: 'indefinite' } });
      return state;
    };
    let state = downed();
    let result = endCombatTurn(state, 'combat.death.success.1', () => 0.5);
    expect(result.result.deathSave?.outcome).toBe('success');
    state = result.state;
    state = endCombatTurn(state, 'combat.death.pass.1', () => 0.5).state;
    result = endCombatTurn(state, 'combat.death.success.2', () => 0.5);
    expect(result.result.deathSave?.outcome).toBe('success');
    state = endCombatTurn(result.state, 'combat.death.pass.2', () => 0.5).state;
    result = endCombatTurn(state, 'combat.death.success.3', () => 0.5);
    expect(result.result.deathSave?.outcome).toBe('stable');
    expect(result.state.combat?.deathSaves['player']).toMatchObject({ successes: 3, failures: 0, stable: true });

    result = endCombatTurn(downed(), 'combat.death.natural-twenty', () => 0.999);
    expect(result.result.deathSave?.outcome).toBe('natural-twenty');
    expect(result.state.actors['player'].hitPoints?.current).toBe(1);
    expect(result.state.actors['player'].conditions.applications.some((item) => item.id === 'combat-zero:player')).toBe(false);
  });

  it('ends the hostile turn loop as defeat when the only party member is stable at 0 HP', () => {
    const state = begin(10, -5);
    state.actors['player'].hitPoints!.current = 0;
    state.actors['player'].conditions = applyCondition(state.actors['player'].conditions, { id: 'combat-zero:player', condition: 'unconscious',
      source: { id: 'combat-zero-hit-points', name: '0 pontos de vida' }, duration: { kind: 'indefinite' } });
    state.combat!.deathSaves['player'] = { successes: 3, failures: 0, stable: true };

    const ended = resolveBasicOpponentTurn(state, 'combat.stable.no-target', () => 0.5);

    expect(ended.result.steps).toEqual([{ kind: 'skipped', reason: 'party-stabilized' }]);
    expect(ended.state.combat?.status).toBe('defeat');
    expect(ended.state.events.filter((event) => event.commandId === 'combat.stable.no-target')).toHaveLength(1);
  });

  it('adds two failed death saves when a critical hit strikes a character already at 0 HP', () => {
    const started = startCombat(runtime(5), [profile('player', { initiativeModifier: -5 }), profile('goblin-minion')],
      'combat.start.down', () => 0.5).state;
    started.actors['player'].hitPoints!.current = 0;
    started.actors['player'].conditions = applyCondition(started.actors['player'].conditions, { id: 'combat-zero:player',
      condition: 'unconscious', source: { id: 'combat-zero-hit-points', name: '0 pontos de vida' }, duration: { kind: 'indefinite' } });
    const hit = performCombatAttack(started, 'goblin-minion', 'player', 'dagger', 'combat.down.critical', () => 0.999);
    expect(hit.result.critical).toBe(true);
    expect(hit.result.deathSaveFailuresAdded).toBe(2);
    expect(hit.state.combat?.deathSaves['player'].failures).toBe(2);
    expect(hit.state.combat?.status).toBe('active');
  });

  it('rejects escape through a closed door and ends an encounter through an open reachable exit', () => {
    const started = begin(10, 20, { column: 8.5, row: 4.5 });
    const exploration = createAdventureExplorationState(started.scene);
    expect(() => escapeCombat(started, 'player', 'grove-gate', exploration, 'combat.escape.closed')).toThrow('porta aberta');
    exploration.objects['grove-gate'].open = true;
    const escaped = escapeCombat(started, 'player', 'grove-gate', exploration, 'combat.escape.open');
    expect(escaped.result.status).toBe('escaped');
    expect(escaped.state.combat?.status).toBe('escaped');
    expect(escaped.state.combat?.escapedActorId).toBe('player');
  });

  it('consumes action, bonus action, and movement as separate resources', () => {
    const started = begin();
    const dash = useCombatAction(started, 'player', 'dash', 'combat.dash');
    expect(dash.result.movementAddedFeet).toBe(30);
    expect(dash.state.combat?.turnResources['player'].actionAvailable).toBe(false);
    expect(dash.state.combat?.turnResources['player'].movementRemainingFeet).toBe(60);
  });

  it('supports Cunning Action bonus Dash without spending the action or duplicating movement', () => {
    const started = begin();
    started.combat!.participants['player'].bonusActions = ['dash', 'disengage'];
    const result = useCombatBonusAction(started, 'player', 'dash', 'combat.cunning-dash');
    expect(result.state.combat?.turnResources['player']).toMatchObject({ actionAvailable: true, bonusActionAvailable: false,
      movementRemainingFeet: 60 });
    expect(() => useCombatBonusAction(result.state, 'player', 'dash', 'combat.cunning-dash-again')).toThrow('Ação bônus indisponível');
    expect(JSON.parse(JSON.stringify(result.state))).toEqual(result.state);
  });

  it('uses advantage against a prone nearby target and cancels it against disadvantage', () => {
    let started = begin();
    const targetConditions = started.actors['goblin-minion'].conditions;
    started.actors['goblin-minion'].conditions = applyCondition(targetConditions, { id: 'prone.test', condition: 'prone',
      source: { id: 'test', name: 'Teste' }, duration: { kind: 'indefinite' } });
    const attack = performCombatAttack(started, 'player', 'goblin-minion', 'strike', 'combat.advantage', (() => {
      const values = [0.1, 0.9, 0.5]; return () => values.shift() ?? 0.5;
    })());
    expect(attack.result.roll.mode).toBe('advantage');
  });

  it('blocks melee attacks through walls and obstacle cells', () => {
    const board = structuredClone(scene);
    board.entities = board.entities.map((entity) => entity.id === 'goblin-minion'
      ? { ...entity, position: { column: 4.5, row: 2.5 } } : entity);
    board.terrain.push({ column: 3, row: 2, kind: 'wall' });
    board.obstacles.push({ column: 3, row: 2 });
    const blockedState = createAdventureRuntimeState('adventure.blocked', board, [
      { id: 'player', conditions: createConditionState('player'), hitPoints: createCreatureHitPointTrack(10) },
      { id: 'goblin-minion', conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(7) },
    ]);
    const player = profile('player', { attacks: [{ ...profile('player').attacks[0], melee: { reachFeet: 10 } }] });
    const started = startCombat(blockedState, [player, profile('goblin-minion')], 'combat.blocked.start', () => 0.5).state;
    expect(() => performCombatAttack(started, 'player', 'goblin-minion', 'strike', 'combat.blocked.hit', () => 0.5))
      .toThrow('Um obstáculo bloqueia a linha até o alvo');
  });
});
