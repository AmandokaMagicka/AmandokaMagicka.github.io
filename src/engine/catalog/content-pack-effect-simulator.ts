import { ABILITY_NAMES, AbilityValues, createAbilityScoreSet, AbilityName } from '../rules/abilities';
import { CONDITION_IDS, ConditionId } from '../rules/conditions';
import { CheckResolution, D20TestRequest, DifficultyClass } from '../rules/checks';
import { RandomSource } from '../dice/dice-engine';
import {
  ContentPackEffectDsl, EffectDslDiagnostic, EffectPrecondition, EffectPreconditionSnapshot,
  evaluateEffectPreconditions, validateContentPackEffectDsl,
} from './content-pack-effects';
import {
  ContentPackEffectRuntimeError, EffectRuntimeClock, EffectRuntimeDiagnostic, EffectRuntimeExpiry,
  EffectRuntimeSource, activateContentPackEffect, assessContentPackEffectCapability,
  createContentPackEffectRuntimeState, resolveContentPackEffectD20Test,
} from './content-pack-effect-runtime';

export interface ContentPackEffectSimulationScenario {
  ability: AbilityName;
  testType: 'ability' | 'saving-throw';
  scores: AbilityValues;
  level: number;
  conditions: readonly ConditionId[];
  resources: Readonly<Record<string, number>>;
  difficultyClass: number;
  d20: number;
  activationCount: number;
  activationTurn: number;
  testTurn: number;
  activationMinute: number;
  testMinute: number;
}

export interface EffectSimulationPrecondition {
  condition: EffectPrecondition;
  matched: boolean;
  diagnostics: readonly EffectDslDiagnostic[];
}

export interface EffectSimulationDiagnostic {
  code: string;
  message: string;
}

export interface ContentPackEffectSimulationResult {
  status: 'invalid' | 'blocked' | 'simulated';
  structurallyValid: boolean;
  mechanicallyExecutable: boolean;
  structuralDiagnostics: readonly EffectDslDiagnostic[];
  diagnostics: readonly EffectSimulationDiagnostic[];
  preconditions: readonly EffectSimulationPrecondition[];
  before?: CheckResolution;
  after?: CheckResolution;
  requestedApplications: number;
  activeBeforeCheck: number;
  activeAfterCheck: number;
  expiries: readonly EffectRuntimeExpiry[];
  consumedApplicationIds: readonly string[];
}

const SIMULATION_ACTOR_ID = 'fixture-creature';

/** Runs a disposable preview through V04-05's closed dispatcher and existing d20 engine. */
export function simulateContentPackEffect(
  input: unknown,
  source: EffectRuntimeSource,
  recordName: string,
  scenario: ContentPackEffectSimulationScenario,
): ContentPackEffectSimulationResult {
  const checked = validateContentPackEffectDsl(input);
  if (!checked.valid || !checked.effect) {
    return { status: 'invalid', structurallyValid: false, mechanicallyExecutable: false,
      structuralDiagnostics: checked.diagnostics, diagnostics: [], preconditions: [], requestedApplications: scenario.activationCount,
      activeBeforeCheck: 0, activeAfterCheck: 0, expiries: [], consumedApplicationIds: [] };
  }

  const effect = checked.effect;
  const capability = assessContentPackEffectCapability(effect, source);
  if (!capability.mechanicallyExecutable) {
    return { status: 'blocked', structurallyValid: true, mechanicallyExecutable: false, structuralDiagnostics: [],
      diagnostics: capability.diagnostics.map(({ code, message }) => ({ code, message })),
      preconditions: [], requestedApplications: scenario?.activationCount ?? 0, activeBeforeCheck: 0, activeAfterCheck: 0,
      expiries: [], consumedApplicationIds: [] };
  }

  const scenarioError = validateScenario(scenario);
  if (scenarioError) return blockedScenario(scenario?.activationCount ?? 0, [], scenarioError);
  const snapshot = createSnapshot(scenario);
  const preconditions = effect.preconditions.map((condition) => evaluatePrecondition(effect, condition, snapshot));
  const request: D20TestRequest = {
    type: scenario.testType,
    ability: scenario.ability,
    scores: createAbilityScoreSet(scenario.scores),
    proficiencyBonus: 2,
    proficiencyGrants: [],
    difficultyClass: { kind: 'custom', value: scenario.difficultyClass } as DifficultyClass,
  };
  const activationClock = clock(scenario.activationTurn, scenario.activationMinute);
  const testClock = clock(scenario.testTurn, scenario.testMinute);
  const random = randomAt(scenario.d20);
  const empty = createContentPackEffectRuntimeState({ kind: 'character', id: SIMULATION_ACTOR_ID });
  const before = resolveContentPackEffectD20Test(empty, SIMULATION_ACTOR_ID, request, snapshot, testClock,
    'simulation-before', randomAt(scenario.d20));

  let appliedState = empty;
  try {
    for (let index = 0; index < scenario.activationCount; index += 1) {
      appliedState = activateContentPackEffect(appliedState, { source, recordName, effect },
        `simulation-application-${index + 1}`, SIMULATION_ACTOR_ID, activationClock).state;
    }
  } catch (error) {
    const runtimeError = error instanceof ContentPackEffectRuntimeError ? error
      : new ContentPackEffectRuntimeError(error instanceof Error ? error.message : 'A simulação não pôde preparar o cenário.', 'simulation.failed');
    return { status: 'blocked', structurallyValid: true, mechanicallyExecutable: true, structuralDiagnostics: [],
      diagnostics: [{ code: runtimeError.code, message: runtimeError.message }], preconditions,
      requestedApplications: scenario.activationCount, activeBeforeCheck: appliedState.activeEffects.length,
      activeAfterCheck: 0, expiries: appliedState.activeEffects.map(({ expires }) => expires), consumedApplicationIds: [] };
  }

  const after = resolveContentPackEffectD20Test(appliedState, SIMULATION_ACTOR_ID, request, snapshot, testClock,
    'simulation-after', random);
  const command = after.state.commands.find(({ commandId }) => commandId === 'simulation-after');
  return { status: 'simulated', structurallyValid: true, mechanicallyExecutable: true, structuralDiagnostics: [],
    diagnostics: after.diagnostics.map(({ code, message }) => ({ code, message })), preconditions,
    before: before.result, after: after.result, requestedApplications: scenario.activationCount,
    activeBeforeCheck: appliedState.activeEffects.length, activeAfterCheck: after.state.activeEffects.length,
    expiries: appliedState.activeEffects.map(({ expires }) => expires),
    consumedApplicationIds: command?.expiredApplicationIds ?? [] };
}

