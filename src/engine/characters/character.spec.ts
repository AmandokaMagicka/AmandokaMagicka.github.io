import { createAbilityScoreSet } from '../rules/abilities';
import { createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { CharacterCatalogIndex, CharacterRecord, createCharacterDraft, getCharacterArmorClass, getCharacterHitDice,
  getCharacterLevel, getCharacterSpecializations, getCharacterSpellcastingStats, isCatalogSnapshotCompatible, isCharacterPlayable, validateCharacter } from './character';
import { migrateCharacterStore, CharacterStoreError } from './character-store';

const manifest = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };
const index: CharacterCatalogIndex = {
  manifest,
  catalogs: new Map([
    ['species', file('species', ['species.human'])], ['classes', file('classes', ['classes.fighter'])],
    ['backgrounds', file('backgrounds', ['backgrounds.acolyte'])], ['feats', file('feats', ['feats.alert'])],
    ['equipment', file('equipment', ['equipment.adventurers-pack'])],
    ['spells', file('spells', ['spells.light', 'spells.cure-wounds', 'spells.detect-magic', 'spells.dancing-lights'])],
    ['languages', file('languages', ['languages.common', 'languages.elvish', 'languages.dwarvish'])],
  ]),
};
const ref = (category: 'species' | 'classes' | 'backgrounds' | 'feats' | 'languages', id: string) => ({ category, id });

function file(category: string, ids: string[]) {
  return { formatVersion: 1, category: category as never,
    records: ids.map((id) => ({ id, name: id, category: category as never,
      mechanics: category === 'classes' ? { saving_throws: id === 'classes.fighter'
        ? [{ name: 'Strength' }, { name: 'Constitution' }] : [{ name: 'Strength' }, { name: 'Dexterity' }] }
        : category === 'spells' ? { level: id === 'spells.light' || id === 'spells.dancing-lights' ? 0 : 1 }
        : category === 'feats' ? { type: 'Origin' } : {},
      source: { documentId: 'srd-2024', reference: 'official' }, relationships: [], execution: 'pending' as const })) };
}

function playableDraft(): CharacterRecord {
  const draft = createCharacterDraft('character-1', 'Mira', '2026-12-02T12:00:00.000Z', manifest);
  return {
    ...draft,
    species: ref('species', 'species.human'), background: ref('backgrounds', 'backgrounds.acolyte'),
    classProgression: [{ classId: 'classes.fighter', levels: 1 }],
    abilityDistribution: { method: 'standard-array' },
    abilities: createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }),
    selectedSkills: ['athletics', 'perception'],
    proficiencyChoices: [
      { sourceId: 'class:classes.fighter:skills', selections: [{ kind: 'skill', target: 'athletics' }, { kind: 'skill', target: 'perception' }] },
      { sourceId: 'species:species.human:skillful', selections: [{ kind: 'skill', target: 'history' }] },
    ],
    proficiencies: [
      { id: 'athletics', kind: 'skill', target: 'athletics', rank: 'proficient', source: { id: 'background', name: 'Antecedente' } },
      { id: 'perception', kind: 'skill', target: 'perception', rank: 'proficient', source: { id: 'background', name: 'Antecedente' } },
      { id: 'strength-save', kind: 'saving-throw', target: 'strength', rank: 'proficient', source: { id: 'fighter', name: 'Classe' } },
      { id: 'constitution-save', kind: 'saving-throw', target: 'constitution', rank: 'proficient', source: { id: 'fighter', name: 'Classe' } },
    ],
    feats: [ref('feats', 'feats.alert')],
    languages: [ref('languages', 'languages.common'), ref('languages', 'languages.elvish'), ref('languages', 'languages.dwarvish')],
    // Exercise a persisted pre-F04-F record: legacy records have no claim marker.
    startingEquipment: undefined,
    inventory: [{ item: { category: 'equipment', id: 'equipment.adventurers-pack' }, quantity: 1 }],
    // This helper is used to validate pre-F04-H completed records.
    identity: undefined,
    hitPoints: createHitPointTrack('fighter', 1),
    armorClassSetup: { base: { kind: 'unarmored' }, modifiers: [] },
    movement: { walk: 30 },
  };
}

