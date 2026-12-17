import { createAbilityScoreSet } from '../rules/abilities';
import { D20TestRequest } from '../rules/checks';
import { ContentPackEffectDsl } from './content-pack-effects';
import {
  EffectRuntimeDefinition, EffectRuntimeSource, activateContentPackEffect, advanceContentPackEffectClock,
  assessContentPackEffectCapability, createContentPackEffectRuntimeState, expireContentPackEffectsOnRest,
  removeContentPackEffect, resolveContentPackEffectD20Test, validateContentPackEffectRuntimeState,
} from './content-pack-effect-runtime';

const PACKAGE_ID = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
const HERO = 'hero-1';

function effect(overrides: Partial<ContentPackEffectDsl> = {}): ContentPackEffectDsl {
  return {
    format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'steady-hand', trigger: 'passive', target: 'self',
    preconditions: [], operations: [{ op: 'modifier', target: 'test-roll', amount: 5 }],
    duration: { kind: 'indefinite' }, cost: { action: 'free', resources: [] }, stacking: { policy: 'replace', maxStacks: 1 },
    ...overrides,
  };
}
function source(overrides: Partial<EffectRuntimeSource> = {}): EffectRuntimeSource {
  return { packageId: PACKAGE_ID, packageVersion: '1.0.0', category: 'feats', recordId: 'steady-feat',
    recordRevision: 2, effectId: 'steady-hand', ...overrides };
}
function definition(declaration = effect(), origin = source()): EffectRuntimeDefinition {
  return { source: origin, recordName: 'Mão firme', effect: declaration };
}
function clock(turn = 0, elapsedMinutes = 0) { return { actorTurns: { [HERO]: turn }, elapsedMinutes }; }
function request(): D20TestRequest {
  return { type: 'ability', ability: 'strength', scores: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10,
    intelligence: 10, wisdom: 10, charisma: 10 }), proficiencyBonus: 2, proficiencyGrants: [],
    difficultyClass: { kind: 'custom', value: 15 } };
}
function snapshot(abilityScore = 10) {
  return { self: { level: 1, abilities: { strength: abilityScore }, conditions: [], resources: {} } };
}