function createSnapshot(scenario: ContentPackEffectSimulationScenario): EffectPreconditionSnapshot {
  return { self: { level: scenario.level, abilities: scenario.scores, conditions: [...scenario.conditions], resources: scenario.resources } };
}

function evaluatePrecondition(effect: ContentPackEffectDsl, condition: EffectPrecondition,
  snapshot: EffectPreconditionSnapshot): EffectSimulationPrecondition {
  const result = evaluateEffectPreconditions({ ...effect, preconditions: [condition] }, snapshot);
  return { condition, matched: result.matched, diagnostics: result.diagnostics };
}

function clock(turn: number, elapsedMinutes: number): EffectRuntimeClock {
  return { actorTurns: { [SIMULATION_ACTOR_ID]: turn }, elapsedMinutes };
}

function randomAt(face: number): RandomSource { return () => (face - 0.5) / 20; }

function validateScenario(scenario: ContentPackEffectSimulationScenario): string | undefined {
  if (!scenario || !ABILITY_NAMES.includes(scenario.ability) || !Number.isInteger(scenario.level) || scenario.level < 1 || scenario.level > 20
    || !Number.isInteger(scenario.difficultyClass) || scenario.difficultyClass < 1 || scenario.difficultyClass > 40
    || !Number.isInteger(scenario.d20) || scenario.d20 < 1 || scenario.d20 > 20
    || !Number.isInteger(scenario.activationCount) || scenario.activationCount < 1 || scenario.activationCount > 10
    || !Number.isInteger(scenario.activationTurn) || scenario.activationTurn < 0
    || !Number.isInteger(scenario.testTurn) || scenario.testTurn < scenario.activationTurn
    || !Number.isInteger(scenario.activationMinute) || scenario.activationMinute < 0
    || !Number.isInteger(scenario.testMinute) || scenario.testMinute < scenario.activationMinute
    || !scenario.scores || ABILITY_NAMES.some((ability) => !Number.isInteger(scenario.scores[ability]) || scenario.scores[ability] < 1 || scenario.scores[ability] > 30)
    || !Array.isArray(scenario.conditions) || scenario.conditions.some((condition) => !CONDITION_IDS.includes(condition))
    || !scenario.resources || typeof scenario.resources !== 'object' || Array.isArray(scenario.resources) || Object.entries(scenario.resources)
      .some(([id, value]) => !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id) || !Number.isInteger(value) || value < 0 || value > 100)) {
    return 'Revise os valores do cenário: atributos, nível, CD, d20, aplicações e relógios precisam estar nos limites aceitos.';
  }
  if (scenario.testType !== 'ability' && scenario.testType !== 'saving-throw') return 'O tipo de teste informado não é suportado pelo simulador.';
  return undefined;
}

function blockedScenario(requestedApplications: number, preconditions: readonly EffectSimulationPrecondition[], message: string): ContentPackEffectSimulationResult {
  return { status: 'blocked', structurallyValid: true, mechanicallyExecutable: true, structuralDiagnostics: [],
    diagnostics: [{ code: 'simulation.scenario-invalid', message }], preconditions, requestedApplications,
    activeBeforeCheck: 0, activeAfterCheck: 0, expiries: [], consumedApplicationIds: [] };
}
