import {
  CONDITION_IDS, CONDITION_EFFECT_CONTRACTS, ConditionApplication, ConditionError, ConditionState,
  activeConditions, applyCondition, applyConditionImmunity, createConditionState, deriveConditionDamageEffects, deriveConditionMovementEffects, deriveD20ConditionEffects,
  deriveConditionAttackEffects,
  effectiveConditionImmunities, expireConditions, removeConditionSource,
} from './conditions';
import { CONDITION_LABELS_PT } from './condition-labels.pt';
import { AbilityValues, ABILITY_NAMES, createAbilityScoreSet } from './abilities';
import { resolveD20Test } from './checks';

const src = (id: string, responsibleActorId?: string) => ({ id, name: `Fonte ${id}`, ...(responsibleActorId ? { responsibleActorId } : {}) });
const app = (id: string, condition: ConditionApplication['condition'], exhaustionLevels?: number, duration: ConditionApplication['duration'] = { kind: 'indefinite' }): ConditionApplication => ({
  id, condition, source: src(id), duration, ...(exhaustionLevels ? { exhaustionLevels } : {}),
});
const put = (state: ConditionState, ...items: ConditionApplication[]) => items.reduce((current, item) => applyCondition(current, item), state);

describe('D&D 2024 conditions (F03-E)', () => {
  it('declares all official conditions with separate Portuguese labels and traceable contracts', () => {
    expect(CONDITION_IDS).toHaveLength(15);
    expect(Object.keys(CONDITION_LABELS_PT)).toHaveLength(15);
    expect(new Set(CONDITION_EFFECT_CONTRACTS.map((effect) => effect.condition))).toEqual(new Set(CONDITION_IDS));
    expect(CONDITION_EFFECT_CONTRACTS.every((effect) => effect.rule.length > 0 && ['implemented', 'pending'].includes(effect.execution))).toBe(true);
  });

  it('allows simultaneous conditions and removes only the specified source', () => {
    let state = put(createConditionState('hero'), app('poison-a', 'poisoned'), app('poison-b', 'poisoned'), app('fright-a', 'frightened'));
    expect(activeConditions(state)).toEqual(new Set(['poisoned', 'frightened']));
    state = removeConditionSource(state, 'poison-a');
    expect(state.applications.map((item) => item.id)).toEqual(['poison-b', 'fright-a']);
    expect(activeConditions(state).has('poisoned')).toBe(true);
  });

  it('does not duplicate application IDs or stack duplicate condition effects', () => {
    let state = put(createConditionState('hero'), app('poison', 'poisoned'));
    state = applyCondition(state, app('poison', 'poisoned'));
    expect(state.applications).toHaveLength(1);
    state = put(state, app('poison2', 'poisoned'));
    expect(deriveD20ConditionEffects(state, { testType: 'ability', ability: 'strength' }).disadvantage).toHaveLength(2);
  });

  it('enforces direct and Petrified-derived immunity', () => {
    let state = put(createConditionState('hero'), app('petrify', 'petrified'));
    state = applyCondition(state, app('poisoned', 'poisoned'));
    expect(state.applications.some((item) => item.condition === 'poisoned')).toBe(false);
    expect(effectiveConditionImmunities(state).map((item) => item.condition)).toContain('poisoned');
    state = applyConditionImmunity(state, { id: 'immune-fright', condition: 'frightened', source: src('ward'), duration: { kind: 'indefinite' } });
    state = applyCondition(state, app('fear', 'frightened'));
    expect(activeConditions(state).has('frightened')).toBe(false);
  });

  it.each([1, 2, 3, 4, 5])('applies Exhaustion level %i penalty to D20 Tests', (level) => {
    const state = put(createConditionState('hero'), app(`exh-${level}`, 'exhaustion', level));
    expect(deriveD20ConditionEffects(state, { testType: 'saving-throw', ability: 'constitution' }).modifiers[0].amount).toBe(-2 * level);
  });

  it('records the fatal Exhaustion level 6 rule', () => {
    const state = put(createConditionState('hero'), app('exh', 'exhaustion', 6));
    const fx = deriveD20ConditionEffects(state, { testType: 'ability', ability: 'strength' });
    expect(fx.fatalSources).toHaveLength(1);
    expect(fx.modifiers).toEqual([]);
  });

  it('exposes structured movement and damage contracts without executing those systems', () => {
    const state = put(createConditionState('hero'), app('exh', 'exhaustion', 3), app('grapple', 'grappled'), app('petrify', 'petrified'));
    expect(deriveConditionMovementEffects(state)).toMatchObject({ speedReductionFeet: 15, speedIsZero: true });
    expect(deriveConditionDamageEffects(state)).toMatchObject({ resistanceTypes: ['all'], immunityTypes: ['poison'] });
    expect(CONDITION_EFFECT_CONTRACTS.some((item) => item.condition === 'petrified' && item.domain === 'damage' && item.execution === 'implemented')).toBe(true);
  });

  it('keeps target-dependent attack effects pending for a targetless sheet roll', () => {
    const attacker = put(createConditionState('hero'), app('invisible', 'invisible'), app('grappled', 'grappled'),
      app('poisoned', 'poisoned'), app('exhaustion', 'exhaustion', 2));
    const effects = deriveConditionAttackEffects(attacker, createConditionState('unknown-target'), {
      targetId: 'unknown-target', distanceFeet: 0, ranged: false, targetKnown: false,
    });
    expect(effects.advantage).toEqual([]);
    expect(effects.disadvantage.map((source) => source.name)).toEqual(['poisoned: Fonte poisoned']);
    expect(effects.modifiers).toMatchObject([{ amount: -4 }]);
  });

  it('derives Incapacitated and Prone, then keeps Prone after Unconscious expires', () => {
    let state = put(createConditionState('hero'), app('sleep', 'unconscious', undefined, { kind: 'event', eventId: 'wake' }));
    expect(activeConditions(state)).toEqual(new Set(['unconscious', 'incapacitated', 'prone']));
    state = expireConditions(state, { kind: 'event', eventId: 'wake' });
    expect(activeConditions(state)).toEqual(new Set(['prone']));
  });

  it('expires turn, time and event durations deterministically', () => {
    const state = put(createConditionState('hero'),
      app('turn', 'frightened', undefined, { kind: 'turn', actorId: 'hero', endsAtTurn: 2 }),
      app('time', 'poisoned', undefined, { kind: 'time', expiresAt: 500 }),
      app('event', 'blinded', undefined, { kind: 'event', eventId: 'door-opened' }));
    expect(expireConditions(state, { kind: 'turn', actorId: 'hero', turn: 2 }).applications.map((x) => x.id)).toEqual(['time', 'event']);
    expect(expireConditions(state, { kind: 'time', now: 500 }).applications.map((x) => x.id)).toEqual(['turn', 'event']);
    expect(expireConditions(state, { kind: 'event', eventId: 'door-opened' }).applications.map((x) => x.id)).toEqual(['turn', 'time']);
  });

  it('integrates condition advantage, disadvantage, cancellation and exhaustion with the d20 engine', () => {
    let state = put(createConditionState('hero'), app('poison', 'poisoned'));
    const values = Object.fromEntries(ABILITY_NAMES.map((ability) => [ability, 10])) as AbilityValues;
    const request = {
      type: 'ability' as const, ability: 'strength' as const, scores: createAbilityScoreSet(values), proficiencyBonus: 2,
      proficiencyGrants: [], difficultyClass: { kind: 'custom' as const, value: 11 }, conditionState: state,
      advantageSources: [{ id: 'bless', name: 'Inspiração' }], random: () => 10 / 20,
    };
    const canceled = resolveD20Test(request);
    expect(canceled.dice.mode).toBe('normal');
    expect(canceled.success).toBe(true);
    state = put(state, app('exh', 'exhaustion', 2));
    const exhausted = resolveD20Test({ ...request, conditionState: state, advantageSources: [] });
    expect(exhausted.total).toBe(7);
    expect(exhausted.modifiers.some((modifier) => modifier.amount === -4)).toBe(true);
  });

  it('applies sensory auto-failure, fear visibility, saving throw effects and Charmed social advantage', () => {
    const state = put(createConditionState('hero'), app('blind', 'blinded'), app('fear', 'frightened'));
    expect(deriveD20ConditionEffects(state, { testType: 'skill', ability: 'wisdom', sensoryRequirement: 'sight' }).automaticFailures).toHaveLength(1);
    expect(deriveD20ConditionEffects(state, { testType: 'ability', ability: 'wisdom', visibleFearSourceIds: ['fear'] }).disadvantage).toHaveLength(1);
    const saves = put(createConditionState('hero'), app('stun', 'stunned'), app('bind', 'restrained'));
    const dex = deriveD20ConditionEffects(saves, { testType: 'saving-throw', ability: 'dexterity' });
    expect(dex.automaticFailures).toHaveLength(1);
    expect(dex.disadvantage).toHaveLength(1);
    const charmedTarget = put(createConditionState('npc'), { ...app('charm', 'charmed'), source: src('enchanter', 'hero') });
    expect(deriveD20ConditionEffects(createConditionState('hero'), { testType: 'ability', ability: 'charisma', socialInteraction: { actorId: 'hero', targetState: charmedTarget } }).advantage).toHaveLength(1);
  });

  it('grants Advantage to an Invisible attacker unless the target can see them', () => {
    const invisible = put(createConditionState('hero'), app('invisibility', 'invisible'));
    const target = createConditionState('goblin');
    expect(deriveConditionAttackEffects(invisible, target, { targetId: 'goblin', distanceFeet: 5, ranged: false }).advantage)
      .toHaveLength(1);
    expect(deriveConditionAttackEffects(invisible, target, { targetId: 'goblin', distanceFeet: 5, ranged: false,
      targetCanSeeInvisible: true }).advantage).toHaveLength(0);
    expect(CONDITION_EFFECT_CONTRACTS.some((item) => item.condition === 'invisible' && item.domain === 'attack'
      && item.execution === 'implemented')).toBe(true);
  });

  it.each(CONDITION_IDS)('accepts condition %s', (condition) => {
    const state = put(createConditionState('hero'), app(`a-${condition}`, condition, condition === 'exhaustion' ? 1 : undefined));
    expect(activeConditions(state).has(condition)).toBe(true);
  });

  it('rejects invalid state, source, duration and exhaustion levels', () => {
    expect(() => createConditionState(' ')).toThrow(ConditionError);
    expect(() => put(createConditionState('hero'), { ...app('bad', 'poisoned'), duration: { kind: 'time', expiresAt: -1 } })).toThrow(ConditionError);
    expect(() => put(createConditionState('hero'), app('bad', 'exhaustion', 7))).toThrow(ConditionError);
    expect(() => put(createConditionState('hero'), { ...app('bad', 'poisoned'), source: { id: '', name: 'x' } })).toThrow(ConditionError);
  });
});
