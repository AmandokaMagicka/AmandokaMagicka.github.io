/** D&D 2024 condition state and effect contracts. This module has no UI or engine dependencies. */
export const CONDITION_IDS = [
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
] as const;
export type ConditionId = typeof CONDITION_IDS[number];
export interface ConditionSource { id: string; name: string; responsibleActorId?: string }
export type ConditionDuration =
  | { kind: 'indefinite' }
  | { kind: 'turn'; actorId: string; endsAtTurn: number }
  | { kind: 'time'; expiresAt: number }
  | { kind: 'event'; eventId: string };
export interface ConditionApplication {
  id: string; condition: ConditionId; source: ConditionSource; duration: ConditionDuration; exhaustionLevels?: number;
}
export interface ConditionImmunity { id: string; condition: ConditionId; source: ConditionSource; duration: ConditionDuration }
export interface ConditionState { creatureId: string; applications: ConditionApplication[]; immunities: ConditionImmunity[] }
export interface ConditionEffectContext {
  testType: 'ability' | 'skill' | 'tool' | 'saving-throw'; ability: string;
  sensoryRequirement?: 'sight' | 'hearing'; visibleFearSourceIds?: readonly string[];
  socialInteraction?: { actorId: string; targetState: ConditionState };
}
export interface ConditionTestEffects {
  advantage: ConditionSource[]; disadvantage: ConditionSource[]; modifiers: Array<{ id: string; name: string; amount: number; sources: ConditionSource[] }>;
  automaticFailures: ConditionSource[]; fatalSources: ConditionSource[];
}
export interface ConditionAttackEffects {
  advantage: ConditionSource[];
  disadvantage: ConditionSource[];
  modifiers: Array<{ id: string; name: string; amount: number; sources: ConditionSource[] }>;
}
export type ConditionEffectDomain = 'd20-test' | 'attack' | 'movement' | 'action' | 'targeting' | 'damage' | 'condition-immunity' | 'fatality' | 'awareness' | 'other';
export interface ConditionEffectContract { condition: ConditionId; domain: ConditionEffectDomain; rule: string; execution: 'implemented' | 'pending'; }
export interface ConditionMovementEffects { speedReductionFeet: number; speedIsZero: boolean; cannotApproachSourceIds: string[]; mustCrawl: boolean; standCostFraction: number | null; sources: ConditionSource[] }
export interface ConditionDamageEffects { resistanceTypes: Array<'all'>; immunityTypes: Array<'poison'>; sources: ConditionSource[] }

export class ConditionError extends Error { constructor(message: string) { super(message); this.name = 'ConditionError'; } }

export function createConditionState(creatureId: string): ConditionState {
  if (!validId(creatureId)) throw new ConditionError('Identificador de criatura inválido.');
  return { creatureId, applications: [], immunities: [] };
}

export function validateConditionState(state: ConditionState): void {
  if (!state || typeof state !== 'object' || !validId(state.creatureId) || !Array.isArray(state.applications) || !Array.isArray(state.immunities))
    throw new ConditionError('Estado de condições inválido.');
  const ids = new Set<string>();
  for (const item of [...state.applications, ...state.immunities]) {
    if (!item || !validId(item.id) || ids.has(item.id) || !CONDITION_IDS.includes(item.condition) || !validSource(item.source) || !validDuration(item.duration))
      throw new ConditionError('Aplicação ou imunidade de condição inválida/duplicada.');
    ids.add(item.id);
    const levels = (item as ConditionApplication).exhaustionLevels;
    if (levels !== undefined && (!Number.isInteger(levels) || levels < 1 || levels > 6))
      throw new ConditionError('Nível de Exaustão deve estar entre 1 e 6.');
    if (item.condition === 'exhaustion' && (!('exhaustionLevels' in item) || !item.exhaustionLevels)) throw new ConditionError('Exaustão exige níveis explícitos.');
    if (item.condition !== 'exhaustion' && 'exhaustionLevels' in item && item.exhaustionLevels !== undefined) throw new ConditionError('Níveis só são válidos para Exaustão.');
  }
}

