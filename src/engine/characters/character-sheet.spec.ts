import { CatalogCategory, CatalogFile, CatalogManifest, CatalogRecord } from '../catalog/catalog-types';
import { CharacterCatalogIndex, CharacterRecord } from './character';
import { createAbilityScoreSet } from '../rules/abilities';
import { applyCondition, createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { projectCharacterSheet, resolveCharacterSheetCheck, applyCharacterSheetDamage,
  applyCharacterSheetHealing, applyCharacterSheetTemporaryHitPoints, performCharacterSheetRest,
  removeCharacterSheetCondition, rollCharacterSheetAttack, rollCharacterSheetDamage, rollCharacterSheetInitiative,
  spendCharacterSheetResource, spendCharacterSheetSpellSlot } from './character-sheet';

const manifest: CatalogManifest = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };
function file(category: CatalogCategory, entries: Array<{ id: string; name: string; mechanics?: Record<string, unknown> }>): CatalogFile {
  return { formatVersion: 1, category, records: entries.map((entry): CatalogRecord => ({ id: entry.id, name: entry.name, category,
    mechanics: entry.mechanics ?? {}, source: { documentId: 'srd-2024', reference: 'fixture' }, relationships: [], execution: 'supported' })) };
}

const index: CharacterCatalogIndex = { manifest, catalogs: new Map([
  ['classes', file('classes', [{ id: 'classes.fighter', name: 'Guerreiro', mechanics: { saving_throws: [{ name: 'Strength' }, { name: 'Constitution' }] } }])],
  ['species', file('species', [{ id: 'species.human', name: 'Humana' }])],
  ['backgrounds', file('backgrounds', [{ id: 'backgrounds.acolyte', name: 'Acólita' }])],
  ['feats', file('feats', [])], ['languages', file('languages', [])],
  ['armor', file('armor', [{ id: 'armor.leather', name: 'Armadura de couro', mechanics: { category: 'light', ac_base: 11 } }])],
  ['shields', file('shields', [{ id: 'shields.shield', name: 'Escudo', mechanics: { ac_base: 2 } }])],
  ['equipment', file('equipment', [{ id: 'equipment.rope', name: 'Corda' }])],
  ['spells', file('spells', [{ id: 'spells.light', name: 'Luz' }])],
]) };

function character(overrides: Partial<CharacterRecord> = {}): CharacterRecord {
  let conditions = createConditionState('hero');
  conditions = applyCondition(conditions, { id: 'poison-source-1', condition: 'poisoned',
    source: { id: 'poison-source', name: 'Veneno da aranha' }, duration: { kind: 'event', eventId: 'cure' } });
  return {
    id: 'hero', name: 'Mira', status: 'complete', experience: 0, species: { category: 'species', id: 'species.human' },
    classProgression: [{ classId: 'classes.fighter', levels: 1 }], background: { category: 'backgrounds', id: 'backgrounds.acolyte' },
    abilityDistribution: { method: 'standard-array' },
    abilities: createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }),
    selectedSkills: ['athletics'], proficiencies: [
      { id: 'athletics', kind: 'skill', target: 'athletics', rank: 'proficient', source: { id: 'background', name: 'Antecedente' } },
      { id: 'strength-save', kind: 'saving-throw', target: 'strength', rank: 'proficient', source: { id: 'fighter', name: 'Guerreiro' } },
      { id: 'shield-training', kind: 'armor-training', target: 'shields', rank: 'trained', source: { id: 'fighter', name: 'Guerreiro' } },
    ], proficiencyChoices: [], feats: [], languages: [], hitPoints: createHitPointTrack('fighter', 1),
    armorClassSetup: { base: { kind: 'unarmored' }, modifiers: [] }, movement: { walk: 30 }, conditions,
    inventory: [{ item: { category: 'equipment', id: 'equipment.rope' }, quantity: 1 }],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, equipment: {
      armor: { category: 'armor', id: 'armor.leather' }, shield: { category: 'shields', id: 'shields.shield' },
    }, spells: [], spellSelections: [{ spell: { category: 'spells', id: 'spells.light' }, kind: 'cantrip', source: { id: 'class:light', name: 'Guerreiro: magia' }, ability: 'intelligence' }],
    resources: [{ id: 'spell-slot:standard:1', name: 'Espaço de 1º círculo', source: { id: 'spellcasting', name: 'Conjuração' },
      current: 2, maximum: 3, recovery: { longRest: 'all', source: { id: 'rest', name: 'Descanso longo' } } }],
    narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', objectives: '', motivations: '', notes: '' },
    catalogSnapshot: { formatVersion: 1, sourceVersion: 'SRD 5.2.1' }, createdAt: '2026-12-08T00:00:00.000Z', updatedAt: '2026-12-08T00:00:00.000Z',
    ...overrides,
  };
}

