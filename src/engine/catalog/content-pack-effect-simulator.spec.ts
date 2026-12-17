import { AbilityValues, createAbilityScoreSet } from '../rules/abilities';
import { D20TestRequest } from '../rules/checks';
import { ContentPackEffectDsl } from './content-pack-effects';
import {
  EffectRuntimeSource, activateContentPackEffect, createContentPackEffectRuntimeState,
  resolveContentPackEffectD20Test,
} from './content-pack-effect-runtime';
import { ContentPackEffectSimulationScenario, simulateContentPackEffect } from './content-pack-effect-simulator';

const SOURCE: EffectRuntimeSource = {
  packageId: 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001', packageVersion: '1.0.0',
  category: 'feats', recordId: 'steady-hand', recordRevision: 1, effectId: 'steady-hand',
};

function effect(overrides: Partial<ContentPackEffectDsl> = {}): ContentPackEffectDsl {
  return {
    format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'steady-hand', trigger: 'passive', target: 'self',
    preconditions: [], operations: [{ op: 'modifier', target: 'test-roll', amount: 5 }],
    duration: { kind: 'indefinite' }, cost: { action: 'free', resources: [] },
    stacking: { policy: 'replace', maxStacks: 1 }, ...overrides,
  };
}

function scenario(overrides: Partial<ContentPackEffectSimulationScenario> = {}): ContentPackEffectSimulationScenario {
  return {
    ability: 'strength', testType: 'ability', scores: { strength: 10, dexterity: 10, constitution: 10,
      intelligence: 10, wisdom: 10, charisma: 10 }, level: 1, conditions: [], resources: {}, difficultyClass: 15,
    d20: 17, activationCount: 1, activationTurn: 0, testTurn: 0, activationMinute: 0, testMinute: 0, ...overrides,
  };
}

function realRequest(input: ContentPackEffectSimulationScenario): D20TestRequest {
  return { type: input.testType, ability: input.ability, scores: createAbilityScoreSet(input.scores), proficiencyBonus: 2,
    proficiencyGrants: [], difficultyClass: { kind: 'custom', value: input.difficultyClass } };
}

describe('V04-06 disposable Homebrew effect simulator', () => {
  it('matches the V04-05 runtime result for the same interface DSL, fixture and controlled die', () => {
    const declaration = effect();
    const input = scenario();
    const result = simulateContentPackEffect(declaration, SOURCE, 'Mão firme', input);
    const activated = activateContentPackEffect(createContentPackEffectRuntimeState({ kind: 'character', id: 'fixture-creature' }),
      { source: SOURCE, recordName: 'Mão firme', effect: declaration }, 'simulation-application-1', 'fixture-creature',
      { actorTurns: { 'fixture-creature': 0 }, elapsedMinutes: 0 });
    const real = resolveContentPackEffectD20Test(activated.state, 'fixture-creature', realRequest(input),
      { self: { level: input.level, abilities: input.scores, conditions: [], resources: {} } },
      { actorTurns: { 'fixture-creature': 0 }, elapsedMinutes: 0 }, 'simulation-after', () => 0.825);

    expect(result.status).toBe('simulated');
    expect(result.before?.total).toBe(17);
    expect(result.after).toEqual(real.result);
    expect(result.after?.total).toBe(22);
    expect(result.after?.modifiers.find(({ kind }) => kind === 'circumstantial')?.sources[0]?.name).toBe('Mão firme: steady-hand');
  });

  it('repeats with the same input and injected die without carrying runtime state between simulations', () => {
    const first = simulateContentPackEffect(effect(), SOURCE, 'Mão firme', scenario());
    const second = simulateContentPackEffect(effect(), SOURCE, 'Mão firme', scenario());

    expect(second).toEqual(first);
    expect(first).not.toHaveProperty('state');
    expect(first.activeBeforeCheck).toBe(1);
    expect(first.activeAfterCheck).toBe(1);
  });

  it('reports each unsatisfied precondition and leaves the fixture result unchanged', () => {
    const declaration = effect({ preconditions: [
      { kind: 'level-at-least', target: 'self', value: 3 },
      { kind: 'ability-score-at-least', target: 'self', ability: 'strength', value: 12 },
    ] });
    const result = simulateContentPackEffect(declaration, SOURCE, 'Mão firme', scenario());

    expect(result.status).toBe('simulated');
    expect(result.preconditions.map(({ matched }) => matched)).toEqual([false, false]);
    expect(result.diagnostics.map(({ code }) => code)).toEqual(['precondition.not-met', 'precondition.not-met']);
    expect(result.after?.total).toBe(result.before?.total);
  });

  it('distinguishes malformed DSL from valid declarations outside runtime capability', () => {
    const malformed = simulateContentPackEffect({ ...effect(), arbitraryCode: 'return 1' }, SOURCE, 'Mão firme', scenario());
    const unsupported = simulateContentPackEffect(effect({ trigger: 'd20-test', cost: { action: 'reaction', resources: [] } }), SOURCE,
      'Mão firme', scenario());

    expect(malformed.status).toBe('invalid');
    expect(malformed.structurallyValid).toBe(false);
    expect(malformed.structuralDiagnostics[0].code).toBe('field.unknown');
    expect(unsupported.status).toBe('blocked');
    expect(unsupported.structurallyValid).toBe(true);
    expect(unsupported.mechanicallyExecutable).toBe(false);
    expect(unsupported.diagnostics.map(({ code }) => code)).toContain('capability.action-cost');
  });

  it('uses the runtime stacking policy for repeated applications and caps independent stacks', () => {
    const independent = effect({ stacking: { policy: 'independent', maxStacks: 2 } });
    const result = simulateContentPackEffect(independent, SOURCE, 'Mão firme', scenario({ activationCount: 2 }));
    const overLimit = simulateContentPackEffect(independent, SOURCE, 'Mão firme', scenario({ activationCount: 3 }));

    expect(result.status).toBe('simulated');
    expect(result.activeBeforeCheck).toBe(2);
    expect(result.after?.total).toBe(27);
    expect(result.after?.modifiers.filter(({ kind }) => kind === 'circumstantial')).toHaveLength(2);
    expect(overLimit.status).toBe('blocked');
    expect(overLimit.diagnostics[0].code).toBe('runtime.stack-limit');
  });

  it('expires a duration through the runtime clock before the test', () => {
    const duration = effect({ duration: { kind: 'turns', value: 2 } });
    const result = simulateContentPackEffect(duration, SOURCE, 'Mão firme', scenario({ testTurn: 2 }));

    expect(result.status).toBe('simulated');
    expect(result.expiries).toEqual([{ kind: 'turn', actorId: 'fixture-creature', turn: 2 }]);
    expect(result.after?.total).toBe(result.before?.total);
    expect(result.activeAfterCheck).toBe(0);
    expect(result.consumedApplicationIds).toEqual(['simulation-application-1']);
  });

  it('consumes an instant effect after one simulated test and does not mutate caller fixtures', () => {
    const declaration = effect({ duration: { kind: 'instant' } });
    const input = scenario();
    const effectBefore = structuredClone(declaration);
    const inputBefore = structuredClone(input);
    const result = simulateContentPackEffect(declaration, SOURCE, 'Mão firme', input);

    expect(result.after?.total).toBe(22);
    expect(result.activeBeforeCheck).toBe(1);
    expect(result.activeAfterCheck).toBe(0);
    expect(declaration).toEqual(effectBefore);
    expect(input).toEqual(inputBefore);
  });
});