export function applyCondition(state: ConditionState, application: ConditionApplication): ConditionState {
  validateConditionState(state); validateConditionState({ ...state, applications: [application], immunities: [] });
  if (effectiveConditionImmunities(state).some((immunity) => immunity.condition === application.condition)) return cloneState(state);
  if (state.applications.some((entry) => entry.id === application.id)) return cloneState(state);
  return { ...cloneState(state), applications: [...state.applications.map(cloneApplication), cloneApplication(application)] };
}

export function applyConditionImmunity(state: ConditionState, immunity: ConditionImmunity): ConditionState {
  validateConditionState(state); validateConditionState({ ...state, applications: [], immunities: [immunity] });
  if (state.immunities.some((entry) => entry.id === immunity.id)) return cloneState(state);
  return { ...cloneState(state), immunities: [...state.immunities.map(cloneImmunity), cloneImmunity(immunity)] };
}

/** Removing one application leaves all other causes intact. When Unconscious ends, Prone remains. */
export function removeConditionSource(state: ConditionState, applicationId: string): ConditionState {
  validateConditionState(state);
  const removed = state.applications.find((entry) => entry.id === applicationId);
  if (!removed) return cloneState(state);
  const applications = state.applications.filter((entry) => entry.id !== applicationId).map(cloneApplication);
  if (removed.condition === 'unconscious' && !applications.some((entry) => entry.condition === 'unconscious')) {
    applications.push({ id: `derived-prone:${removed.id}`, condition: 'prone', source: cloneSource(removed.source), duration: { kind: 'event', eventId: 'stand-up' } });
  }
  return { ...cloneState(state), applications };
}

export function removeConditionImmunity(state: ConditionState, immunityId: string): ConditionState {
  validateConditionState(state);
  return { ...cloneState(state), immunities: state.immunities.filter((entry) => entry.id !== immunityId).map(cloneImmunity) };
}

/** Removes the requested number of Exhaustion levels, starting with the most recently stored source. */
export function reduceExhaustionLevels(state: ConditionState, levels: number): { state: ConditionState; reduced: number; sources: ConditionSource[] } {
  validateConditionState(state);
  if (!Number.isSafeInteger(levels) || levels < 1) throw new ConditionError('A redução de Exaustão deve ser um inteiro positivo.');
  let remaining = Math.min(levels, state.applications.filter((item) => item.condition === 'exhaustion')
    .reduce((sum, item) => sum + (item.exhaustionLevels ?? 0), 0));
  const reduced = remaining;
  const applications = state.applications.map(cloneApplication);
  const sources: ConditionSource[] = [];
  for (let index = applications.length - 1; index >= 0 && remaining > 0; index--) {
    const item = applications[index];
    if (item.condition !== 'exhaustion') continue;
    const amount = Math.min(item.exhaustionLevels!, remaining);
    item.exhaustionLevels! -= amount;
    remaining -= amount;
    sources.push(cloneSource(item.source));
  }
  return {
    state: { ...cloneState(state), applications: applications.filter((item) => item.condition !== 'exhaustion' || item.exhaustionLevels! > 0) },
    reduced, sources: uniqueSources(sources),
  };
}

