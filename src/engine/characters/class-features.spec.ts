import { CharacterRecord } from './character';
import { classFeatureContracts, F17B_CLASS_FEATURES, reconcileClassFeatureResources } from './class-features';
import { createConditionState } from '../rules/conditions';
import { createAbilityScoreSet } from '../rules/abilities';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { createRestState, performRest } from '../rules/rests';
import { readFileSync } from 'node:fs';

const classes = ['barbarian','bard','cleric','druid','fighter','monk','paladin','ranger','rogue','sorcerer','warlock','wizard'];
const base = (classId: string, levels: number, resources: CharacterRecord['resources'] = []): CharacterRecord => ({
  id: 'hero', name: 'Hero', status: 'complete', experience: 300, classProgression: [{ classId: `classes.${classId}`, levels }],
  selectedSkills: [], proficiencies: [], feats: [], languages: [], conditions: createConditionState('hero'),
  inventory: [], equipment: {}, spells: [], resources, narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', notes: '' },
  catalogSnapshot: { formatVersion: 1, sourceVersion: 'SRD 5.2.1' }, createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z',
});

describe('F17-B level 2 class feature boundary', () => {
  it('accounts for every cataloged class feature gained at levels 1 or 2', () => {
    const catalog = JSON.parse(readFileSync('public/data/character/classes.json', 'utf8')) as {
      records: Array<{ id: string; mechanics: { features: Array<{ name: string; feature_type: string; gained_at: Array<{ level: number }> }> } }>;
    };
    const expected = catalog.records.flatMap(cls => cls.mechanics.features
      .filter(feature => feature.feature_type === 'CLASS_LEVEL_FEATURE' && feature.gained_at.some(gain => gain.level <= 2))
      .map(feature => `${cls.id}|${feature.name}`)).sort();
    const declared = F17B_CLASS_FEATURES.map(feature => `${feature.classId}|${feature.feature}`).sort();
    expect(declared).toEqual(expected);
    expect(declared).toHaveLength(53);
  });

  it.each(classes)('has explicit feature coverage for %s', classId => {
    const contracts = classFeatureContracts(base(classId, 2));
    expect(contracts.length).toBeGreaterThan(0);
    expect(contracts.every(item => ['supported','partial','unavailable'].includes(item.status) && item.reason.length > 15)).toBe(true);
    expect(F17B_CLASS_FEATURES.some(item => item.classId === `classes.${classId}`)).toBe(true);
  });

  it('reconciles level 2 resources idempotently and preserves expended uses after JSON reload', () => {
    let character = reconcileClassFeatureResources(base('fighter', 2));
    const surgeId = 'class-resource:f17b:classes.fighter:action-surge';
    character = { ...character, resources: character.resources.map(item => item.id === surgeId ? { ...item, current: 0 } : item) };
    const restored = reconcileClassFeatureResources(JSON.parse(JSON.stringify(character)) as CharacterRecord);
    expect(restored.resources.filter(item => item.id === surgeId)).toHaveLength(1);
    expect(restored.resources.find(item => item.id === surgeId)?.current).toBe(0);
    expect(reconcileClassFeatureResources(restored).resources).toEqual(restored.resources);
  });

  it('recovers Action Surge through shared short/long rest rules', () => {
    const actionSurge = reconcileClassFeatureResources(base('fighter', 2)).resources[0];
    const exhausted = createRestState({ hitPoints: createHitPointTrack('fighter', 0), abilities: createAbilityScoreSet({ strength: 10, dexterity: 10,
      constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }),
      conditions: createConditionState('hero'), resources: [{ ...actionSurge, current: 0 }], abilityReductions: [], hitPointMaximumReductions: [] });
    const short = performRest(exhausted, { type: 'short', restId: 'f17b.short', startedAt: 0, endedAt: 60 });
    expect(short.stateAfter.resources[0].current).toBe(1);
    const long = performRest(exhausted, { type: 'long', restId: 'f17b.long', startedAt: 0, endedAt: 480,
      completed: true, sleepMinutes: 360, lightActivityMinutes: 120 });
    expect(long.stateAfter.resources[0].current).toBe(1);
  });

  it.each([
    ['cleric','class-resource:f17b:classes.cleric:channel-divinity',2,'shortRest',1],
    ['monk','class-resource:f17b:classes.monk:focus-points',2,'shortRest','all'],
    ['sorcerer','class-resource:f17b:classes.sorcerer:sorcery-points',2,'longRest','all'],
  ] as const)('persists %s level 2 resource with its recovery contract', (classId, resourceId, maximum, rest, recovery) => {
    const item = reconcileClassFeatureResources(base(classId, 2)).resources.find(resource => resource.id === resourceId);
    expect(item?.maximum).toBe(maximum);
    expect(item?.recovery[rest]).toBe(recovery);
  });
});
