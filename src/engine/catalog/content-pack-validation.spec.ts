import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CatalogFile, CATALOG_CATEGORIES, validateCatalogFile, validateCatalogManifest } from './catalog-types';
import { ContentPack, ContentPackReference, validateContentPack } from './content-pack-schema';
import { LegacyIdAliasResolver, SRD_CONTENT_PACKAGE_ID } from './legacy-id-aliases';
import { validateContentPackPipeline } from './content-pack-validation';

const FIXTURE_ROOT = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs');
const DATA_ROOT = join(process.cwd(), 'public', 'data');
const ROOT_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
const DEPENDENCY_ID = 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222';
const THIRD_ID = 'urn:amandoka:content-pack:33333333-3333-4333-8333-333333333333';

interface FixturePack {
  id: string;
  version: string;
  dependencies: { packageId: string; version: string }[];
  records: Record<string, unknown>[];
  files?: Record<string, unknown>[];
  rulesCompatibility: { systemId: string; rulesVersion: string; engineApi: { minimum: number; maximumExclusive: number } };
  [key: string]: unknown;
}

function readFixture(name = 'minimal'): FixturePack {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, 'valid', `${name}.json`), 'utf8')) as FixturePack;
}

function makePack(
  id = ROOT_ID,
  dependencies: { packageId: string; version: string }[] = [],
  records: Record<string, unknown>[] = [],
  version = '1.0.0',
): FixturePack {
  return { ...readFixture(), id, version, dependencies, records };
}

function makeRecord(id: string, options: { category?: string; revision?: number; references?: unknown[]; behavior?: string; effects?: unknown[] } = {}): Record<string, unknown> {
  return {
    id,
    revision: options.revision ?? 1,
    category: options.category ?? 'species',
    name: id,
    mechanics: {},
    references: options.references ?? [],
    behavior: options.behavior ?? 'descriptive',
    effects: options.effects ?? [],
  };
}

function reference(packageId: string, category: string, recordId: string, revision = 1): ContentPackReference {
  return { packageId, category, recordId, revision, relation: 'requires' } as ContentPackReference;
}

