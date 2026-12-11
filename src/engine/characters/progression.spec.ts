import { CatalogCategory, CatalogFile, CatalogManifest, CatalogRecord } from '../catalog/catalog-types';
import { createAbilityScoreSet } from '../rules/abilities';
import { createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { CharacterCatalogIndex, CharacterRecord } from './character';
import { advanceCharacterLevel, applyAbilityScoreImprovement, applyAdventureReward, canAdvanceCharacterLevel,
  experienceRequiredForLevel, ADVENTURE_REWARDS } from './progression';

const manifest: CatalogManifest = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };
function file(category: CatalogCategory, rows: Array<{ id: string; name: string; mechanics?: Record<string, unknown> }>): CatalogFile {
  return { formatVersion: 1, category, records: rows.map((row): CatalogRecord => ({ id: row.id, name: row.name, category,
    mechanics: row.mechanics ?? {}, source: { documentId: 'srd-5.2.1', reference: 'fixture' }, relationships: [], execution: 'supported' })) };
}
const index: CharacterCatalogIndex = { manifest, catalogs: new Map([
  ['classes', file('classes', [{ id: 'classes.fighter', name: 'Guerreiro', mechanics: { features: [
    { name: 'Second Wind', gained_at: [{ level: 1 }] }, { name: 'Action Surge', gained_at: [{ level: 2 }] },
  ] } }])],
  ['equipment', file('equipment', [{ id: 'equipment.component-pouch', name: 'Bolsa de componentes' }])],
  ['species', file('species', [])], ['backgrounds', file('backgrounds', [])], ['feats', file('feats', [])], ['languages', file('languages', [])], ['spells', file('spells', [])],
]) };
function hero(overrides: Partial<CharacterRecord> = {}): CharacterRecord {
  return { id: 'hero', name: 'Mira', status: 'complete', experience: 0, classProgression: [{ classId: 'classes.fighter', levels: 1 }],
    abilities: createAbilityScoreSet({ strength: 16, dexterity: 14, constitution: 14, intelligence: 12, wisdom: 10, charisma: 8 }),
    selectedSkills: [], proficiencies: [], feats: [], languages: [], hitPoints: createHitPointTrack('fighter', 2),
    conditions: createConditionState('hero'), inventory: [], currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, equipment: {},
    spells: [], resources: [], narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', objectives: '', motivations: '', notes: '' },
    catalogSnapshot: { formatVersion: 1, sourceVersion: 'SRD 5.2.1' }, createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', ...overrides };
}

describe('F17-A rewards and level advancement', () => {
  it('uses D&D 2024 thresholds and awards XP, money, and equipment exactly once', () => {
    expect(experienceRequiredForLevel(2)).toBe(300);
    expect(experienceRequiredForLevel(3)).toBe(900);
    const reward = { id: 'objective:mystery.hollow-bell:completed', experience: 300, copper: 500,
      item: { reference: { category: 'equipment' as const, id: 'equipment.component-pouch' }, quantity: 1 } };
    const once = applyAdventureReward(hero(), index, reward);
    const repeated = applyAdventureReward(once, index, reward);
    expect(once).toMatchObject({ experience: 300, currency: { cp: 500 }, inventory: [{ item: reward.item.reference, quantity: 1 }],
      experienceEventIds: [reward.id], inventoryEventIds: [`reward:${reward.id}:item`], currencyTransactions: [{ id: `reward:${reward.id}:currency`, copperDelta: 500 }] });
    expect(repeated).toBe(once);
    expect(JSON.parse(JSON.stringify(once))).toEqual(once);
  });

  it('advances one eligible class level and returns the new class feature plus explicit effect coverage', () => {
    const source = hero({ experience: 300 });
    expect(canAdvanceCharacterLevel(source)).toBe(true);
    const result = advanceCharacterLevel(source, index, 'classes.fighter', 'fixed');
    expect(result).toMatchObject({ previousLevel: 1, newLevel: 2, hitPointGain: 8, hitPointMethod: 'fixed',
      newlyAvailableClassFeatures: ['Action Surge'], unsupportedFeatureEffects: [] });
    expect(result.character.resources.find(item => item.id === 'class-resource:f17b:classes.fighter:action-surge'))
      .toMatchObject({ current: 1, maximum: 1, recovery: { shortRest: 1, longRest: 'all' } });
    expect(result.character).toMatchObject({ classProgression: [{ classId: 'classes.fighter', levels: 2 }], hitPoints: {
      levels: [{ method: 'level-one-maximum' }, { method: 'fixed', baseHitPoints: 6 }], maximum: 20, current: 12,
      hitDiceAllocations: [{ classId: 'fighter', levels: 2, used: 0 }],
    } });
    expect(source.classProgression[0].levels).toBe(1);
    expect(canAdvanceCharacterLevel(result.character)).toBe(false);
  });

  it('applies permanent ASI choices without rewriting earlier score sources and enforces the 20 cap', () => {
    const source = hero();
    const next = applyAbilityScoreImprovement(source, [{ ability: 'strength', amount: 1 }, { ability: 'dexterity', amount: 1 }], 'fighter:4:asi');
    expect(next.abilities?.strength.modifications.at(-1)).toMatchObject({ id: 'fighter:4:asi:strength', amount: 1, duration: 'permanent' });
    expect(source.abilities?.strength.modifications).toEqual([]);
    expect(() => applyAbilityScoreImprovement(hero({ abilities: createAbilityScoreSet({ strength: 20, dexterity: 14, constitution: 14, intelligence: 12, wisdom: 10, charisma: 8 }) }),
      [{ ability: 'strength', amount: 2 }], 'fighter:4:asi')).toThrow(/acima de 20/);
  });

  it('completes the authored reward sequence, crosses the level threshold, and survives a save/reopen round trip', () => {
    let saved = hero();
    for (const reward of [
      { id: 'combat:scene.moonlit-grove:monsters.goblin-minion:goblin-minion', experience: 25 },
      ADVENTURE_REWARDS.moonAltar,
      ADVENTURE_REWARDS.hollowBellInvestigation,
      ADVENTURE_REWARDS.hollowBellObjective,
      ADVENTURE_REWARDS.hollowBellClimax,
    ]) saved = applyAdventureReward(saved, index, reward);
    expect(saved.experience).toBe(325);
    expect(canAdvanceCharacterLevel(saved)).toBe(true);
    const json = JSON.stringify(saved);
    const reopened = JSON.parse(json) as CharacterRecord;
    const result = advanceCharacterLevel(reopened, index, 'classes.fighter', 'fixed');
    expect(result.character).toMatchObject({ experience: 325, classProgression: [{ classId: 'classes.fighter', levels: 2 }],
      currency: { cp: 500 }, inventory: [{ item: { category: 'equipment', id: 'equipment.component-pouch' }, quantity: 1 }] });
    expect(JSON.parse(JSON.stringify(result.character))).toEqual(result.character);
  });
});
