import { createAbilityScoreSet } from '../rules/abilities';
import { CLASS_HIT_DICE } from '../rules/hit-points-armor';
import { CharacterCatalogIndex } from './character';
import { getCharacterClassOptions, getCharacterSpeciesOptions, getCharacterSubclassOptions, validateClassSpeciesChoices } from './class-species';

const catalog = (category: string, records: Array<{ id: string; mechanics?: Record<string, unknown> }>) => ({
  formatVersion: 1,
  category: category as never,
  records: records.map(({ id, mechanics = {} }) => ({
    id,
    name: id.slice(id.indexOf('.') + 1),
    category: category as never,
    mechanics,
    source: { documentId: 'srd-2024', reference: 'official' },
    relationships: [],
    execution: 'pending' as const,
  })),
});

const index: CharacterCatalogIndex = {
  manifest: { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} },
  catalogs: new Map([
    ['species', catalog('species', [{ id: 'species.human' }, { id: 'species.elf' }])],
    ['classes', catalog('classes', [
      { id: 'classes.fighter' }, { id: 'classes.wizard' }, { id: 'classes.monk' },
    ])],
    ['subclasses', catalog('subclasses', [
      { id: 'subclasses.champion', mechanics: { subclass_of: { key: 'srd-2024_fighter' } } },
      { id: 'subclasses.evoker', mechanics: { subclass_of: { key: 'srd-2024_wizard' } } },
    ])],
  ]),
};

describe('F04-B class and species rules', () => {
  it('exposes catalog-backed species, engine-supported classes, and only matching subclasses', () => {
    expect(getCharacterSpeciesOptions(index).map((record) => record.id)).toEqual(['species.human', 'species.elf']);
    expect(getCharacterClassOptions(index).map((record) => record.id)).toEqual(['classes.fighter', 'classes.wizard', 'classes.monk']);
    expect(getCharacterSubclassOptions(index, 'classes.fighter').map((record) => record.id)).toEqual(['subclasses.champion']);
    expect(getCharacterSubclassOptions(index, 'classes.wizard').map((record) => record.id)).toEqual(['subclasses.evoker']);
  });

  it('offers all twelve SRD classes when their real catalog entries have supported Hit Dice', () => {
    const classes = Object.keys(CLASS_HIT_DICE).map((id) => ({ id: `classes.${id}` }));
    const allClassIndex: CharacterCatalogIndex = {
      ...index,
      catalogs: new Map(index.catalogs).set('classes', catalog('classes', classes)),
    };

    expect(getCharacterClassOptions(allClassIndex).map((record) => record.id))
      .toEqual(classes.map((record) => record.id));
  });

  it('allows incomplete draft choices but requires species and class for a complete record', () => {
    expect(validateClassSpeciesChoices({ classProgression: [] }, index)).toBeNull();
    expect(validateClassSpeciesChoices({ species: { category: 'species', id: 'species.human' }, classProgression: [] }, index, true))
      .toMatchObject({ code: 'incomplete' });
    expect(validateClassSpeciesChoices({ classProgression: [{ classId: 'classes.fighter', levels: 1 }] }, index, true))
      .toMatchObject({ code: 'incomplete' });
    expect(validateClassSpeciesChoices({ species: { category: 'species', id: 'species.human' }, classProgression: [{ classId: 'classes.fighter', levels: 1 }] }, index, true))
      .toBeNull();
  });

  it('validates subclass ownership and its level 3 selection threshold', () => {
    const species = { category: 'species' as const, id: 'species.human' };
    expect(validateClassSpeciesChoices({ species, classProgression: [{ classId: 'classes.fighter', levels: 2, subclassId: 'subclasses.champion' }] }, index))
      .toMatchObject({ code: 'invalid-record' });
    expect(validateClassSpeciesChoices({ species, classProgression: [{ classId: 'classes.wizard', levels: 3, subclassId: 'subclasses.champion' }] }, index))
      .toMatchObject({ code: 'invalid-record' });
    expect(validateClassSpeciesChoices({ species, classProgression: [{ classId: 'classes.fighter', levels: 3 }] }, index, true))
      .toMatchObject({ code: 'incomplete' });
    expect(validateClassSpeciesChoices({ species, classProgression: [{ classId: 'classes.fighter', levels: 3, subclassId: 'subclasses.champion' }] }, index, true))
      .toBeNull();
  });

  it('enforces each SRD multiclass ability requirement, including OR and AND classes', () => {
    const species = { category: 'species' as const, id: 'species.elf' };
    const progression = [{ classId: 'classes.fighter', levels: 1 }, { classId: 'classes.wizard', levels: 1 }];
    const eligible = createAbilityScoreSet({ strength: 10, dexterity: 13, constitution: 10, intelligence: 13, wisdom: 10, charisma: 10 });
    const ineligible = createAbilityScoreSet({ strength: 10, dexterity: 13, constitution: 10, intelligence: 12, wisdom: 10, charisma: 10 });
    expect(validateClassSpeciesChoices({ species, classProgression: progression, abilities: eligible }, index, true)).toBeNull();
    expect(validateClassSpeciesChoices({ species, classProgression: progression, abilities: ineligible }, index, true))
      .toMatchObject({ code: 'incomplete' });

    const monkProgression = [{ classId: 'classes.monk', levels: 1 }, { classId: 'classes.fighter', levels: 1 }];
    const missingWisdom = createAbilityScoreSet({ strength: 10, dexterity: 13, constitution: 10, intelligence: 10, wisdom: 12, charisma: 10 });
    expect(validateClassSpeciesChoices({ species, classProgression: monkProgression, abilities: missingWisdom }, index, true))
      .toMatchObject({ code: 'incomplete' });
  });

  it('rejects unavailable class and species references and limits total levels to 20', () => {
    expect(validateClassSpeciesChoices({ classProgression: [{ classId: 'classes.artificer', levels: 1 }] }, index))
      .toMatchObject({ code: 'missing-reference' });
    expect(validateClassSpeciesChoices({ species: { category: 'species', id: 'species.unknown' }, classProgression: [] }, index))
      .toMatchObject({ code: 'missing-reference' });
    expect(validateClassSpeciesChoices({ classProgression: [{ classId: 'classes.fighter', levels: 20 }, { classId: 'classes.wizard', levels: 1 }] }, index))
      .toMatchObject({ code: 'invalid-record' });
  });
});