export function expireConditions(state: ConditionState, event: { kind: 'turn'; actorId: string; turn: number } | { kind: 'time'; now: number } | { kind: 'event'; eventId: string }): ConditionState {
  validateConditionState(state);
  const expired = (duration: ConditionDuration) => duration.kind === 'turn' ? event.kind === 'turn' && duration.actorId === event.actorId && event.turn >= duration.endsAtTurn
    : duration.kind === 'time' ? event.kind === 'time' && event.now >= duration.expiresAt
      : duration.kind === 'event' && event.kind === 'event' && event.eventId === duration.eventId;
  const before = state.applications.length;
  let next = { ...cloneState(state), applications: state.applications.filter((item) => !expired(item.duration)).map(cloneApplication), immunities: state.immunities.filter((item) => !expired(item.duration)).map(cloneImmunity) };
  const removedUnconscious = state.applications.some((item) => item.condition === 'unconscious' && expired(item.duration));
  if (removedUnconscious && !next.applications.some((item) => item.condition === 'unconscious')) {
    const source = state.applications.find((item) => item.condition === 'unconscious' && expired(item.duration))!.source;
    next.applications.push({ id: `derived-prone:expired:${before}`, condition: 'prone', source: cloneSource(source), duration: { kind: 'event', eventId: 'stand-up' } });
  }
  return next;
}

export function activeConditions(state: ConditionState): ReadonlySet<ConditionId> {
  validateConditionState(state);
  const active = new Set(state.applications.map((entry) => entry.condition));
  if (active.has('paralyzed') || active.has('petrified') || active.has('stunned') || active.has('unconscious')) active.add('incapacitated');
  if (active.has('unconscious')) active.add('prone');
  return active;
}

export function effectiveConditionImmunities(state: ConditionState): ConditionImmunity[] {
  validateConditionState(state);
  const result = state.immunities.map(cloneImmunity);
  if (activeConditions(state).has('petrified') && !result.some((item) => item.condition === 'poisoned')) {
    const source = state.applications.find((item) => item.condition === 'petrified')!.source;
    result.push({ id: `derived-immunity:${source.id}:poisoned`, condition: 'poisoned', source: cloneSource(source), duration: { kind: 'indefinite' } });
  }
  return result;
}

export function conditionSources(state: ConditionState, condition: ConditionId): ConditionSource[] {
  validateConditionState(state);
  return state.applications.filter((item) => item.condition === condition).map((item) => cloneSource(item.source));
}

