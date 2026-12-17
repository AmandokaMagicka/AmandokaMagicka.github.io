import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CATALOG_CATEGORIES, CatalogCategory, CatalogFile, CatalogManifest, validateCatalogFile, validateCatalogManifest,
} from './catalog-types';
import { CONTENT_PACK_LIMITS, validateContentPackStructure } from './content-pack-schema';
import { LegacyIdAliasResolver, SRD_CONTENT_PACKAGE_ID } from './legacy-id-aliases';
import { resolveContentPackSet } from './content-pack-resolver';
import {
  createSrdContentPack, SRD_CONTENT_PACKAGE_DESCRIPTOR, SrdCatalogAdapter,
} from './srd-content-pack';

const DATA_ROOT = join(process.cwd(), 'public', 'data');
const FIXTURE_ROOT = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs', 'valid');

function loadOfficialCatalogs(): { manifest: CatalogManifest; files: CatalogFile[]; catalogs: ReadonlyMap<CatalogCategory, CatalogFile> } {
  const manifest = validateCatalogManifest(JSON.parse(readFileSync(join(DATA_ROOT, 'manifest.json'), 'utf8')));
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Missing official catalog: ${category}`);
    return validateCatalogFile(JSON.parse(readFileSync(join(DATA_ROOT, entry.path), 'utf8')), category);
  });
  return { manifest, files, catalogs: new Map(files.map((file) => [file.category, file])) };
}

function readMinimalPack(): Record<string, any> {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, 'minimal.json'), 'utf8')) as Record<string, any>;
}

describe('native SRD content pack and legacy adapter', () => {
  const { manifest, files, catalogs } = loadOfficialCatalogs();

  it('generates the same schema-valid native package from the 15 source catalogs every time', () => {
    const before = JSON.stringify(files);
    const first = createSrdContentPack(manifest, catalogs);
    const shuffledCatalogs = new Map([...files].reverse().map((file) => [file.category, {
      ...file, records: [...file.records].reverse(),
    }]));
    const second = createSrdContentPack(manifest, shuffledCatalogs);

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(validateContentPackStructure(first)).toEqual(first);
    expect(first).toMatchObject({
      format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content',
      id: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', name: 'D&D — SRD 5.2.1',
      authors: ['Wizards of the Coast LLC'],
      rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
      dependencies: [], license: { spdxId: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/legalcode' },
      metadata: { origin: 'srd', availability: 'native', defaultActive: true, editable: false, derivationAllowed: true },
    });
    expect(first.records).toHaveLength(872);
    expect(new TextEncoder().encode(JSON.stringify(first)).byteLength).toBeLessThan(CONTENT_PACK_LIMITS.bytes);
    expect(first.records.every((record) => record.revision === 1 && record.behavior === 'descriptive' && record.effects.length === 0)).toBe(true);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.records[0].mechanics)).toBe(true);
    expect(JSON.stringify(files)).toBe(before);
  });

  it('preserves every legacy ID and relationship as a qualified SRD address', () => {
    const pack = createSrdContentPack(manifest, catalogs);
    const recordsById = new Map(pack.records.map((record) => [record.id, record]));
    const legacyRecords = files.flatMap((file) => file.records);

    expect(pack.records.map((record) => record.id).sort()).toEqual(legacyRecords.map((record) => record.id).sort());
    expect(pack.records.every((record) => record.id.length <= 64 && record.id.startsWith(`${record.category}.`))).toBe(true);
    for (const legacy of legacyRecords) {
      const packed = recordsById.get(legacy.id);
      expect(packed).toBeDefined();
      expect(packed?.name).toBe(legacy.name);
      expect(packed?.mechanics).toEqual(legacy.mechanics);
      expect(packed?.source).toEqual(legacy.source);
      expect(packed?.references.map((reference) => reference.recordId)).toEqual(legacy.relationships);
      expect(packed?.references.every((reference) => reference.packageId === SRD_CONTENT_PACKAGE_ID && reference.revision === 1)).toBe(true);
    }
    expect(pack.records.flatMap((record) => record.references)).toHaveLength(12);
    expect(pack.records.filter((record) => record.category === 'subclasses')
      .flatMap((record) => record.references).every((reference) => reference.relation === 'requires')).toBe(true);
  });

  it('resolves legacy lookups through qualified package records without changing legacy projections', () => {
    const adapter = new SrdCatalogAdapter(manifest, catalogs);
    const wizard = adapter.getByLegacyId('classes.wizard', 'classes');
    expect(wizard?.address).toEqual({ packageId: SRD_CONTENT_PACKAGE_ID, category: 'classes', recordId: 'classes.wizard', revision: 1 });
    expect(wizard?.packageRecord.mechanics).toEqual(wizard?.legacyRecord.mechanics);
    expect(wizard?.legacyRecord.execution).toBe('pending');
    expect(adapter.getRecord(wizard!.address)).toEqual(wizard?.packageRecord);
    expect(adapter.resolveLegacyId('classes.wizard', 'classes').status).toBe('resolved');
    expect(adapter.resolveLegacyId('classes.wizard', 'spells').status).toBe('category-mismatch');
    expect(adapter.getByLegacyId('Wizard', 'classes')).toBeUndefined();
    expect(adapter.getRecord({ ...wizard!.address, packageId: 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111' })).toBeUndefined();
    expect(adapter.getRecords('spells')).toHaveLength(339);
    expect(adapter.contentPack).toMatchObject({ id: SRD_CONTENT_PACKAGE_DESCRIPTOR.packageId, version: SRD_CONTENT_PACKAGE_DESCRIPTOR.version });
  });

  it('resolves an exact Homebrew dependency and qualified reference to an SRD record', () => {
    const adapter = new SrdCatalogAdapter(manifest, catalogs);
    const homebrewId = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
    const sourceWizard = adapter.getByLegacyId('classes.wizard', 'classes');
    const sourceMechanicsBefore = JSON.stringify(sourceWizard?.packageRecord.mechanics);
    const officialPackBefore = JSON.stringify(adapter.contentPack);
    const homebrew = validateContentPackStructure({
      ...readMinimalPack(),
      id: homebrewId,
      version: '1.0.0',
      name: 'Pacote derivado',
      dependencies: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
      records: [{
        id: 'wizard-variant', revision: 1, category: 'classes', name: 'Variante de mago',
        mechanics: JSON.parse(JSON.stringify(sourceWizard?.packageRecord.mechanics)),
        derivedFrom: { packageId: SRD_CONTENT_PACKAGE_ID, category: 'classes', recordId: 'classes.wizard', revision: 1, relation: 'related' },
        references: [{ packageId: SRD_CONTENT_PACKAGE_ID, category: 'classes', recordId: 'classes.wizard', revision: 1, relation: 'requires' }],
        behavior: 'descriptive', effects: [],
      }],
    });
    const plan = resolveContentPackSet({
      requestedPackages: [{ packageId: homebrewId, version: '1.0.0' }],
      availablePackages: [homebrew],
      builtinPackages: [adapter.contentPack],
      legacyIdResolver: LegacyIdAliasResolver.fromOfficialCatalogs(files),
    });

    expect(plan).toMatchObject({ status: 'resolved', ready: true, mechanicallyExecutable: false });
    expect(plan.loadOrder).toEqual([
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' },
      { packageId: homebrewId, version: '1.0.0' },
    ]);
    expect(plan.resolvedPackages.find((item) => item.packageId === SRD_CONTENT_PACKAGE_ID)?.namespace).toBe('srd');
    expect(plan.referencedRecords.find((item) => item.source.packageId === homebrewId)).toMatchObject({
      status: 'resolved', target: { packageId: SRD_CONTENT_PACKAGE_ID, category: 'classes', recordId: 'classes.wizard', revision: 1 },
    });
    expect(plan.transitiveDependencies).toContainEqual({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' });
    expect(homebrew.records[0].id).not.toBe(sourceWizard?.packageRecord.id);
    expect(homebrew.records[0].derivedFrom?.recordId).toBe('classes.wizard');
    expect(JSON.stringify(sourceWizard?.packageRecord.mechanics)).toBe(sourceMechanicsBefore);
    expect(JSON.stringify(adapter.contentPack)).toBe(officialPackBefore);
  });

  it('requires the exact native SRD release and blocks personal attempts to claim its identity', () => {
    const officialPack = createSrdContentPack(manifest, catalogs);
    const exactRelease = resolveContentPackSet({
      requestedPackages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
      availablePackages: [], builtinPackages: [officialPack],
    });
    expect(exactRelease).toMatchObject({ ready: true, loadOrder: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }] });

    const versionMismatch = resolveContentPackSet({
      requestedPackages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.1' }],
      availablePackages: [], builtinPackages: [officialPack],
    });
    expect(versionMismatch.ready).toBe(false);
    expect(versionMismatch.diagnostics.some((diagnostic) => diagnostic.code === 'dependency.version-incompatible')).toBe(true);

    const identityClaim = resolveContentPackSet({
      requestedPackages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
      availablePackages: [officialPack], builtinPackages: [officialPack],
    });
    expect(identityClaim.ready).toBe(false);
    expect(identityClaim.diagnostics.some((diagnostic) => diagnostic.code === 'package.builtin-collision')).toBe(true);
    expect(identityClaim.loadOrder).toEqual([]);
  });

  it('reports missing qualified targets and does not mutate source or package objects', () => {
    const adapter = new SrdCatalogAdapter(manifest, catalogs);
    const homebrewId = 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222';
    const homebrew = validateContentPackStructure({
      ...readMinimalPack(),
      id: homebrewId,
      dependencies: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
      records: [{
        id: 'broken-reference', revision: 1, category: 'feats', name: 'Referência inválida', mechanics: {},
        references: [{ packageId: SRD_CONTENT_PACKAGE_ID, category: 'feats', recordId: 'feats.missing', revision: 1, relation: 'requires' }],
        behavior: 'descriptive', effects: [],
      }],
    });
    const sourceBefore = JSON.stringify(files);
    const packBefore = JSON.stringify(homebrew);
    const plan = resolveContentPackSet({
      requestedPackages: [{ packageId: homebrewId, version: '1.0.0' }],
      availablePackages: [homebrew], builtinPackages: [adapter.contentPack],
    });

    expect(plan.ready).toBe(false);
    expect(plan.diagnostics.some((diagnostic) => diagnostic.code === 'reference.target-missing')).toBe(true);
    expect(JSON.stringify(files)).toBe(sourceBefore);
    expect(JSON.stringify(homebrew)).toBe(packBefore);
  });
});
