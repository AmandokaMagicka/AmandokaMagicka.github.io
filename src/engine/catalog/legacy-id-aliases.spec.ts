import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCharacterDraft } from '../characters/character';
import { exportCharacterJson, readCharacterExport } from '../characters/character-transfer';
import { createConditionState } from '../rules/conditions';
import { createAdventureRuntimeState } from '../adventure/runtime';
import { ADVENTURE_BOARD_SCENES } from '../adventure/board-scenes';
import { HOLLOW_BELL_ADVENTURE } from '../adventure/adventure-content';
import { createAdventureExplorationState } from '../adventure/exploration';
import { AdventureCampaignSaveV1, campaignIdForCharacter, validateAdventureCampaignSave } from '../adventure/campaign-save';
import { CatalogFile, CatalogManifest, CATALOG_CATEGORIES, validateCatalogFile, validateCatalogManifest } from './catalog-types';
import {
  buildOfficialLegacyIdMap, classifyContentNamespace, collectCampaignLegacyReferences, collectCharacterLegacyReferences,
  LegacyAliasRegistrationError, LegacyIdAliasResolver, planLegacyReferenceMigration, SRD_CONTENT_PACKAGE_ID,
} from './legacy-id-aliases';
import { ContentPackAddress, ContentPackCategory } from './content-pack-schema';

const DATA_ROOT = join(process.cwd(), 'public', 'data');
const PACKAGE_MAP_PATH = join(process.cwd(), 'docs', 'V02_LEGACY_ID_MAP.json');