describe('V04-05 Homebrew effect runtime', () => {
  it('changes a real character d20 result using the existing pure rules consumer and preserves source attribution', () => {
    const initial = createContentPackEffectRuntimeState({ kind: 'character', id: HERO });
    const activated = activateContentPackEffect(initial, definition(), 'apply-1', HERO, clock());
    const plain = resolveContentPackEffectD20Test(initial, HERO, request(), snapshot(), clock(), 'roll-plain', () => 0.8);
    const affected = resolveContentPackEffectD20Test(activated.state, HERO, request(), snapshot(), clock(), 'roll-homebrew', () => 0.8);

    expect(plain.result.total).toBe(17);
    expect(affected.result.total).toBe(22);
    expect(affected.result.success).toBe(true);
    expect(affected.result.modifiers).toContainEqual(expect.objectContaining({ kind: 'circumstantial', amount: 5,
      sources: [{ id: 'apply-1:0', name: 'Mão firme: steady-hand' }] }));
  });

  it('requires explicit random input and yields the same replay after persistence without a second application', () => {
    const activated = activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: HERO }),
      definition(), 'apply-1', HERO, clock());
    const first = resolveContentPackEffectD20Test(activated.state, HERO, request(), snapshot(), clock(), 'roll-1', () => 0.8);
    const reloaded = validateContentPackEffectRuntimeState(JSON.parse(JSON.stringify(first.state)));
    const replay = resolveContentPackEffectD20Test(reloaded, HERO, request(), snapshot(), clock(), 'roll-1', () => 0.1);
    expect(replay.replayed).toBe(true);
    expect(replay.result).toEqual(first.result);
    expect(replay.state.commands).toHaveLength(first.state.commands.length);
    expect(replay.state.activeEffects).toHaveLength(1);
    expect(activateContentPackEffect(replay.state, definition(), 'apply-1', HERO, clock()).replayed).toBe(true);
  });

  it('consumes instant duration after one accepted test and leaves a deterministic replay record', () => {
    const once = effect({ duration: { kind: 'instant' } });
    const activated = activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: HERO }),
      definition(once), 'instant-1', HERO, clock());
    const first = resolveContentPackEffectD20Test(activated.state, HERO, request(), snapshot(), clock(), 'instant-check-1', () => 0.8);
    expect(first.result.total).toBe(22);
    expect(first.state.activeEffects).toHaveLength(0);
    const replay = resolveContentPackEffectD20Test(first.state, HERO, request(), snapshot(), clock(), 'instant-check-1', () => 0.1);
    expect(replay.replayed).toBe(true);
    expect(replay.result.total).toBe(22);
    const following = resolveContentPackEffectD20Test(replay.state, HERO, request(), snapshot(), clock(), 'instant-check-2', () => 0.8);
    expect(following.result.total).toBe(17);
  });

  it('blocks resource/action costs, unsupported operations, non-self targets and result-dependent preconditions', () => {
    const actionCost = assessContentPackEffectCapability(effect({ trigger: 'd20-test', cost: { action: 'bonus-action', resources: [] } }), source());
    const resourceCost = assessContentPackEffectCapability(effect({ trigger: 'd20-test', cost: { action: 'free', resources: [{ resourceId: 'focus', amount: 1 }] } }), source());
    const unsupported = assessContentPackEffectCapability(effect({ operations: [{ op: 'modifier', target: 'armor-class', amount: 1 }] }), source());
    const outcome = assessContentPackEffectCapability(effect({ trigger: 'd20-test', preconditions: [{ kind: 'test-outcome', outcome: 'success' }] }), source());
    const chosen = assessContentPackEffectCapability(effect({ target: 'chosen-creature' }), source());

    expect(actionCost.mechanicallyExecutable).toBe(false);
    expect(actionCost.diagnostics.map(({ code }) => code)).toContain('capability.action-cost');
    expect(resourceCost.diagnostics.map(({ code }) => code)).toContain('capability.resource-cost');
    expect(unsupported.diagnostics.map(({ code }) => code)).toContain('capability.modifier-target');
    expect(outcome.diagnostics.map(({ code }) => code)).toContain('capability.precondition-order');
    expect(chosen.diagnostics.map(({ code }) => code)).toContain('capability.target');
    expect(() => activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: HERO }),
      definition(effect({ operations: [{ op: 'modifier', target: 'armor-class', amount: 1 }] }), source()),
      'blocked', HERO, clock())).toThrowError(expect.objectContaining({ code: 'runtime.capability-blocked' }));
  });

  it('rejects invalid DSL and source/revision identity without attempting a partial transition', () => {
    const invalid = effect({ id: 'Bad ID' });
    expect(assessContentPackEffectCapability(invalid).mechanicallyExecutable).toBe(false);
    expect(() => activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: HERO }),
      definition(effect(), source({ recordRevision: 0 })), 'bad-source', HERO, clock())).toThrowError(
      expect.objectContaining({ code: 'runtime.source-invalid' }));
    const invalidDsl = assessContentPackEffectCapability({ ...effect(), arbitraryCode: 'return 1' });
    expect(invalidDsl.diagnostics[0].code).toBe('field.unknown');
  });

  it('evaluates typed conditions and does not consume an effect when a precondition fails', () => {
    const conditional = effect({ preconditions: [{ kind: 'ability-score-at-least', target: 'self', ability: 'strength', value: 12 }] });
    const activated = activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: HERO }),
      definition(conditional), 'conditional-1', HERO, clock());
    const unmet = resolveContentPackEffectD20Test(activated.state, HERO, request(), snapshot(10), clock(), 'missed-condition', () => 0.8);
    expect(unmet.result.total).toBe(17);
    expect(unmet.state.activeEffects).toHaveLength(1);
    expect(unmet.diagnostics.map(({ code }) => code)).toContain('precondition.not-met');
    const met = resolveContentPackEffectD20Test(unmet.state, HERO, request(), snapshot(12), clock(), 'met-condition', () => 0.8);
    expect(met.result.total).toBe(22);
  });

  it('applies replace, refresh, highest and independent stacking with their declared limits', () => {
    const base = createContentPackEffectRuntimeState({ kind: 'character', id: HERO });
    let replaced = activateContentPackEffect(base, definition(), 'replace-1', HERO, clock()).state;
    replaced = activateContentPackEffect(replaced, definition(), 'replace-2', HERO, clock()).state;
    expect(replaced.activeEffects.map(({ applicationId }) => applicationId)).toEqual(['replace-2']);

    const refresh = effect({ stacking: { policy: 'refresh', maxStacks: 1 }, duration: { kind: 'minutes', value: 5 } });
    let refreshed = activateContentPackEffect(base, definition(refresh), 'refresh-1', HERO, clock(0, 1)).state;
    refreshed = activateContentPackEffect(refreshed, definition(refresh), 'refresh-2', HERO, clock(0, 3)).state;
    expect(refreshed.activeEffects).toHaveLength(1);
    expect(refreshed.activeEffects[0].applicationId).toBe('refresh-1');
    expect(refreshed.activeEffects[0].expires).toEqual({ kind: 'time', minute: 8 });

    const highest = effect({ stacking: { policy: 'highest', maxStacks: 1 } });
    expect(assessContentPackEffectCapability(highest).diagnostics.map(({ code }) => code)).toContain('capability.stacking-group');
    expect(() => activateContentPackEffect(base, definition(highest), 'highest-1', HERO, clock()))
      .toThrowError(expect.objectContaining({ code: 'runtime.capability-blocked' }));
    let fixedSource = activateContentPackEffect(base, definition(), 'source-v1', HERO, clock()).state;
    expect(() => activateContentPackEffect(fixedSource, definition(effect({ operations: [
      { op: 'modifier', target: 'test-roll', amount: 6 },
    ] })), 'source-changed', HERO, clock())).toThrowError(expect.objectContaining({ code: 'runtime.source-version-conflict' }));

    const independent = effect({ stacking: { policy: 'independent', maxStacks: 2 } });
    let independentState = activateContentPackEffect(base, definition(independent), 'independent-1', HERO, clock()).state;
    independentState = activateContentPackEffect(independentState, definition(independent), 'independent-2', HERO, clock()).state;
    expect(independentState.activeEffects).toHaveLength(2);
    expect(() => activateContentPackEffect(independentState, definition(independent), 'independent-3', HERO, clock()))
      .toThrowError(expect.objectContaining({ code: 'runtime.stack-limit' }));
  });

  it('removes effects once and expires turn/minute/hour durations and rest-bounded effects', () => {
    const base = createContentPackEffectRuntimeState({ kind: 'character', id: HERO });
    let state = activateContentPackEffect(base, definition(effect({ duration: { kind: 'turns', value: 2 } })), 'turn-effect', HERO, clock(3)).state;
    state = activateContentPackEffect(state, definition(effect({ id: 'minute', duration: { kind: 'minutes', value: 4 } }), source({ effectId: 'minute' })), 'minute-effect', HERO, clock(3, 10)).state;
    state = activateContentPackEffect(state, definition(effect({ id: 'hour', duration: { kind: 'hours', value: 1 } }), source({ effectId: 'hour' })), 'hour-effect', HERO, clock(3, 10)).state;
    state = activateContentPackEffect(state, definition(effect({ id: 'short-rest', duration: { kind: 'until-rest', rest: 'short' } }), source({ effectId: 'short-rest' })), 'rest-effect', HERO, clock(3, 10)).state;
    state = activateContentPackEffect(state, definition(effect({ id: 'removable' }), source({ effectId: 'removable' })), 'removable-effect', HERO, clock(3, 10)).state;

    const early = advanceContentPackEffectClock(state, clock(4, 14), 'advance-early');
    expect(early.result.expiredApplicationIds).toContain('minute-effect');
    expect(early.result.expiredApplicationIds).not.toContain('turn-effect');
    expect(early.state.activeEffects.some(({ applicationId }) => applicationId === 'hour-effect')).toBe(true);
    const removed = removeContentPackEffect(early.state, 'removable-effect', 'remove-one');
    expect(removed.result.removed).toBe(true);
    expect(removeContentPackEffect(removed.state, 'removable-effect', 'remove-one').replayed).toBe(true);
    const atTurnExpiry = advanceContentPackEffectClock(removed.state, clock(5, 70), 'advance-late');
    expect(atTurnExpiry.result.expiredApplicationIds).toContain('turn-effect');
    expect(atTurnExpiry.result.expiredApplicationIds).toContain('hour-effect');
    const rest = expireContentPackEffectsOnRest(atTurnExpiry.state, 'short', 'short-rest-1');
    expect(rest.result.expiredApplicationIds).toContain('rest-effect');
  });

  it('keeps separate effect origins independent even when local IDs match', () => {
    const state = createContentPackEffectRuntimeState({ kind: 'campaign', id: 'campaign-1' });
    const first = activateContentPackEffect(state, definition(), 'origin-a', 'hero-a', { actorTurns: { 'hero-a': 0 }, elapsedMinutes: 0 });
    const second = activateContentPackEffect(first.state,
      definition(effect({ operations: [{ op: 'modifier', target: 'test-roll', amount: 2 }] }), source({ recordId: 'other-feat' })),
      'origin-b', 'hero-a', { actorTurns: { 'hero-a': 0 }, elapsedMinutes: 0 });
    expect(second.state.activeEffects).toHaveLength(2);
    expect(second.state.activeEffects.map(({ source: origin }) => origin.recordId)).toEqual(['steady-feat', 'other-feat']);
  });
});