function loadOfficialResolver(): LegacyIdAliasResolver {
  const manifest = validateCatalogManifest(JSON.parse(readFileSync(join(DATA_ROOT, 'manifest.json'), 'utf8')));
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Missing official catalog: ${category}`);
    return validateCatalogFile(JSON.parse(readFileSync(join(DATA_ROOT, entry.path), 'utf8')), category);
  }) as CatalogFile[];
  return LegacyIdAliasResolver.fromOfficialCatalogs(files);
}

function diagnostic(report: ReturnType<typeof validateContentPackPipeline>, code: string) {
  return report.diagnostics.find((item) => item.code === code);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => deepFreeze(child));
  }
  return value;
}

describe('V02-04 Homebrew validation pipeline', () => {
  it('separates structural validity, rule compatibility, dependency resolution and mechanical capability', () => {
    const descriptive = validateContentPackPipeline(makePack(), { availablePackages: [] });
    expect(descriptive).toMatchObject({
      structuralStatus: 'valid', compatibilityStatus: 'compatible', dependencyStatus: 'not-required',
      referenceStatus: 'resolved', mechanicsStatus: 'descriptive-only', structurallyValid: true,
      dependenciesSatisfied: true, referencesResolved: true, mechanicallyExecutable: false,
    });

    const declared = validateContentPackPipeline(readFixture('spell-effects'));
    expect(declared).toMatchObject({ structuralStatus: 'valid', mechanicsStatus: 'declared-unsupported', mechanicallyExecutable: false });
    expect(diagnostic(declared, 'mechanics.no-consumer')).toMatchObject({ severity: 'limitation', recordId: 'embering-ray' });

    const incompatible = makePack();
    incompatible.rulesCompatibility.systemId = 'custom-rules';
    const incompatibleReport = validateContentPackPipeline(incompatible);
    expect(incompatibleReport).toMatchObject({ structuralStatus: 'valid', compatibilityStatus: 'incompatible', mechanicallyExecutable: false });
    expect(diagnostic(incompatibleReport, 'compat.rules-version')?.remedy).toBeTruthy();
    expect(() => validateContentPack(incompatible)).toThrow();
  });

  it('reports schema failures as structured actionable errors without returning a usable package', () => {
    const duplicate = JSON.parse(readFileSync(join(FIXTURE_ROOT, 'invalid', 'duplicate-identifiers.json'), 'utf8')) as unknown;
    const report = validateContentPackPipeline(duplicate);
    expect(report).toMatchObject({ structuralStatus: 'invalid', structurallyValid: false, dependencyStatus: 'not-evaluated', mechanicallyExecutable: false });
    expect(diagnostic(report, 'record.duplicate-id')).toMatchObject({ severity: 'error', path: '$.records[1].id', recordId: 'same-id' });
    expect(diagnostic(report, 'record.duplicate-id')?.remedy.length).toBeGreaterThan(10);
    expect(report.validatedPackage).toBeUndefined();
  });

  it('rejects reserved official identities and installed package ID collisions', () => {
    const reserved = validateContentPackPipeline(makePack(SRD_CONTENT_PACKAGE_ID));
    expect(reserved).toMatchObject({ structuralStatus: 'invalid', structurallyValid: false });
    expect(diagnostic(reserved, 'package-id.reserved')?.severity).toBe('error');

    const collision = validateContentPackPipeline(makePack(), { installedPackageIds: [ROOT_ID] });
    expect(diagnostic(collision, 'package-id.collision')?.message).toContain('não pode substituí-lo');
  });

  it('resolves exact dependency releases and qualified record revisions without installing them', () => {
    const dependency = makePack(DEPENDENCY_ID, [], [makeRecord('forest-lore', { category: 'skills', revision: 3 })], '2.1.0');
    const candidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '2.1.0' }], [
      makeRecord('forest-oath', { category: 'feats', references: [reference(DEPENDENCY_ID, 'skills', 'forest-lore', 3)] }),
    ]);
    const before = JSON.stringify([candidate, dependency]);
    const report = validateContentPackPipeline(candidate, { availablePackages: [validateContentPack(dependency)] });
    expect(report).toMatchObject({ structuralStatus: 'valid', dependencyStatus: 'satisfied', dependenciesSatisfied: true, referenceStatus: 'resolved', referencesResolved: true });
    expect(report.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
    expect(JSON.stringify([candidate, dependency])).toBe(before);
  });

  it('distinguishes missing, incompatible, ambiguous and unprovided dependency inventories', () => {
    const candidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '2.1.0' }]);
    const absent = validateContentPackPipeline(candidate, { availablePackages: [] });
    expect(absent).toMatchObject({ dependencyStatus: 'missing', dependenciesSatisfied: false });
    expect(diagnostic(absent, 'dependency.missing')?.dependencyChain).toEqual([ROOT_ID, DEPENDENCY_ID]);

    const unprovided = validateContentPackPipeline(candidate);
    expect(unprovided).toMatchObject({ dependencyStatus: 'unverified', dependenciesSatisfied: null });
    expect(diagnostic(unprovided, 'dependency.context-required')?.severity).toBe('warning');

    const wrongRelease = makePack(DEPENDENCY_ID, [], [], '2.0.0');
    const incompatible = validateContentPackPipeline(candidate, { availablePackages: [wrongRelease] });
    expect(incompatible).toMatchObject({ dependencyStatus: 'incompatible', dependenciesSatisfied: false });
    expect(diagnostic(incompatible, 'dependency.incompatible')?.severity).toBe('error');

    const incompatibleRules = makePack(DEPENDENCY_ID, [], [], '2.1.0');
    incompatibleRules.rulesCompatibility.systemId = 'custom-rules';
    const compatibilityFailure = validateContentPackPipeline(candidate, { availablePackages: [incompatibleRules] });
    expect(compatibilityFailure).toMatchObject({ dependencyStatus: 'incompatible', dependenciesSatisfied: false });
    expect(diagnostic(compatibilityFailure, 'dependency.compatibility')).toBeTruthy();

    const duplicateRelease = makePack(DEPENDENCY_ID, [], [], '2.1.0');
    const ambiguous = validateContentPackPipeline(candidate, { availablePackages: [duplicateRelease, duplicateRelease] });
    expect(ambiguous).toMatchObject({ dependencyStatus: 'ambiguous', dependenciesSatisfied: false });
    expect(diagnostic(ambiguous, 'dependency.ambiguous')).toBeTruthy();
  });

  it('detects transitive missing dependencies and dependency cycles deterministically', () => {
    const candidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }]);
    const transitiveMissing = makePack(DEPENDENCY_ID, [{ packageId: THIRD_ID, version: '1.0.0' }]);
    const missingReport = validateContentPackPipeline(candidate, { availablePackages: [transitiveMissing] });
    expect(missingReport.dependencyStatus).toBe('missing');
    expect(diagnostic(missingReport, 'dependency.missing')?.dependencyChain).toEqual([ROOT_ID, DEPENDENCY_ID, THIRD_ID]);

    const cyclePackage = makePack(DEPENDENCY_ID, [{ packageId: ROOT_ID, version: '1.0.0' }]);
    const cycleReport = validateContentPackPipeline(candidate, { availablePackages: [cyclePackage] });
    expect(cycleReport.dependencyStatus).toBe('cyclic');
    expect(diagnostic(cycleReport, 'dependency.cycle')?.dependencyChain).toEqual([
      `${ROOT_ID}@1.0.0`, `${DEPENDENCY_ID}@1.0.0`, `${ROOT_ID}@1.0.0`,
    ]);
    expect(validateContentPackPipeline(candidate, { availablePackages: [cyclePackage] }).diagnostics).toEqual(cycleReport.diagnostics);
  });

  it('checks qualified references against dependency package, category and pinned revision', () => {
    const dependency = makePack(DEPENDENCY_ID, [], [makeRecord('shared', { category: 'species', revision: 4 })], '1.0.0');
    const candidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }], [
      makeRecord('dependent', { category: 'feats', references: [reference(DEPENDENCY_ID, 'species', 'shared', 3)] }),
    ]);
    const report = validateContentPackPipeline(candidate, { availablePackages: [dependency] });
    expect(report).toMatchObject({ dependencyStatus: 'satisfied', dependenciesSatisfied: true, referenceStatus: 'unresolved', referencesResolved: false });
    expect(diagnostic(report, 'reference.revision-mismatch')).toMatchObject({ path: '$.records[0].references[0]', recordId: 'dependent' });

    const categoryMismatchDependency = makePack(DEPENDENCY_ID, [], [makeRecord('same-address', { category: 'languages' })], '1.0.0');
    const categoryMismatchCandidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }], [
      makeRecord('wrong-category', { category: 'feats', references: [reference(DEPENDENCY_ID, 'species', 'same-address')] }),
    ]);
    expect(diagnostic(validateContentPackPipeline(categoryMismatchCandidate, { availablePackages: [categoryMismatchDependency] }), 'reference.category-mismatch')?.recordId).toBe('wrong-category');

    const missingCandidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }], [
      makeRecord('missing-target', { category: 'feats', references: [reference(DEPENDENCY_ID, 'species', 'absent')] }),
    ]);
    expect(diagnostic(validateContentPackPipeline(missingCandidate, { availablePackages: [dependency] }), 'reference.target-missing')?.recordId).toBe('missing-target');
  });

  it('reuses the official V02-03 resolver and never infers targets from names', () => {
    const validOfficialReference = makePack(ROOT_ID, [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], [
      makeRecord('acolyte-copy', { category: 'backgrounds', references: [reference(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human')] }),
    ]);
    const valid = validateContentPackPipeline(validOfficialReference, { legacyIdResolver: loadOfficialResolver() });
    expect(valid.referenceStatus).toBe('resolved');
    expect(diagnostic(valid, 'reference.official-unknown')).toBeUndefined();
    expect(diagnostic(valid, 'dependency.builtin-unavailable')).toBeUndefined();
    expect(valid.dependencyStatus).toBe('unverified');

    const effectReference = makePack(ROOT_ID, [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], [
      makeRecord('skill-check', { category: 'feats', behavior: 'declarative', effects: [{
        op: 'test', kind: 'skill-check', ability: 'intelligence', dc: 12,
        skill: reference(SRD_CONTENT_PACKAGE_ID, 'skills', 'skills.arcana'),
      }] }),
    ]);
    const effectReport = validateContentPackPipeline(effectReference, { legacyIdResolver: loadOfficialResolver() });
    expect(effectReport.referenceStatus).toBe('resolved');
    expect(diagnostic(effectReport, 'reference.official-unknown')).toBeUndefined();

    const unknownOfficialReference = makePack(ROOT_ID, [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], [
      makeRecord('bad-copy', { category: 'backgrounds', references: [reference(SRD_CONTENT_PACKAGE_ID, 'species', 'human')] }),
    ]);
    const invalid = validateContentPackPipeline(unknownOfficialReference, { legacyIdResolver: loadOfficialResolver() });
    expect(invalid.referenceStatus).toBe('unresolved');
    expect(diagnostic(invalid, 'reference.official-unknown')?.recordId).toBe('bad-copy');

    const wrongRevision = makePack(ROOT_ID, [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], [
      makeRecord('old-human-copy', { category: 'backgrounds', references: [reference(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human', 2)] }),
    ]);
    expect(diagnostic(validateContentPackPipeline(wrongRevision, { legacyIdResolver: loadOfficialResolver() }), 'reference.revision-mismatch')).toBeTruthy();
  });

  it('accepts only package-local passive asset paths and detects traversal, encoding, protocols and active media', () => {
    const roots = ['covers', 'illustrations', 'icons', 'thumbnails', 'creatures', 'maps', 'other'];
    const validAssets = makePack();
    validAssets.files = roots.map((root, index) => ({
      path: `assets/${root}/asset-${index}.webp`, mediaType: 'image/webp', sizeBytes: 128, sha256: 'a'.repeat(64),
    }));
    const validReport = validateContentPackPipeline(validAssets);
    expect(validReport.structuralStatus).toBe('valid');
    expect(validReport.diagnostics.filter((item) => item.code === 'file.bytes-unavailable')).toHaveLength(roots.length);

    const unsafePaths = [
      '../image.png', '/assets/maps/map.png', 'C:\\assets\\maps\\map.png',
      'https://example.invalid/map.png', 'javascript:alert.png', 'assets/maps/%252e%252e.png',
      'assets/maps/%2e%2e%2fsecret.png', 'assets/maps/../map.png', 'assets//maps.png',
      'public/assets/maps/map.png', 'assets/maps/foreign-package/map.png', 'assets/Maps/map.png', 'assets/icons/icon.svg',
    ];
    for (const path of unsafePaths) {
      const packageWithUnsafePath = makePack();
      packageWithUnsafePath.files = [{ path, mediaType: 'image/png', sizeBytes: 1, sha256: 'b'.repeat(64) }];
      const report = validateContentPackPipeline(packageWithUnsafePath);
      expect(report.structuralStatus, path).toBe('invalid');
      expect(report.diagnostics.some((item) => item.path === '$.files[0].path'), path).toBe(true);
    }

    const mismatchedType = makePack();
    mismatchedType.files = [{ path: 'assets/maps/map.webp', mediaType: 'image/png', sizeBytes: 1, sha256: 'c'.repeat(64) }];
    expect(diagnostic(validateContentPackPipeline(mismatchedType), 'file.media-type-extension')).toBeTruthy();
  });

  it('caps dependency graph inspection and preserves deterministic diagnostics without mutating inputs', () => {
    const candidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }]);
    const tooManyPackages = Array.from({ length: 257 }, (_, index) => makePack(
      `urn:amandoka:content-pack:aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, '0')}`,
    ));
    const limited = validateContentPackPipeline(candidate, { availablePackages: tooManyPackages });
    expect(limited.dependencyStatus).toBe('unverified');
    expect(diagnostic(limited, 'dependency.graph-limit')?.severity).toBe('error');

    const dependency = makePack(DEPENDENCY_ID, [], [makeRecord('shared')]);
    const mutableCandidate = makePack(ROOT_ID, [{ packageId: DEPENDENCY_ID, version: '1.0.0' }], [
      makeRecord('consumer', { category: 'feats', references: [reference(DEPENDENCY_ID, 'species', 'shared')] }),
    ]);
    const inputs = deepFreeze({ candidate: mutableCandidate, available: [dependency] });
    const before = JSON.stringify(inputs);
    const first = validateContentPackPipeline(inputs.candidate, { availablePackages: inputs.available });
    const second = validateContentPackPipeline(inputs.candidate, { availablePackages: inputs.available });
    expect(first.diagnostics).toEqual(second.diagnostics);
    expect(JSON.stringify(inputs)).toBe(before);
  });
});