function loadOfficialCatalogs(): { manifest: CatalogManifest; files: CatalogFile[] } {
  const manifest = validateCatalogManifest(JSON.parse(readFileSync(join(DATA_ROOT, 'manifest.json'), 'utf8')));
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Missing official catalog: ${category}`);
    return validateCatalogFile(JSON.parse(readFileSync(join(DATA_ROOT, entry.path), 'utf8')), category);
  });
  return { manifest, files };
}

const contentAddress = (packageId: string, category: ContentPackCategory, recordId: string): ContentPackAddress =>
  ({ packageId, category, recordId, revision: 1 });

describe('V02-03 legacy catalog IDs and aliases', () => {
  const { manifest, files } = loadOfficialCatalogs();
  const officialMap = buildOfficialLegacyIdMap(files);
  const resolver = LegacyIdAliasResolver.fromOfficialCatalogs(files);

  it('maps all 872 official IDs and their 12 relationships to qualified package identities', () => {
    const checkedInMap = JSON.parse(readFileSync(PACKAGE_MAP_PATH, 'utf8')) as unknown;
    expect(officialMap).toEqual(checkedInMap);
    expect(officialMap.recordCount).toBe(872);
    expect(officialMap.categoryCounts).toEqual(Object.fromEntries(CATALOG_CATEGORIES.map((category) => [category, manifest.catalogs[category]?.count])));
    expect(officialMap.relationshipCount).toBe(12);
    expect(officialMap.entries.every((entry) => entry.address.packageId === SRD_CONTENT_PACKAGE_ID
      && entry.address.recordId === entry.legacyId
      && entry.address.revision === 1)).toBe(true);
    expect(new Set(officialMap.entries.map((entry) => entry.address.recordId)).size).toBe(872);
    const shortIds = officialMap.entries.map((entry) => entry.legacyId.slice(`${entry.category}.`.length));
    const suffixCollisions = [...new Set(shortIds.filter((id, index) => shortIds.indexOf(id) !== index))].sort();
    expect(suffixCollisions).toEqual(['druid', 'halfling', 'orc', 'shield']);
    const subclassReferences = officialMap.entries.flatMap((entry) => entry.relationships.map((item) => ({ entry, item })))
      .filter(({ entry }) => entry.category === 'subclasses');
    expect(subclassReferences).toHaveLength(12);
    expect(subclassReferences.every(({ item }) => item.reference.category === 'classes' && item.reference.relation === 'requires')).toBe(true);
  });

  it('resolves every historical official ID by exact category and never by display name', () => {
    for (const entry of officialMap.entries) {
      expect(resolver.resolve(entry.legacyId, { category: entry.category, packageId: SRD_CONTENT_PACKAGE_ID })).toMatchObject({
        status: 'resolved', legacyId: entry.legacyId, target: entry.address, namespace: 'srd',
      });
    }
    expect(resolver.resolve('classes.wizard', { category: 'classes' }).status).toBe('resolved');
    expect(resolver.resolve('spells.cure-wounds', { category: 'spells' }).status).toBe('resolved');
    expect(resolver.resolve('Wizard', { category: 'classes' })).toMatchObject({ status: 'unknown', preservedId: 'Wizard' });
    expect(resolver.resolve('species.human', { category: 'classes' }).status).toBe('category-mismatch');
  });

  it('requires category and package context when personal aliases collide', () => {
    const firstPackage = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
    const secondPackage = 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222';
    const first = resolver.withPersonalPackageAliases(firstPackage, [
      { legacyId: 'shared', category: 'species', target: { kind: 'record', address: contentAddress(firstPackage, 'species', 'shared') } },
      { legacyId: 'shared', category: 'spells', target: { kind: 'record', address: contentAddress(firstPackage, 'spells', 'shared') } },
    ]);
    const both = first.withPersonalPackageAliases(secondPackage, [
      { legacyId: 'shared', category: 'species', target: { kind: 'record', address: contentAddress(secondPackage, 'species', 'shared') } },
    ]);
    expect(both.resolve('shared').status).toBe('ambiguous');
    expect(both.resolve('shared', { category: 'species' }).status).toBe('ambiguous');
    expect(both.resolve('shared', { category: 'species', packageId: firstPackage })).toMatchObject({
      status: 'resolved', target: contentAddress(firstPackage, 'species', 'shared'), namespace: 'homebrew',
    });
    expect(both.resolve('shared', { category: 'spells', packageId: firstPackage }).status).toBe('resolved');
    expect(resolver.resolve('classes.wizard', { category: 'classes', packageId: firstPackage }).status).toBe('package-mismatch');
  });

  it('lists resolved destinations for category collisions, including redirected aliases', () => {
    const packageId = 'urn:amandoka:content-pack:88888888-8888-4888-8888-888888888888';
    const withRedirects = resolver.withPersonalPackageAliases(packageId, [
      { legacyId: 'shared-redirect', category: 'species', target: { kind: 'alias', legacyId: 'species.human', category: 'species' } },
      { legacyId: 'shared-redirect', category: 'spells', target: { kind: 'record', address: contentAddress(packageId, 'spells', 'shared-redirect') } },
    ]);

    expect(withRedirects.resolve('shared-redirect')).toMatchObject({
      status: 'ambiguous',
      preservedId: 'shared-redirect',
      candidates: [
        contentAddress(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human'),
        contentAddress(packageId, 'spells', 'shared-redirect'),
      ],
    });
  });

  it('reserves official identities and refuses personal aliases that overwrite official legacy IDs', () => {
    expect(classifyContentNamespace(SRD_CONTENT_PACKAGE_ID)).toBe('srd');
    expect(classifyContentNamespace('urn:amandoka:content-pack:33333333-3333-4333-8333-333333333333')).toBe('homebrew');
    expect(() => resolver.withPersonalPackageAliases(SRD_CONTENT_PACKAGE_ID, [])).toThrowError(LegacyAliasRegistrationError);
    expect(() => resolver.withPersonalPackageAliases('urn:amandoka:content-pack:44444444-4444-4444-8444-444444444444', [], [
      'urn:amandoka:content-pack:44444444-4444-4444-8444-444444444444',
    ])).toThrowError(/Já existe um pacote/);
    expect(() => resolver.withPersonalPackageAliases('urn:amandoka:content-pack:55555555-5555-4555-8555-555555555555', [
      { legacyId: 'species.human', category: 'species', target: { kind: 'record', address: contentAddress('urn:amandoka:content-pack:55555555-5555-4555-8555-555555555555', 'species', 'human') } },
    ])).toThrowError(/reservado ao catálogo oficial/);
    expect(() => resolver.withPersonalPackageAliases('urn:amandoka:content-pack:88888888-8888-4888-8888-888888888888', [
      { legacyId: 'species.bad-target', category: 'species', target: { kind: 'record', address: { ...contentAddress('urn:amandoka:content-pack:88888888-8888-4888-8888-888888888888', 'species', 'bad-target'), revision: 0 } } },
    ])).toThrowError(/identidade.*inválida/);
  });

  it('detects alias cycles and preserves unknown legacy values without substituting them', () => {
    const firstPackage = 'urn:amandoka:content-pack:66666666-6666-4666-8666-666666666666';
    const secondPackage = 'urn:amandoka:content-pack:77777777-7777-4777-8777-777777777777';
    const cyclic = resolver.withPersonalPackageAliases(firstPackage, [
      { legacyId: 'old.one', category: 'species', target: { kind: 'alias', legacyId: 'old.two' } },
    ]).withPersonalPackageAliases(secondPackage, [
      { legacyId: 'old.two', category: 'species', target: { kind: 'alias', legacyId: 'old.one' } },
    ]);
    expect(cyclic.resolve('old.one', { category: 'species' })).toMatchObject({ status: 'cycle', preservedId: 'old.one' });
    expect(resolver.resolve('local-unknown', { category: 'spells' })).toMatchObject({ status: 'unknown', preservedId: 'local-unknown' });
    const missingTarget = resolver.withPersonalPackageAliases('urn:amandoka:content-pack:99999999-9999-4999-8999-999999999999', [
      { legacyId: 'old.missing', category: 'species', target: { kind: 'alias', legacyId: 'old.no-target' } },
    ]);
    expect(missingTarget.resolve('old.missing', { category: 'species' })).toMatchObject({ status: 'unknown', preservedId: 'old.missing' });
  });

  it('previews character reference migration without changing v1 records and is deterministic on repeat', () => {
    const character = createCharacterDraft('legacy-id-preview', 'Preview', '2026-12-14T00:00:00.000Z', manifest);
    character.species = { category: 'species', id: 'species.human' };
    character.background = { category: 'backgrounds', id: 'backgrounds.acolyte' };
    character.classProgression = [{ classId: 'classes.wizard', levels: 1 }];
    character.inventory = [{ item: { category: 'equipment', id: 'equipment.rope' }, quantity: 1 }];
    character.spells = [{ category: 'spells', id: 'spells.light' }];
    const exported = JSON.parse(exportCharacterJson(character, '2026-12-14T00:01:00.000Z')) as unknown;
    const imported = readCharacterExport(exported);
    const originalBytes = JSON.stringify(imported);
    const candidates = collectCharacterLegacyReferences(imported);
    const firstPlan = planLegacyReferenceMigration(candidates, resolver);
    const secondPlan = planLegacyReferenceMigration(candidates, resolver);

    expect(imported.catalogSnapshot).toEqual({ formatVersion: 1, sourceVersion: 'SRD 5.2.1' });
    expect(imported).not.toHaveProperty('contentSet');
    expect(firstPlan).toEqual(secondPlan);
    expect(firstPlan.allReferencesResolved).toBe(true);
    expect(firstPlan.references).toContainEqual(expect.objectContaining({ path: 'species', target: contentAddress(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human') }));
    expect(JSON.stringify(imported)).toBe(originalBytes);

    const unknownPlan = planLegacyReferenceMigration([{ path: 'species', category: 'species', id: 'species.local-unknown' }], resolver);
    expect(unknownPlan.allReferencesResolved).toBe(false);
    expect(unknownPlan.references[0]).toMatchObject({ status: 'unknown', id: 'species.local-unknown' });
  });

  it('reads v1 campaign saves and previews their catalog-bearing fields without rewriting the save', () => {
    const characterId = 'legacy-save-character';
    const scene = ADVENTURE_BOARD_SCENES[0];
    const runtime = createAdventureRuntimeState(`adventure:${characterId}`, scene, [
      { id: 'player', conditions: createConditionState('player') },
    ]);
    const save: AdventureCampaignSaveV1 = {
      schemaVersion: 1,
      campaignId: campaignIdForCharacter(characterId),
      adventureId: HOLLOW_BELL_ADVENTURE.id,
      characterId,
      characterUpdatedAt: '2026-12-14T00:00:00.000Z',
      savedAt: '2026-12-14T00:01:00.000Z',
      currentSceneId: scene.id,
      selectedCreatureId: 'monsters.skeleton',
      runtimeByScene: { [scene.id]: runtime },
      explorationByScene: { [scene.id]: createAdventureExplorationState(scene) },
      selectedHypotheses: { identity: '', motive: '', location: '' },
    };
    const restored = JSON.parse(JSON.stringify(save)) as unknown;
    const bytes = JSON.stringify(restored);
    expect(validateAdventureCampaignSave(restored, characterId, ADVENTURE_BOARD_SCENES)).toBe(true);
    const plan = planLegacyReferenceMigration(collectCampaignLegacyReferences(restored), resolver);
    expect(plan.allReferencesResolved).toBe(true);
    expect(plan.references).toContainEqual(expect.objectContaining({
      path: 'selectedCreatureId', target: contentAddress(SRD_CONTENT_PACKAGE_ID, 'monsters', 'monsters.skeleton'),
    }));
    expect(JSON.stringify(restored)).toBe(bytes);

    const nested = {
      selectedCreatureId: 'monsters.skeleton',
      runtimeByScene: { [scene.id]: { actors: { player: {
        inventory: [{ item: { category: 'equipment', id: 'equipment.rope' } }],
        spellSelections: [{ spell: { category: 'spells', id: 'spells.hunters-mark' } }],
        concentration: { spellId: 'spells.hunters-mark' },
      } } } },
    };
    expect(planLegacyReferenceMigration(collectCampaignLegacyReferences(nested), resolver).allReferencesResolved).toBe(true);
  });
});