describe('F04-A character domain model', () => {
  it('creates an incomplete draft without treating it as playable', () => {
    const draft = createCharacterDraft('draft-1', '  Mira  ', '2026-12-02T12:00:00.000Z', manifest);
    expect(draft.name).toBe('Mira');
    expect(draft.status).toBe('draft');
    expect(draft.miniatureAppearance).toEqual({ formatVersion: 1, layers: [] });
    expect(isCharacterPlayable(draft, index)).toBe(false);
    expect(() => validateCharacter(draft, index, true)).toThrow('distribuição de atributos');
    expect(validateCharacter(draft, index).status).toBe('draft');
  });

  it('keeps miniature appearance optional for legacy characters and validates it independently of mechanics', () => {
    const draft = createCharacterDraft('legacy-visual-1', 'Mira', '2026-12-02T12:00:00.000Z', manifest);
    const { miniatureAppearance: _visualOnly, ...legacy } = draft;
    expect(validateCharacter(legacy, index).miniatureAppearance).toBeUndefined();
    const visual = {
      formatVersion: 1 as const,
      layers: [{ id: 'layer:body', component: 'body' as const, order: 0,
        asset: { id: 'asset:human-body', path: 'assets/miniatures/body/human.png', format: 'png' as const, transparency: 'alpha' as const },
        colors: { skin: '#d29b72' } }],
    };
    const validated = validateCharacter({ ...draft, miniatureAppearance: visual }, index);
    expect(validated.miniatureAppearance).toEqual(visual);
    expect(validated.abilities).toBeUndefined();
    expect(() => validateCharacter({ ...draft, miniatureAppearance: { formatVersion: 1, layers: [{ id: 'bad' }] } }, index))
      .toThrow('Configuração visual da miniatura inválida');
  });

  it('models editable narrative identity, validates its fields, and requires it for new character completion', () => {
    const draft = createCharacterDraft('identity-1', 'Amandoka', '2026-12-02T12:00:00.000Z', manifest);
    expect(draft.identity).toEqual({});
    expect(draft.narrative).toMatchObject({ objectives: '', motivations: '' });
    expect(validateCharacter(draft, index).identity).toEqual({});
    expect(() => validateCharacter({ ...draft, identity: { age: 0 } }, index)).toThrow('Identidade narrativa inválida');
    expect(() => validateCharacter({ ...draft, identity: { alignment: 'heroic' } }, index)).toThrow('Identidade narrativa inválida');
    expect(() => validateCharacter({ ...playableDraft(), identity: {}, status: 'complete' }, index, true))
      .toThrow('preencha idade, altura, peso');

    const complete = {
      ...playableDraft(), status: 'complete' as const,
      identity: { nickname: 'Luz', age: 28, gender: 'não-binário', height: 172, weight: 68,
        appearance: 'Cabelos prateados e olhos verdes.', alignment: 'chaotic-good' as const },
      narrative: { backstory: 'Veio do arquipélago.', personality: 'Curiosa.', ideals: 'Liberdade.', bonds: 'Sua tripulação.',
        flaws: 'Impulsiva.', objectives: 'Encontrar o mapa.', motivations: 'Proteger seu povo.', notes: '' },
    };
    expect(validateCharacter(complete, index, true).identity?.nickname).toBe('Luz');
  });

  it('validates a completed record against catalog references and existing engines', () => {
    const draft = playableDraft();
    expect(validateCharacter({ ...draft, status: 'complete' }, index, true).status).toBe('complete');
    expect(isCharacterPlayable({ ...draft, status: 'complete' }, index)).toBe(true);
    expect(getCharacterLevel(draft)).toBe(1);
    expect(getCharacterHitDice(draft)).toEqual([{ hitDie: 10, classes: ['fighter'], total: 1, used: 0, available: 1 }]);
    expect(getCharacterArmorClass(draft)?.total).toBe(12);
    expect(() => validateCharacter({ ...draft, species: ref('species', 'species.unknown') }, index)).toThrow('Referência inexistente');
  });

  it('validates and preserves rest bookkeeping as part of the character record', () => {
    const progress = { elapsedMinutes: 60, abilityReductions: [], hitPointMaximumReductions: [], lastLongRestCompletedAt: null, appliedRestIds: [] };
    const saved = { ...playableDraft(), restProgress: progress };
    expect(validateCharacter(JSON.parse(JSON.stringify(saved)), index).restProgress).toEqual(progress);
    expect(() => validateCharacter({ ...saved, restProgress: null } as unknown, index)).toThrow('Progresso de descanso');
  });

  it('derives expertise from proficiency grants and records catalog compatibility', () => {
    const draft = playableDraft();
    draft.proficiencies.push({ id: 'arcana', kind: 'skill', target: 'arcana', rank: 'expertise', source: { id: 'feature', name: 'Característica' } },
      { id: 'arcana-proficiency', kind: 'skill', target: 'arcana', rank: 'proficient', source: { id: 'training', name: 'Treinamento' } });
    expect(getCharacterSpecializations(draft)).toEqual(['arcana']);
    expect(isCatalogSnapshotCompatible(draft, manifest)).toBe(true);
    expect(isCatalogSnapshotCompatible(draft, { ...manifest, sourceVersion: 'SRD future' })).toBe(false);
  });

  it('persists distinct spell kinds with source and casting ability, while accepting legacy records', () => {
    const draft = playableDraft();
    const spells = [
      { id: 'spells.light', category: 'spells' as const },
      { id: 'spells.cure-wounds', category: 'spells' as const },
      { id: 'spells.detect-magic', category: 'spells' as const },
      { id: 'spells.dancing-lights', category: 'spells' as const },
    ];
    const selections = [
      { spell: spells[0], kind: 'cantrip' as const, source: { id: 'feature:cleric', name: 'Clérigo' }, ability: 'wisdom' as const },
      { spell: spells[1], kind: 'prepared' as const, source: { id: 'feature:cleric', name: 'Clérigo' }, ability: 'wisdom' as const },
      { spell: spells[2], kind: 'feature' as const, source: { id: 'feat:magic-initiate', name: 'Iniciado em Magia' }, ability: 'intelligence' as const },
      { spell: spells[3], kind: 'feature' as const, source: { id: 'species:elf', name: 'Linhagem élfica' }, ability: 'charisma' as const },
    ];
    expect(validateCharacter({ ...draft, spells, spellSelections: selections }, index).spellSelections).toEqual(selections);
    expect(getCharacterSpellcastingStats({ ...draft, spellSelections: selections })).toEqual([
      { source: { id: 'feature:cleric', name: 'Clérigo' }, ability: 'wisdom', abilityModifier: 0, saveDC: 10, attackBonus: 2 },
      { source: { id: 'feat:magic-initiate', name: 'Iniciado em Magia' }, ability: 'intelligence', abilityModifier: 1, saveDC: 11, attackBonus: 3 },
      { source: { id: 'species:elf', name: 'Linhagem élfica' }, ability: 'charisma', abilityModifier: -1, saveDC: 9, attackBonus: 1 },
    ]);
    const improved = { ...draft, abilities: createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 16, wisdom: 10, charisma: 8 }), spellSelections: selections };
    expect(getCharacterSpellcastingStats(improved)[1].attackBonus).toBe(5);
    expect(validateCharacter({ ...draft, spells }, index).spellSelections).toEqual([]);
    expect(() => validateCharacter({ ...draft, spells, spellSelections: [{ ...selections[0], ability: 'luck' }] }, index)).toThrow('Seleções de magia inválidas');
    expect(() => validateCharacter({ ...draft, spells, spellSelections: [selections[0], selections[0]] }, index)).toThrow('Seleções de magia inválidas');
  });

  it('migrates legacy records without discarding unknown narrative fields and rejects unknown formats', () => {
    const migrated = migrateCharacterStore({ records: [{ id: 'old-1', name: 'Old', notesFromOldVersion: 'keep me' }] }, manifest, '2026-12-02T12:00:00.000Z');
    expect(migrated.formatVersion).toBe(1);
    expect(migrated.records[0]).toMatchObject({ id: 'old-1', name: 'Old', status: 'draft', notesFromOldVersion: 'keep me' });
    expect(() => migrateCharacterStore({ formatVersion: 88, records: [] }, manifest, '2026-12-02T12:00:00.000Z')).toThrow(CharacterStoreError);
  });
});
