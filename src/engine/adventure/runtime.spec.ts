import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import {
  advanceRuntimeTime, advanceRuntimeTurn, applyRuntimeCondition, createAdventureRuntimeState, emitRuntimeWorldEvent, removeRuntimeCondition,
  resolveRuntimeCheck, resolveRuntimeDamage, resolveRuntimeMovement, resolveRuntimeRest, validateAdventureRuntimeState,
} from './runtime';
import { createAbilityScoreSet, ABILITY_NAMES, AbilityValues } from '../rules/abilities';
import { applyCondition, createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { createRestState } from '../rules/rests';

const scores = createAbilityScoreSet(Object.fromEntries(ABILITY_NAMES.map((id) => [id, 10])) as AbilityValues);
const source = { id: 'runtime-test', name: 'Teste de runtime' };
const randomFaces = (...faces: number[]) => { const next = [...faces]; return () => ((next.shift() ?? 1) - 0.5) / 20; };
const emptyConditions = () => createConditionState('player');
const scene = () => structuredClone(ADVENTURE_BOARD_SCENES[0]);
function runtime(conditions = emptyConditions(), withRest = false) {
  const hitPoints = createHitPointTrack('fighter', 0);
  const actor = { id: 'player', conditions, hitPoints, ...(withRest ? (() => {
    const { conditions: _conditions, hitPoints: _hitPoints, ...restProfile } = createRestState({ hitPoints, abilities: scores,
      conditions, resources: [], abilityReductions: [], hitPointMaximumReductions: [] });
    return { restProfile };
  })() : {}) };
  return createAdventureRuntimeState('adventure.test', scene(), [actor]);
}

describe('F15-A adventure runtime', () => {
  it('applies and removes sourced conditions immutably and advances actor-scoped turn durations once', () => {
    const initial = runtime();
    const applied = applyRuntimeCondition(initial, 'player', { id: 'slow', condition: 'poisoned', source,
      duration: { kind: 'turn', actorId: 'player', endsAtTurn: 1 } }, 'cmd.apply');
    expect(initial.actors['player'].conditions.applications).toHaveLength(0);
    expect(applied.state.actors['player'].conditions.applications).toHaveLength(1);
    const firstTurn = advanceRuntimeTurn(applied.state, 'player', 'cmd.turn');
    expect(firstTurn.result).toMatchObject({ turn: 1, expiredApplicationIds: ['slow'] });
    const replay = advanceRuntimeTurn(firstTurn.state, 'player', 'cmd.turn');
    expect(replay.replayed).toBe(true);
    expect(replay.state.turnNumbers['player']).toBe(1);
    expect(replay.state.events).toHaveLength(2);
    const removed = applyCondition(firstTurn.state.actors['player'].conditions, { id: 'stun', condition: 'stunned', source, duration: { kind: 'indefinite' } });
    const withStun = { ...firstTurn.state, actors: { ...firstTurn.state.actors, player: { ...firstTurn.state.actors['player'], conditions: removed } } };
    const removal = removeRuntimeCondition(withStun, 'player', 'stun', 'cmd.remove');
    expect(removal.state.actors['player'].conditions.applications).toHaveLength(0);
  });

  it('expires timed and named-event durations without reapplying expiration on replay', () => {
    let state = runtime(applyCondition(emptyConditions(), { id: 'timed', condition: 'blinded', source, duration: { kind: 'time', expiresAt: 30 } }));
    state = applyRuntimeCondition(state, 'player', { id: 'event-bound', condition: 'deafened', source, duration: { kind: 'event', eventId: 'door-opened' } }, 'cmd.event-condition').state;
    const time = advanceRuntimeTime(state, 30, 'cmd.time');
    expect(time.result.expiredApplicationIds).toContain('player:timed');
    const emitted = emitRuntimeWorldEvent(time.state, 'door-opened', 'cmd.door');
    expect(emitted.result.expiredApplicationIds).toContain('player:event-bound');
    const replay = emitRuntimeWorldEvent(emitted.state, 'door-opened', 'cmd.door-repeat');
    expect(replay.replayed).toBe(true);
    expect(replay.state.events.filter((event) => event.kind === 'world-event')).toHaveLength(1);
  });

  it('injects current conditions into checks and movement, then traces deterministic outcomes', () => {
    const poisoned = applyCondition(emptyConditions(), { id: 'poison', condition: 'poisoned', source, duration: { kind: 'indefinite' } });
    const initial = runtime(poisoned);
    const check = resolveRuntimeCheck(initial, 'player', { type: 'ability', ability: 'strength', scores,
      proficiencyBonus: 2, proficiencyGrants: [], difficultyClass: { kind: 'custom', value: 10 } }, 'cmd.check', randomFaces(20, 1));
    expect(check.result.dice.mode).toBe('disadvantage');
    const moved = resolveRuntimeMovement(check.state, 'player', [{ column: 2.5, row: 2.5 }, { column: 3.5, row: 2.5 }], 30, 'cmd.move');
    expect(moved.result).toMatchObject({ distanceTravelledFeet: 5, movementCostFeet: 5 });
    expect(initial.scene.entities.find((item) => item.id === 'player')?.position).toEqual({ column: 2.5, row: 2.5 });
    expect(moved.state.events.map((event) => event.kind)).toEqual(['test-resolved', 'movement-resolved']);
    expect(() => resolveRuntimeMovement(moved.state, 'player', [{ column: 2.5, row: 2.5 }, { column: 3.5, row: 2.5 }], 30, 'cmd.invalid')).toThrow();
    expect(initial.events).toHaveLength(0);
  });

  it('applies petrification resistance and poison immunity to typed damage exactly once', () => {
    const petrified = applyCondition(emptyConditions(), { id: 'stone', condition: 'petrified', source, duration: { kind: 'indefinite' } });
    const initial = runtime(petrified);
    const bludgeoning = resolveRuntimeDamage(initial, 'player', 7, 'bludgeoning', 'cmd.bludgeoning');
    expect(bludgeoning.result).toMatchObject({ requestedDamage: 7, damageAfterMitigation: 3, appliedToHitPoints: 3,
      resistanceSources: [source] });
    const poison = resolveRuntimeDamage(bludgeoning.state, 'player', 5, 'poison', 'cmd.poison');
    expect(poison.result).toMatchObject({ requestedDamage: 5, damageAfterMitigation: 0, appliedToHitPoints: 0, immunitySources: [source] });
    const replay = resolveRuntimeDamage(poison.state, 'player', 5, 'poison', 'cmd.poison');
    expect(replay.replayed).toBe(true);
    expect(replay.state.actors['player'].hitPoints?.current).toBe(7);
    expect(() => resolveRuntimeDamage(poison.state, 'player', 5, 'acid', 'cmd.poison')).toThrow();
  });

  it('composes rests with condition recovery, game time and rest-ID idempotency', () => {
    const exhausted = applyCondition(emptyConditions(), { id: 'fatigue', condition: 'exhaustion', exhaustionLevels: 2,
      source, duration: { kind: 'indefinite' } });
    const initial = runtime(exhausted, true);
    const request = { type: 'long' as const, restId: 'long-runtime', startedAt: 0, endedAt: 480, completed: true,
      sleepMinutes: 360, lightActivityMinutes: 120 };
    const rest = resolveRuntimeRest(initial, 'player', request, 'cmd.rest');
    expect(rest.state.elapsedMinutes).toBe(480);
    expect(rest.state.actors['player'].conditions.applications.find((item) => item.condition === 'exhaustion')?.exhaustionLevels).toBe(1);
    const replay = resolveRuntimeRest(rest.state, 'player', request, 'cmd.rest');
    expect(replay.replayed).toBe(true);
    expect(replay.state.events).toHaveLength(1);
    expect(() => validateAdventureRuntimeState({ ...rest.state, turnNumbers: {} })).toThrow();
  });
});
