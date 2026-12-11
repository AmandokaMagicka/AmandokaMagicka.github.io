import { AbilityValues, createAbilityScoreSet } from './abilities';
import { addProficiencyGrant, ProficiencyGrant } from './proficiencies';
import {
  applyDamage, applyDamageWithDefenses, calculateArmorClass, CLASS_HIT_DICE, createHitDicePool, createHitPointTrack,
  gainHitPointLevel, getHitDicePool, healHitPoints, HitPointArmorRuleError,
  recalculateHitPointsForConstitution, receiveTemporaryHitPoints,
} from './hit-points-armor';

function abilityScores(overrides: Partial<AbilityValues> = {}) {
  return createAbilityScoreSet({
    strength: 10, dexterity: 14, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10,
    ...overrides,
  });
}
const source = (id: string) => ({ id, name: `Fonte ${id}` });
const grant = (id: string, target: string): ProficiencyGrant => ({
  id, kind: 'armor-training', target, rank: 'trained', source: source(id),
} as ProficiencyGrant);

describe('hit points and armor class (F03-D)', () => {
  it('maps every SRD class to its Hit Die', () => {
    expect(CLASS_HIT_DICE).toEqual({
      barbarian: 12, bard: 8, cleric: 8, druid: 8, fighter: 10, monk: 8,
      paladin: 10, ranger: 10, rogue: 8, sorcerer: 6, warlock: 8, wizard: 6,
    });
  });

  it('calculates level-one maximum HP and applies the minimum of 1', () => {
    expect(createHitPointTrack('fighter', 2)).toMatchObject({ maximum: 12, current: 12, temporary: 0, dead: false });
    expect(createHitPointTrack('wizard', -5)).toMatchObject({ maximum: 1, current: 1 });
  });

  it('adds fixed HP on level-up and keeps current HP unchanged', () => {
    const initial = createHitPointTrack('wizard', 2);
    const levelUp = gainHitPointLevel(initial, 'wizard', 'fixed');
    expect(levelUp).toMatchObject({
      gain: { classId: 'wizard', hitDie: 6, method: 'fixed', baseHitPoints: 4, constitutionModifier: 2, gained: 6 },
      roll: null,
      track: { maximum: 14, current: 8 },
    });
  });

  it('rolls level-up HP using F02 and an injectable random source', () => {
    const result = gainHitPointLevel(createHitPointTrack('fighter', 1), 'fighter', 'rolled', () => 0.999999);
    expect(result.roll).toBe(10);
    expect(result.gain.gained).toBe(11);
    expect(result.track.maximum).toBe(22);
  });

  it('recalculates max HP after Constitution changes without healing and clamps after a reduction', () => {
    let track = createHitPointTrack('fighter', 1);
    track = gainHitPointLevel(track, 'fighter', 'fixed').track;
    const increase = recalculateHitPointsForConstitution(track, 3);
    expect(increase).toMatchObject({ previousMaximum: 18, maximumChange: 4, track: { maximum: 22, current: 11 } });
    const decrease = recalculateHitPointsForConstitution(increase.track, -5);
    expect(decrease).toMatchObject({ maximumChange: -16, track: { maximum: 6, current: 6 } });
  });

  it('absorbs damage with temporary HP first and transfers only the remainder', () => {
    const track = receiveTemporaryHitPoints(createHitPointTrack('barbarian', 0), 5, 'take-new');
    const result = applyDamage(track, 7);
    expect(result).toMatchObject({
      damageReceived: 7, absorbedByTemporary: 5, appliedToHitPoints: 2,
      remainderAfterZero: 0, atZeroHitPoints: false, instantDeath: false,
      track: { current: 10, temporary: 0 },
    });
  });

  it('heals only real HP up to the maximum and permits healing from zero', () => {
    const full = createHitPointTrack('rogue', 0);
    const hurt = applyDamage(full, 4).track;
    const healed = healHitPoints(hurt, 20);
    expect(healed).toMatchObject({ requested: 20, restored: 4, wasted: 16, atZeroHitPoints: false, track: { current: 8 } });
    const atZero = applyDamage(full, 8).track;
    expect(healHitPoints(atZero, 3)).toMatchObject({ restored: 3, atZeroHitPoints: false, track: { current: 3 } });
    expect(healHitPoints(receiveTemporaryHitPoints(atZero, 4, 'take-new'), 2).track.temporary).toBe(4);
  });

  it('cancels resistance and vulnerability to the same damage type before rounding', () => {
    const track = createHitPointTrack('fighter', 0);
    const mitigated = applyDamageWithDefenses(track, 5, 'fire', { creatureId: 'target', applications: [], immunities: [] }, [
      { source: source('resistant'), resistances: ['fire'] }, { source: source('vulnerable'), vulnerabilities: ['fire'] },
    ]);
    expect(mitigated.damageAfterMitigation).toBe(5);
    expect(mitigated.track.current).toBe(5);
    expect(applyDamageWithDefenses(track, 5, 'fire', { creatureId: 'target', applications: [], immunities: [] }, [
      { source: source('resistant'), resistances: ['fire'] },
    ]).damageAfterMitigation).toBe(2);
  });

  it('lets the recipient keep current temporary HP or replace it, without adding them', () => {
    const current = receiveTemporaryHitPoints(createHitPointTrack('fighter', 0), 7, 'take-new');
    expect(receiveTemporaryHitPoints(current, 4, 'keep-current').temporary).toBe(7);
    expect(receiveTemporaryHitPoints(current, 12, 'take-new').temporary).toBe(12);
    expect(receiveTemporaryHitPoints(current, 4, 'take-new').temporary).toBe(4);
    expect(healHitPoints(current, 2).track.temporary).toBe(7);
  });

  it('detects zero HP without death and applies massive damage only to overflow after reaching zero', () => {
    const track = createHitPointTrack('barbarian', 0);
    const zero = applyDamage(track, 12);
    expect(zero).toMatchObject({ atZeroHitPoints: true, remainderAfterZero: 0, instantDeath: false, track: { current: 0, dead: false } });
    const near = applyDamage(applyDamage(track, 6).track, 17);
    expect(near).toMatchObject({ atZeroHitPoints: true, remainderAfterZero: 11, instantDeath: false, track: { dead: false } });
    const massive = applyDamage(applyDamage(track, 6).track, 18);
    expect(massive).toMatchObject({ atZeroHitPoints: true, remainderAfterZero: 12, instantDeath: true, track: { dead: true } });
    expect(healHitPoints(massive.track, 20).restored).toBe(0);
  });

  it('aggregates total, used, and available Hit Dice by size for multiclass characters', () => {
    const pool = createHitDicePool([
      { classId: 'fighter', levels: 2, used: 1 },
      { classId: 'paladin', levels: 3, used: 0 },
      { classId: 'wizard', levels: 2, used: 2 },
    ]);
    expect(pool).toEqual([
      { hitDie: 6, classes: ['wizard'], total: 2, used: 2, available: 0 },
      { hitDie: 10, classes: ['fighter', 'paladin'], total: 5, used: 1, available: 4 },
    ]);

    const multi = gainHitPointLevel(createHitPointTrack('fighter', 0), 'wizard', 'fixed').track;
    expect(multi.levels).toHaveLength(2);
    expect(getHitDicePool(multi)).toMatchObject([
      { hitDie: 6, total: 1, available: 1 }, { hitDie: 10, total: 1, available: 1 },
    ]);
  });

  it('validates Hit Dice counts, HP bounds, modifiers, and level limits', () => {
    expect(() => createHitPointTrack('unknown' as keyof typeof CLASS_HIT_DICE, 0)).toThrowError(HitPointArmorRuleError);
    expect(() => createHitPointTrack('wizard', 11)).toThrowError(HitPointArmorRuleError);
    expect(() => createHitDicePool([{ classId: 'wizard', levels: 1, used: 2 }])).toThrowError(HitPointArmorRuleError);
    expect(() => createHitDicePool([
      { classId: 'wizard', levels: 1, used: 0 }, { classId: 'wizard', levels: 1, used: 0 },
    ])).toThrowError(HitPointArmorRuleError);
    const invalid = { ...createHitPointTrack('wizard', 0), current: 7 };
    expect(() => applyDamage(invalid, 1)).toThrowError(HitPointArmorRuleError);
    let track = createHitPointTrack('wizard', 0);
    for (let level = 1; level < 20; level++) track = gainHitPointLevel(track, 'wizard', 'fixed').track;
    expect(() => gainHitPointLevel(track, 'wizard', 'fixed')).toThrowError(HitPointArmorRuleError);
    expect(() => healHitPoints(track, -1)).toThrowError(HitPointArmorRuleError);
    expect(() => applyDamage(track, 1.5)).toThrowError(HitPointArmorRuleError);
    expect(() => receiveTemporaryHitPoints(track, 1, 'add' as never)).toThrowError(HitPointArmorRuleError);
  });

  it('calculates unarmored AC from the F03-A Dexterity modifier', () => {
    const result = calculateArmorClass({ scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [] });
    expect(result).toMatchObject({ baseAC: 12, total: 12, formula: { kind: 'unarmored' } });
    expect(result.modifiers).toContainEqual({ kind: 'ability', ability: 'dexterity', amount: 2, source: { id: 'ability:dexterity', name: 'Modificador de Destreza' } });
  });

  it('applies light, medium, and heavy armor Dexterity rules including negative modifiers', () => {
    const light = calculateArmorClass({
      scores: abilityScores({ dexterity: 6 }), base: { kind: 'armor', armor: { id: 'leather', name: 'Couro', category: 'light', baseAC: 11, dexterity: 'unlimited' } }, proficiencyGrants: [],
    });
    expect(light.total).toBe(9);

    const medium = calculateArmorClass({
      scores: abilityScores({ dexterity: 18 }), base: { kind: 'armor', armor: { id: 'scale', name: 'Escamas', category: 'medium', baseAC: 14, dexterity: { maximum: 2 } } }, proficiencyGrants: [],
    });
    expect(medium.total).toBe(16);
    const mediumNegative = calculateArmorClass({
      scores: abilityScores({ dexterity: 6 }), base: { kind: 'armor', armor: { id: 'hide', name: 'Peles', category: 'medium', baseAC: 12, dexterity: { maximum: 2 } } }, proficiencyGrants: [],
    });
    expect(mediumNegative.total).toBe(10);

    const heavy = calculateArmorClass({
      scores: abilityScores({ dexterity: 6 }), base: { kind: 'armor', armor: { id: 'chain', name: 'Cota de malha', category: 'heavy', baseAC: 16, dexterity: 'none' } }, proficiencyGrants: [],
    });
    expect(heavy.total).toBe(16);
  });

  it('adds a shield only with shield training and returns its reason when ignored', () => {
    const shield = { id: 'shield', name: 'Escudo', bonus: 2 };
    const untrained = calculateArmorClass({ scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [], shield });
    expect(untrained).toMatchObject({ total: 12, shield: { requested: true, bonus: 0, applied: false, reason: 'not-trained' } });
    const trained = calculateArmorClass({
      scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [grant('shield-training', 'shields')], shield,
    });
    expect(trained).toMatchObject({ total: 14, shield: { requested: true, bonus: 2, applied: true } });
  });

  it('uses one alternative AC formula, adds effects, and blocks duplicate effect accumulation', () => {
    const formula = {
      id: 'warding-formula', name: 'Fórmula protetora', baseAC: 10,
      abilityTerms: [{ ability: 'dexterity' as const }, { ability: 'wisdom' as const }], shieldCompatible: false,
    };
    const result = calculateArmorClass({
      scores: abilityScores({ wisdom: 14 }), base: { kind: 'alternative', formula }, proficiencyGrants: [grant('shield-training', 'shields')],
      shield: { id: 'shield', name: 'Escudo', bonus: 2 },
      modifiers: [
        { id: 'cover', name: 'Cobertura', amount: 2, stackingKey: 'cover' },
        { id: 'curse', name: 'Maldição', amount: -1, stackingKey: 'curse' },
      ],
    });
    expect(result).toMatchObject({ total: 15, shield: { applied: false, reason: 'incompatible-formula' } });
    expect(result.modifiers).toContainEqual({ kind: 'ability', ability: 'wisdom', amount: 2, source: { id: 'ability:wisdom', name: 'Modificador de Sabedoria' } });
    expect(result.modifiers.filter((modifier) => modifier.kind === 'effect')).toHaveLength(2);
    expect(() => calculateArmorClass({
      scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [],
      modifiers: [
        { id: 'first-cover', name: 'Cobertura', amount: 2, stackingKey: 'same-cover' },
        { id: 'second-cover', name: 'Cobertura superior', amount: 3, stackingKey: 'same-cover' },
      ],
    })).toThrowError(HitPointArmorRuleError);
    expect(() => calculateArmorClass({
      scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [],
      shield: { id: 'protection-source', name: 'Escudo', bonus: 2 },
      modifiers: [{ id: 'protection-source', name: 'Bônus repetido', amount: 2, stackingKey: 'repeat' }],
    })).toThrowError(HitPointArmorRuleError);
  });

  it('rejects invalid armor formulas, modifiers, shield and ability inputs', () => {
    expect(() => calculateArmorClass({
      scores: abilityScores(), base: { kind: 'armor', armor: { id: 'bad', name: 'Ruim', category: 'medium', baseAC: 12, dexterity: 'unlimited' } }, proficiencyGrants: [],
    })).toThrowError(HitPointArmorRuleError);
    expect(() => calculateArmorClass({
      scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [], shield: { id: 'shield', name: 'Escudo', bonus: -2 },
    })).toThrowError(HitPointArmorRuleError);
    expect(() => calculateArmorClass({
      scores: abilityScores(), base: { kind: 'unarmored' }, proficiencyGrants: [], modifiers: {} as never,
    })).toThrowError(HitPointArmorRuleError);
    const invalidScores = { ...abilityScores(), dexterity: undefined } as never;
    expect(() => calculateArmorClass({ scores: invalidScores, base: { kind: 'unarmored' }, proficiencyGrants: [] })).toThrowError();
  });
});