/** Structured movement effects consumed by the F09 board-movement engine. */
export function deriveConditionMovementEffects(state: ConditionState): ConditionMovementEffects {
  validateConditionState(state);
  const active = activeConditions(state);
  const exhaustion = state.applications.filter((item) => item.condition === 'exhaustion').reduce((sum, item) => sum + item.exhaustionLevels!, 0);
  const immobilized = ['grappled', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious'].some((id) => active.has(id as ConditionId));
  const frightened = active.has('frightened') ? conditionSources(state, 'frightened') : [];
  return {
    speedReductionFeet: Math.min(30, exhaustion * 5), speedIsZero: immobilized,
    cannotApproachSourceIds: frightened.map((source) => source.responsibleActorId ?? source.id),
    mustCrawl: active.has('prone'), standCostFraction: active.has('prone') ? 0.5 : null,
    sources: uniqueSources([...conditionSources(state, 'exhaustion'), ...['grappled', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious', 'prone', 'frightened']
      .flatMap((id) => active.has(id as ConditionId) ? conditionSources(state, id as ConditionId) : [])]),
  };
}

/** Structured damage effects consumed by the F03-D hit-point engine. */
export function deriveConditionDamageEffects(state: ConditionState): ConditionDamageEffects {
  validateConditionState(state);
  const petrification = state.applications.filter((item) => item.condition === 'petrified');
  return { resistanceTypes: petrification.length ? ['all'] : [], immunityTypes: petrification.length ? ['poison'] : [], sources: petrification.map((item) => cloneSource(item.source)) };
}

/** D&D 2024 attack-roll effects, resolved for the attacker and a specific target. */
export function deriveConditionAttackEffects(attacker: ConditionState, target: ConditionState,
  context: { targetId: string; distanceFeet: number; ranged: boolean; targetKnown?: boolean; targetCanSeeInvisible?: boolean; visibleFearSourceIds?: readonly string[] }): ConditionAttackEffects {
  validateConditionState(attacker); validateConditionState(target);
  if (!validId(context?.targetId) || !Number.isSafeInteger(context.distanceFeet) || context.distanceFeet < 0
    || typeof context.ranged !== 'boolean' || (context.visibleFearSourceIds !== undefined
      && (!Array.isArray(context.visibleFearSourceIds) || context.visibleFearSourceIds.some((id) => !validId(id))))) {
    throw new ConditionError('Contexto de ataque inválido.');
  }
  const result: ConditionAttackEffects = { advantage: [], disadvantage: [], modifiers: [] };
  const attackerActive = activeConditions(attacker), targetActive = activeConditions(target);
  const add = (state: ConditionState, condition: ConditionId, key: 'advantage' | 'disadvantage',
    predicate: (source: ConditionSource) => boolean = () => true) => {
    result[key].push(...conditionSources(state, condition).filter(predicate).map((source) => ({
      ...source, id: `condition:${condition}:${source.id}`, name: `${condition}: ${source.name}`,
    })));
  };

  if (attackerActive.has('blinded')) add(attacker, 'blinded', 'disadvantage');
  if (attackerActive.has('invisible') && context.targetKnown !== false && !context.targetCanSeeInvisible) add(attacker, 'invisible', 'advantage');
  if (attackerActive.has('poisoned')) add(attacker, 'poisoned', 'disadvantage');
  if (attackerActive.has('frightened')) add(attacker, 'frightened', 'disadvantage', (source) =>
    context.visibleFearSourceIds?.includes(source.responsibleActorId ?? source.id) ?? false);
  for (const condition of ['grappled', 'prone', 'restrained'] as const) if (attackerActive.has(condition)
    && (condition !== 'grappled' || context.targetKnown !== false)) {
    add(attacker, condition, 'disadvantage', condition === 'grappled'
      ? (source) => (source.responsibleActorId ?? source.id) !== context.targetId : () => true);
  }
  const exhaustion = attacker.applications.filter((item) => item.condition === 'exhaustion')
    .reduce((sum, item) => sum + (item.exhaustionLevels ?? 0), 0);
  if (exhaustion > 0 && exhaustion < 6) result.modifiers.push({ id: 'condition:exhaustion', name: `Exaustão nível ${exhaustion}`,
    amount: -2 * exhaustion, sources: conditionSources(attacker, 'exhaustion') });

  for (const condition of ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious'] as const) {
    if (targetActive.has(condition)) add(target, condition, 'advantage');
  }
  if (targetActive.has('prone')) add(target, 'prone', context.distanceFeet <= 5 ? 'advantage' : 'disadvantage');
  // Ranged attacks made while a hostile creature is within 5 feet have disadvantage.
  // The combat engine supplies this circumstance as a normal source, since it needs the board state.
  void context.ranged;
  result.advantage = uniqueSources(result.advantage); result.disadvantage = uniqueSources(result.disadvantage);
  return result;
}

/** Effects that can be resolved by the current F03-C d20 engine. */
export function deriveD20ConditionEffects(state: ConditionState, context: ConditionEffectContext): ConditionTestEffects {
  validateConditionState(state);
  const effects: ConditionTestEffects = { advantage: [], disadvantage: [], modifiers: [], automaticFailures: [], fatalSources: [] };
  const active = activeConditions(state);
  const checks = context.testType !== 'saving-throw';
  const add = (condition: ConditionId, key: 'advantage' | 'disadvantage' | 'automaticFailures') => {
    for (const source of conditionSources(state, condition)) effects[key].push({ id: `condition:${condition}:${source.id}`, name: `${condition}: ${source.name}` });
  };
  if (active.has('exhaustion')) {
    const level = Math.min(6, state.applications.filter((item) => item.condition === 'exhaustion').reduce((sum, item) => sum + item.exhaustionLevels!, 0));
    if (level >= 6) effects.fatalSources.push(...conditionSources(state, 'exhaustion').map((source) => ({ id: `condition:exhaustion:${source.id}`, name: 'Exaustão nível 6: morte' })));
    else effects.modifiers.push({ id: 'condition:exhaustion', name: `Exaustão nível ${level}`, amount: -2 * level, sources: conditionSources(state, 'exhaustion') });
  }
  if (checks && active.has('poisoned')) add('poisoned', 'disadvantage');
  if (checks && active.has('frightened') && conditionSources(state, 'frightened').some((source) => context.visibleFearSourceIds?.includes(source.responsibleActorId ?? source.id))) add('frightened', 'disadvantage');
  if (checks && context.sensoryRequirement === 'sight' && active.has('blinded')) add('blinded', 'automaticFailures');
  if (checks && context.sensoryRequirement === 'hearing' && active.has('deafened')) add('deafened', 'automaticFailures');
  if (context.testType === 'saving-throw') {
    if ((['paralyzed', 'petrified', 'stunned', 'unconscious'] as const).some((id) => active.has(id)) && ['strength', 'dexterity'].includes(context.ability)) {
      for (const id of ['paralyzed', 'petrified', 'stunned', 'unconscious'] as const) if (active.has(id)) add(id, 'automaticFailures');
    }
    if (context.ability === 'dexterity' && active.has('restrained')) add('restrained', 'disadvantage');
  }
  if (context.socialInteraction && context.testType !== 'saving-throw') {
    validateConditionState(context.socialInteraction.targetState);
    const sources = context.socialInteraction.targetState.applications.filter((item) => item.condition === 'charmed'
      && item.source.responsibleActorId === context.socialInteraction!.actorId).map((item) => item.source);
    effects.advantage.push(...sources.map((source) => ({ id: `condition:charmed:${source.id}`, name: `Enfeitiçado: ${source.name}` })));
  }
  effects.advantage = uniqueSources(effects.advantage); effects.disadvantage = uniqueSources(effects.disadvantage);
  effects.automaticFailures = uniqueSources(effects.automaticFailures); effects.fatalSources = uniqueSources(effects.fatalSources);
  return effects;
}

/** Exact rules are represented as contracts; pending domains remain unavailable to consumers. */
export const CONDITION_SUMMARIES: Readonly<Record<ConditionId, string>> = {
  blinded: 'Can’t see; sight-dependent ability checks fail; its attacks have Disadvantage and attacks against it have Advantage.',
  charmed: 'Cannot attack or target the charmer with damaging effects; charmer has Advantage on social ability checks.',
  deafened: 'Can’t hear; hearing-dependent ability checks fail.',
  exhaustion: 'Each level gives −2 to D20 Tests and −5 ft Speed; level 6 causes death.',
  frightened: 'Disadvantage on checks and attacks while source is visible; cannot willingly move closer to it.',
  grappled: 'Speed 0; Disadvantage on attacks except against grappler; grappler may drag/carry at movement cost.',
  incapacitated: 'Cannot take actions, Bonus Actions, or Reactions; Concentration ends; cannot speak.',
  invisible: 'Cannot be affected by effects requiring a seen target unless source can see it; equipment is concealed.',
  paralyzed: 'Incapacitated; Speed 0; fails Strength/Dexterity saves; attacks against Advantage; nearby hits critical.',
  petrified: 'Incapacitated; Speed 0; fails Strength/Dexterity saves; resistance to all damage; immune to poison damage and Poisoned.',
  poisoned: 'Disadvantage on attack rolls and ability checks.',
  prone: 'Crawl or spend half Speed to stand; nearby attacks have Advantage, distant attacks Disadvantage; own attacks Disadvantage.',
  restrained: 'Speed 0; attacks against Advantage, own attacks Disadvantage; Disadvantage on Dexterity saves.',
  stunned: 'Incapacitated; fails Strength/Dexterity saves; attacks against Advantage.',
  unconscious: 'Incapacitated and Prone; drops held items; Speed 0; fails Strength/Dexterity saves; nearby hits critical.',
};
const EXECUTED_EFFECTS: Partial<Record<ConditionId, readonly ConditionEffectDomain[]>> = {
  blinded: ['d20-test', 'attack'], charmed: ['d20-test', 'targeting'], deafened: ['d20-test'], exhaustion: ['d20-test', 'movement'],
  frightened: ['d20-test', 'movement', 'attack'], grappled: ['movement', 'attack'], paralyzed: ['d20-test', 'movement', 'attack'],
  petrified: ['d20-test', 'movement', 'damage', 'condition-immunity', 'attack'], poisoned: ['d20-test', 'attack'],
  prone: ['movement', 'attack'], restrained: ['d20-test', 'movement', 'attack'], stunned: ['d20-test', 'movement', 'attack'],
  unconscious: ['d20-test', 'movement', 'attack'], invisible: ['targeting', 'attack'], incapacitated: ['action'],
};
export const CONDITION_EFFECT_CONTRACTS: readonly ConditionEffectContract[] = CONDITION_IDS.flatMap((condition) => {
  const domains: readonly ConditionEffectDomain[] = condition === 'blinded' ? ['awareness', 'd20-test', 'attack']
    : condition === 'deafened' ? ['awareness', 'd20-test']
      : condition === 'charmed' ? ['targeting', 'd20-test']
        : condition === 'exhaustion' ? ['d20-test', 'movement', 'fatality']
          : condition === 'frightened' ? ['d20-test', 'movement', 'attack']
            : condition === 'grappled' || condition === 'prone' ? ['movement', 'attack']
              : condition === 'incapacitated' ? ['action', 'awareness']
                  : condition === 'invisible' ? ['targeting', 'awareness', 'attack', 'other']
                  : condition === 'paralyzed' || condition === 'stunned' ? ['action', 'd20-test', 'attack', 'movement']
                  : condition === 'petrified' ? ['action', 'd20-test', 'attack', 'movement', 'damage', 'condition-immunity']
                      : condition === 'poisoned' ? ['d20-test', 'attack']
                        : condition === 'restrained' ? ['movement', 'attack', 'd20-test'] : ['action', 'movement', 'd20-test', 'attack'];
  return domains.map((domain) => ({ condition, domain, rule: CONDITION_SUMMARIES[condition], execution: EXECUTED_EFFECTS[condition]?.includes(domain)
    || condition === 'exhaustion' && domain === 'fatality' ? 'implemented' : 'pending' }));
});

function validId(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
function validSource(source: ConditionSource): boolean { return !!source && validId(source.id) && validId(source.name) && (source.responsibleActorId === undefined || validId(source.responsibleActorId)); }
function validDuration(duration: ConditionDuration): boolean {
  return !!duration && (duration.kind === 'indefinite' || duration.kind === 'turn' && validId(duration.actorId) && Number.isSafeInteger(duration.endsAtTurn) && duration.endsAtTurn >= 0
    || duration.kind === 'time' && Number.isFinite(duration.expiresAt) && duration.expiresAt >= 0 || duration.kind === 'event' && validId(duration.eventId));
}
function cloneSource(source: ConditionSource): ConditionSource { return { ...source }; }
function cloneDuration(duration: ConditionDuration): ConditionDuration { return { ...duration }; }
function cloneApplication(item: ConditionApplication): ConditionApplication { return { ...item, source: cloneSource(item.source), duration: cloneDuration(item.duration) }; }
function cloneImmunity(item: ConditionImmunity): ConditionImmunity { return { ...item, source: cloneSource(item.source), duration: cloneDuration(item.duration) }; }
function cloneState(state: ConditionState): ConditionState { return { creatureId: state.creatureId, applications: state.applications.map(cloneApplication), immunities: state.immunities.map(cloneImmunity) }; }
function uniqueSources(items: ConditionSource[]): ConditionSource[] { return [...new Map(items.map((item) => [item.id, item])).values()]; }
