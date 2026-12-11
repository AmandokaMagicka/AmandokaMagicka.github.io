import { getMulticlassCasterLevel, getSpellSlotResources, spendSpellSlot } from './spell-slots';
import { maximumSpellCircleForClass } from './spell-selection';

describe('F04-G.4 spell slots', () => {
  it('provides full caster slots by class level and represents no slots as an empty resource list', () => {
    expect(getSpellSlotResources([])).toEqual([]);
    expect(getSpellSlotResources([{ classId: 'classes.wizard', levels: 1 }]).map(r => [r.id, r.maximum, r.current]))
      .toEqual([['spell-slot:standard:1', 2, 2]]);
    expect(getSpellSlotResources([{ classId: 'classes.cleric', levels: 5 }]).map(r => r.maximum)).toEqual([4,3,2]);
  });

  it('matches the upper tiers of the SRD multiclass slot table', () => {
    expect(getSpellSlotResources([{ classId:'classes.wizard', levels:17 }]).map(r=>r.maximum)).toEqual([4,3,3,3,2,1,1,1,1]);
    expect(getSpellSlotResources([{ classId:'classes.wizard', levels:20 }]).map(r=>r.maximum)).toEqual([4,3,3,3,3,2,2,1,1]);
  });

  it('gives level 1 Paladins and Rangers two spell slots and follows their single-class tables', () => {
    for (const classId of ['classes.paladin','classes.ranger']) {
      expect(getSpellSlotResources([{ classId, levels: 1 }]).map(r => [r.id,r.maximum]))
        .toEqual([['spell-slot:standard:1',2]]);
    }
    expect(getSpellSlotResources([{ classId: 'classes.ranger', levels: 2 }]).map(r => r.maximum)).toEqual([2]);
    expect(getSpellSlotResources([{ classId: 'classes.ranger', levels: 3 }]).map(r => r.maximum)).toEqual([3]);
    expect(getSpellSlotResources([{ classId: 'classes.ranger', levels: 5 }]).map(r => r.maximum)).toEqual([4,2]);
    expect(maximumSpellCircleForClass({ classId: 'classes.ranger', levels: 1 })).toBe(1);
    expect(maximumSpellCircleForClass({ classId: 'classes.paladin', levels: 1 })).toBe(1);
  });

  it('models Warlock Pact Magic separately with correct count and circle', () => {
    expect(getSpellSlotResources([{ classId: 'classes.warlock', levels: 1 }]).map(r => [r.id,r.maximum]))
      .toEqual([['spell-slot:pact:1',1]]);
    expect(getSpellSlotResources([{ classId: 'classes.warlock', levels: 11 }]).map(r => [r.id,r.maximum]))
      .toEqual([['spell-slot:pact:5',3]]);
  });

  it('spends from available slots, prevents overspending, and keeps pact slots isolated', () => {
    const slots = getSpellSlotResources([{ classId: 'classes.warlock', levels: 2 }]);
    const once = spendSpellSlot(slots, 1, 'pact');
    expect(once[0].current).toBe(1);
    const empty = spendSpellSlot(once, 1, 'pact');
    expect(empty[0].current).toBe(0);
    expect(() => spendSpellSlot(empty, 1, 'pact')).toThrow('Não há espaços disponíveis');
    expect(() => spendSpellSlot(slots, 1, 'standard')).toThrow('não possui espaço');
    expect(() => spendSpellSlot(slots, 0)).toThrow('Círculo');
  });

  it('combines full and rounded-up half caster levels into shared conventional slots', () => {
    const classes = [{ classId: 'classes.wizard', levels: 3 }, { classId: 'classes.paladin', levels: 5 }];
    expect(getMulticlassCasterLevel(classes)).toBe(6);
    expect(getSpellSlotResources(classes).map(r => [r.id, r.maximum])).toEqual([
      ['spell-slot:standard:1',4], ['spell-slot:standard:2',3], ['spell-slot:standard:3',3],
    ]);
    expect(maximumSpellCircleForClass(classes[0])).toBe(2);
    expect(maximumSpellCircleForClass(classes[1])).toBe(2);
  });

  it('rounds each half-caster contribution up before combining and preserves spent shared slots', () => {
    const classes = [{ classId: 'classes.paladin', levels: 3 }, { classId: 'classes.ranger', levels: 3 }];
    expect(getMulticlassCasterLevel(classes)).toBe(4);
    const resources = getSpellSlotResources([{ classId: 'classes.wizard', levels: 1 }]);
    const spent = spendSpellSlot(resources, 1);
    expect(getSpellSlotResources([{ classId: 'classes.wizard', levels: 2 }], spent)[0]).toMatchObject({ maximum: 3, current: 1 });
  });

  it('regresses the SRD half-caster rounding combinations', () => {
    expect(getMulticlassCasterLevel([
      { classId: 'classes.paladin', levels: 3 }, { classId: 'classes.wizard', levels: 1 },
    ])).toBe(3);
    expect(getMulticlassCasterLevel([
      { classId: 'classes.ranger', levels: 1 }, { classId: 'classes.sorcerer', levels: 1 },
    ])).toBe(2);
  });

  it('adds rounded-down third-caster subclass levels and keeps Warlock Pact slots separate', () => {
    const classes = [
      { classId: 'classes.wizard', levels: 2 },
      { classId: 'classes.fighter', levels: 7, subclassId: 'subclasses.eldritch-knight' },
      { classId: 'classes.warlock', levels: 3 },
    ];
    expect(getMulticlassCasterLevel(classes)).toBe(4);
    expect(getSpellSlotResources(classes).map(r => [r.id,r.maximum])).toEqual([
      ['spell-slot:standard:1',4], ['spell-slot:standard:2',3], ['spell-slot:pact:2',2],
    ]);
    expect(maximumSpellCircleForClass(classes[1])).toBe(2);
    expect(maximumSpellCircleForClass({ classId: 'classes.rogue', levels: 13, subclassId: 'subclasses.arcane-trickster' })).toBe(3);
  });
});