describe('F06-A character sheet projection and actions', () => {
  it('projects F03 values and saved character state without creating another source of truth', () => {
    const source = character();
    const before = structuredClone(source);
    const sheet = projectCharacterSheet(source, index);

    expect(sheet).toMatchObject({ id: 'hero', level: 1, proficiencyBonus: 2, passivePerception: 10,
      hitPoints: { current: 11, maximum: 11, temporary: 0 }, armorClass: { total: 15, formula: 'Armadura de couro' },
      conditions: [{ id: 'poisoned', label: 'Envenenado' }],
      equipment: [{ slot: 'Armadura', item: 'Armadura de couro' }, { slot: 'Escudo', item: 'Escudo' }],
      inventory: [{ item: 'Corda', quantity: 1 }], resources: [{ id: 'spell-slot:standard:1', current: 2, maximum: 3, isSpellSlot: true }],
      spells: [{ id: 'spells.light', name: 'Luz', kind: 'Truque' }],
      spellcasting: [{ saveDC: 11, attackBonus: 3 }],
    });
    expect(sheet.abilities.find((ability) => ability.id === 'strength')).toMatchObject({ score: 15, modifier: 2 });
    expect(sheet.skills.find((skill) => skill.id === 'athletics')).toMatchObject({ modifier: 4, proficient: true });
    expect(sheet.savingThrows.find((save) => save.id === 'strength')).toMatchObject({ modifier: 4, proficient: true });
    expect(sheet.hitDice).toMatchObject([{ hitDie: 10, total: 1, available: 1 }]);
    expect(source).toEqual(before);
  });

  it('shows level 2 features with an explicit execution status on the character sheet', () => {
    const sheet = projectCharacterSheet(character({ classProgression: [{ classId: 'classes.fighter', levels: 2 }], resources: [
      { id: 'class-resource:f17b:classes.fighter:action-surge', name: 'Action Surge', source: { id: 'class:classes.fighter:action-surge', name: 'Action Surge' },
        current: 1, maximum: 1, recovery: { shortRest: 1, longRest: 'all', source: { id: 'class:classes.fighter:action-surge', name: 'Action Surge' } } },
    ] }), index);
    expect(sheet.classFeatures).toContainEqual(expect.objectContaining({ feature: 'Action Surge', status: 'supported' }));
    expect(sheet.resources).toContainEqual(expect.objectContaining({ name: 'Action Surge', current: 1, maximum: 1 }));
  });

  it('uses the F03 d20 resolver, including condition-driven disadvantage', () => {
    const result = resolveCharacterSheetCheck(character(), index, { type: 'skill', skill: 'athletics', difficultyClass: { kind: 'custom', value: 15 } },
      (() => { const faces = [0.8, 0.2]; return () => faces.shift()!; })());
    expect(result.dice).toMatchObject({ mode: 'disadvantage', rolls: [17, 5], used: 5 });
    expect(result.total).toBe(9);
    expect(result.success).toBe(false);
  });

  it('projects initiative and resolves targetless attack rolls through the condition and combat engines', () => {
    const source = character();
    const sheet = projectCharacterSheet(source, index);
    expect(sheet.initiativeModifier).toBe(2);
    expect(sheet.attacks.map((attack) => attack.id)).toContain('unarmed-strike');
    const faces = [0.8, 0.1];
    const attack = rollCharacterSheetAttack(source, index, 'unarmed-strike', 'normal', () => faces.shift()!);
    expect(attack).toMatchObject({ rolls: [17, 3], mode: 'disadvantage', modifier: 4, total: 7,
      conditionSources: ['poisoned: Veneno da aranha'] });
    expect(rollCharacterSheetInitiative(source, index, () => 0.8)).toMatchObject({ mode: 'disadvantage', modifier: 2, total: 19 });
    expect(rollCharacterSheetDamage(source, index, 'unarmed-strike')).toMatchObject({ total: 3,
      components: [{ expression: '3', damageType: 'bludgeoning', rolls: [], total: 3 }] });
  });

  it('does not invent a type, source, or casting ability for legacy spell references', () => {
    const sheet = projectCharacterSheet(character({ spells: [{ category: 'spells', id: 'spells.light' }], spellSelections: [] }), index);
    expect(sheet.spells[0]).toEqual({ id: 'spells.light', name: 'Luz', kind: 'Tipo não registrado', source: 'Origem não registrada' });
  });

  it('applies damage, healing, temporary hit points, and spell-slot spending through existing engines', () => {
    const source = character();
    const damaged = applyCharacterSheetDamage(source, 4);
    expect(damaged.character.hitPoints).toMatchObject({ current: 7, temporary: 0 });
    expect(source.hitPoints?.current).toBe(11);
    const healed = applyCharacterSheetHealing(damaged.character, 2);
    expect(healed.character.hitPoints?.current).toBe(9);
    const temporary = applyCharacterSheetTemporaryHitPoints(healed.character, 5, 'take-new');
    expect(temporary.hitPoints?.temporary).toBe(5);
    expect(spendCharacterSheetSpellSlot(temporary, 1).resources[0].current).toBe(1);
  });

  it('spends class resources, removes one condition source, and persists rest progress with rest benefits', () => {
    const source = character({ resources: [
      { id: 'spell-slot:standard:1', name: 'Espaço de 1º círculo', source: { id: 'spellcasting', name: 'Conjuração' },
        current: 2, maximum: 3, recovery: { longRest: 'all', source: { id: 'rest', name: 'Descanso longo' } } },
      { id: 'class-resource:test:second-wind', name: 'Second Wind', source: { id: 'class:test:second-wind', name: 'Guerreiro' },
        current: 1, maximum: 1, recovery: { shortRest: 1, longRest: 'all', source: { id: 'class:test:second-wind', name: 'Guerreiro' } } },
    ] });
    expect(spendCharacterSheetResource(source, 'class-resource:test:second-wind').resources[1].current).toBe(0);
    expect(() => spendCharacterSheetResource(source, 'spell-slot:standard:1')).toThrow('não pode ser gasto');
    expect(removeCharacterSheetCondition(source, 'poison-source-1').conditions.applications).toEqual([]);
    const hurt = applyCharacterSheetDamage(source, 4).character;
    const rested = performCharacterSheetRest(hurt, 'long', 'long-rest-test', { minutesBefore: 1000, random: () => 0.9 });
    expect(rested.character.hitPoints).toMatchObject({ current: 11, maximum: 11 });
    expect(rested.character.resources.map((resource) => resource.current)).toEqual([3, 1]);
    expect(rested.character.restProgress).toMatchObject({ elapsedMinutes: 1480, lastLongRestCompletedAt: 1480, appliedRestIds: ['long-rest-test'] });
    expect(JSON.parse(JSON.stringify(rested.character))).toEqual(rested.character);
  });

  it('uses condition-derived resistance and immunity for typed damage', () => {
    const petrified = character({ conditions: applyCondition(createConditionState('hero'), { id: 'stone', condition: 'petrified',
      source: { id: 'stone-source', name: 'Maldição pétrea' }, duration: { kind: 'indefinite' } }) });
    const resisted = applyCharacterSheetDamage(petrified, 7, 'bludgeoning');
    expect(resisted.result).toMatchObject({ requestedDamage: 7, damageAfterMitigation: 3, appliedToHitPoints: 3,
      resistanceSources: [{ id: 'stone-source' }] });
    const immune = applyCharacterSheetDamage(petrified, 5, 'poison');
    expect(immune.result).toMatchObject({ requestedDamage: 5, damageAfterMitigation: 0, appliedToHitPoints: 0,
      immunitySources: [{ id: 'stone-source' }] });
    expect(petrified.hitPoints?.current).toBe(11);
  });

  it('preserves zero or fatal PV on the stored character without treating it as ready to enter play', () => {
    const result = applyCharacterSheetDamage(character(), 30);
    expect(result.result.instantDeath).toBe(true);
    expect(result.character.hitPoints).toMatchObject({ current: 0, dead: true });
    expect(() => applyCharacterSheetHealing(result.character, 10).character.hitPoints?.current).not.toThrow();
    expect(applyCharacterSheetHealing(result.character, 10).result.restored).toBe(0);
  });
});
