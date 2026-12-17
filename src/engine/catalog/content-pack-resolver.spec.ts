import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CatalogFile, CATALOG_CATEGORIES, validateCatalogFile, validateCatalogManifest } from './catalog-types';
import { ContentPack, ContentPackAddress, ContentPackReference, validateContentPack } from './content-pack-schema';
import {
  LegacyIdAliasResolver, PersonalLegacyAliasDefinition, SRD_CONTENT_PACKAGE_ID,
} from './legacy-id-aliases';
import { resolveContentPackSet } from './content-pack-resolver';

const FIXTURE_ROOT = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs');
const DATA_ROOT = join(process.cwd(), 'public', 'data');
const A = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
const B = 'urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002';
const C = 'urn:amandoka:content-pack:30000000-0000-4000-8000-000000000003';
const D = 'urn:amandoka:content-pack:40000000-0000-4000-8000-000000000004';

function readBase(): Record<string, any> {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, 'valid', 'minimal.json'), 'utf8')) as Record<string, any>;
}

function makePack(
  id: string,
  options: { version?: string; dependencies?: { packageId: string; version: string }[]; conflicts?: { packageId: string; reason?: string }[]; records?: Record<string, unknown>[]; name?: string } = {},
): ContentPack {
  const base = readBase();
  return validateContentPack({
    ...base,
    id,
    version: options.version ?? '1.0.0',
    name: options.name ?? id,
    dependencies: options.dependencies ?? [],
    ...(options.conflicts ? { conflicts: options.conflicts } : {}),
    records: options.records ?? [],
  });
}

function record(id: string, options: { category?: string; revision?: number; name?: string; references?: unknown[] } = {}): Record<string, unknown> {
  return {
    id,
    revision: options.revision ?? 1,
    category: options.category ?? 'species',
    name: options.name ?? id,
    mechanics: {},
    references: options.references ?? [],
    behavior: 'descriptive',
    effects: [],
  };
}

function reference(packageId: string, recordId: string, options: { category?: string; revision?: number } = {}): ContentPackReference {
  return {
    packageId,
    category: options.category ?? 'species',
    recordId,
    revision: options.revision ?? 1,
    relation: 'requires',
  } as ContentPackReference;
}

function resolve(requestedPackages: { packageId: string; version: string }[], availablePackages: readonly unknown[], extra: Record<string, unknown> = {}) {
  return resolveContentPackSet({ requestedPackages, availablePackages, ...extra } as Parameters<typeof resolveContentPackSet>[0]);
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

function address(packageId: string, recordId: string, revision = 1): ContentPackAddress {
  return { packageId, category: 'species', recordId, revision };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => deepFreeze(child));
  }
  return value;
}

describe('V02-05 deterministic content-pack resolver', () => {
  it('resolves an independent package into one exact, immutable load plan', () => {
    const pack = deepFreeze(makePack(A, { records: [record('one')], name: 'Solo' }));
    const before = JSON.stringify(pack);
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [pack]);

    expect(plan).toMatchObject({ status: 'resolved', ready: true, mechanicallyExecutable: false });
    expect(plan.loadOrder).toEqual([{ packageId: A, version: '1.0.0' }]);
    expect(plan.selectedVersions).toEqual([{ packageId: A, version: '1.0.0' }]);
    expect(plan.resolvedPackages[0]).toMatchObject({ packageId: A, version: '1.0.0', requested: true, blocked: false });
    expect(Object.isFrozen(plan)).toBe(true);
    expect(Object.isFrozen(plan.resolvedPackages[0])).toBe(true);
    expect(JSON.stringify(pack)).toBe(before);
  });

  it('orders dependency chains with dependencies first and shares common dependencies once', () => {
    const a = makePack(A, { dependencies: [{ packageId: B, version: '1.0.0' }, { packageId: C, version: '1.0.0' }] });
    const b = makePack(B, { dependencies: [{ packageId: D, version: '1.0.0' }] });
    const c = makePack(C, { dependencies: [{ packageId: D, version: '1.0.0' }] });
    const d = makePack(D);
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [c, a, d, b]);

    expect(plan.ready).toBe(true);
    expect(plan.loadOrder.map((item) => item.packageId)).toEqual([D, B, C, A]);
    expect(plan.transitiveDependencies.map((item) => item.packageId)).toEqual([D, B, C]);
    expect(plan.resolvedPackages.find((item) => item.packageId === D)?.requiredBy).toEqual([
      { packageId: B, version: '1.0.0' }, { packageId: C, version: '1.0.0' },
    ]);
  });

  it('produces the same plan when requests and inventory arrive in a different order', () => {
    const a = makePack(A, { dependencies: [{ packageId: C, version: '1.0.0' }, { packageId: B, version: '1.0.0' }] });
    const b = makePack(B);
    const c = makePack(C);
    const first = resolve([{ packageId: A, version: '1.0.0' }], [a, b, c]);
    const second = resolve([{ packageId: A, version: '1.0.0' }], [c, b, a]);
    expect(second).toEqual(first);
  });

  it('rejects direct and indirect dependency cycles without returning a partial load order', () => {
    const a = makePack(A, { dependencies: [{ packageId: B, version: '1.0.0' }] });
    const b = makePack(B, { dependencies: [{ packageId: A, version: '1.0.0' }] });
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [a, b]);
    expect(plan).toMatchObject({ status: 'blocked', ready: false, loadOrder: [] });
    expect(plan.diagnostics.find((item) => item.code === 'dependency.cycle')).toMatchObject({ severity: 'error' });
    expect(plan.blockedPackages.map((item) => item.packageId)).toEqual([A, B]);

    const indirectB = makePack(B, { dependencies: [{ packageId: C, version: '1.0.0' }] });
    const indirectC = makePack(C, { dependencies: [{ packageId: D, version: '1.0.0' }] });
    const indirectD = makePack(D, { dependencies: [{ packageId: A, version: '1.0.0' }] });
    const indirect = resolve([{ packageId: A, version: '1.0.0' }], [a, indirectB, indirectC, indirectD]);
    expect(indirect.diagnostics.some((item) => item.code === 'dependency.cycle' && (item.dependencyChain?.length ?? 0) >= 4)).toBe(true);
  });

  it('distinguishes missing packages from an incompatible exact release', () => {
    const missing = makePack(A, { dependencies: [
      { packageId: B, version: '2.0.0' }, { packageId: C, version: '1.0.0' },
    ] });
    const transitive = makePack(C);
    const absent = resolve([{ packageId: A, version: '1.0.0' }], [missing, transitive]);
    expect(absent.diagnostics.some((item) => item.code === 'dependency.missing')).toBe(true);
    expect(absent.loadOrder).toEqual([]);
    expect(absent.transitiveDependencies).toEqual([{ packageId: C, version: '1.0.0' }]);
    expect(absent.blockedPackages).toContainEqual({ packageId: B, version: '2.0.0', reasonCodes: ['dependency.missing'] });

    const wrongRelease = makePack(B, { version: '1.9.0' });
    const incompatible = resolve([{ packageId: A, version: '1.0.0' }], [missing, wrongRelease, transitive]);
    expect(incompatible.diagnostics.some((item) => item.code === 'dependency.version-incompatible')).toBe(true);
    expect(incompatible.ready).toBe(false);
  });

  it('rejects multiple selected releases of one package rather than choosing one', () => {
    const a = makePack(A, { dependencies: [{ packageId: C, version: '1.0.0' }] });
    const b = makePack(B, { dependencies: [{ packageId: C, version: '2.0.0' }] });
    const c1 = makePack(C, { version: '1.0.0' });
    const c2 = makePack(C, { version: '2.0.0' });
    const plan = resolve([{ packageId: A, version: '1.0.0' }, { packageId: B, version: '1.0.0' }], [c2, b, c1, a]);
    expect(plan.ready).toBe(false);
    expect(plan.selectedVersions.some((item) => item.packageId === C)).toBe(false);
    expect(plan.conflicts.some((item) => item.code === 'package.version-conflict')).toBe(true);
    expect(plan.loadOrder).toEqual([]);
  });

  it('rejects duplicate package identities and reserved official package claims', () => {
    const duplicate = makePack(A);
    const duplicatePlan = resolve([{ packageId: A, version: '1.0.0' }], [duplicate, duplicate]);
    expect(duplicatePlan.diagnostics.some((item) => item.code === 'package.identity-duplicate')).toBe(true);

    const officialClaim = makePack(SRD_CONTENT_PACKAGE_ID);
    const officialPlan = resolve([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], [officialClaim]);
    expect(officialPlan.diagnostics.some((item) => item.code === 'package.builtin-collision')).toBe(true);
    expect(officialPlan.ready).toBe(false);
  });

  it('allows identical display names when qualified package identities differ', () => {
    const a = makePack(A, { name: 'Bosque Antigo' });
    const b = makePack(B, { name: 'Bosque Antigo' });
    const plan = resolve([{ packageId: A, version: '1.0.0' }, { packageId: B, version: '1.0.0' }], [b, a]);
    expect(plan.ready).toBe(true);
    expect(plan.resolvedPackages.map((item) => item.name)).toEqual(['Bosque Antigo', 'Bosque Antigo']);
  });

  it('resolves cross-package references by package, category, record ID and revision', () => {
    const target = makePack(B, { records: [record('beacon', { revision: 4, name: 'Luz' })] });
    const source = makePack(A, {
      dependencies: [{ packageId: B, version: '1.0.0' }],
      records: [record('guide', { references: [reference(B, 'beacon', { revision: 4 })] })],
    });
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [source, target]);
    expect(plan.ready).toBe(true);
    expect(plan.referencedRecords).toMatchObject([{ status: 'resolved', target: address(B, 'beacon', 4) }]);
  });

  it('rejects category and revision mismatches on otherwise present targets', () => {
    const target = makePack(B, { records: [record('beacon', { revision: 4 })] });
    const source = makePack(A, {
      dependencies: [{ packageId: B, version: '1.0.0' }],
      records: [record('guide', { references: [
        reference(B, 'beacon', { revision: 3 }),
        reference(B, 'beacon', { category: 'feats', revision: 4 }),
      ] })],
    });
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [source, target]);
    expect(plan.diagnostics.some((item) => item.code === 'reference.revision-mismatch')).toBe(true);
    expect(plan.diagnostics.some((item) => item.code === 'reference.category-mismatch')).toBe(true);
    expect(plan.referencedRecords.every((item) => item.status === 'unresolved')).toBe(true);
  });

  it('preserves and diagnoses missing and ambiguous qualified references', () => {
    const ambiguousTarget = makePack(B, { records: [record('beacon')] });
    const source = makePack(A, {
      dependencies: [{ packageId: B, version: '1.0.0' }],
      records: [record('guide', { references: [reference(B, 'absent')] })],
    });
    const originalSource = JSON.stringify(source);
    const duplicateIdentity = resolve([{ packageId: A, version: '1.0.0' }], [source, ambiguousTarget, ambiguousTarget]);
    expect(duplicateIdentity.referencedRecords[0].status).toBe('unresolved');
    expect(duplicateIdentity.referencedRecords[0].reference).toEqual(reference(B, 'absent'));
    expect(JSON.stringify(source)).toBe(originalSource);
    expect(duplicateIdentity.diagnostics.some((item) => item.code === 'package.identity-duplicate')).toBe(true);
    expect(duplicateIdentity.diagnostics.some((item) => item.code === 'reference.ambiguous')).toBe(true);

    const twoVersions = makePack(C, {
      dependencies: [{ packageId: B, version: '1.0.0' }],
      records: [record('guide', { references: [reference(B, 'absent')] })],
    });
    const b2 = makePack(B, { version: '2.0.0', records: [record('absent')] });
    const ambiguous = resolve([{ packageId: C, version: '1.0.0' }, { packageId: B, version: '2.0.0' }], [twoVersions, ambiguousTarget, b2]);
    expect(ambiguous.diagnostics.some((item) => item.code === 'package.version-conflict')).toBe(true);
  });

  it('reports declared conflicts and withholds a load order', () => {
    const a = makePack(A, { conflicts: [{ packageId: B, reason: 'Edições alternativas' }] });
    const b = makePack(B);
    const plan = resolve([{ packageId: A, version: '1.0.0' }, { packageId: B, version: '1.0.0' }], [a, b]);
    expect(plan).toMatchObject({ status: 'blocked', ready: false, loadOrder: [] });
    expect(plan.conflicts.find((item) => item.code === 'package.conflict')?.message).toContain('Edições alternativas');
    expect(plan.blockedPackages.map((item) => item.packageId)).toEqual([A, B]);
  });

  it('keeps the SRD as an application catalog, not a personal package release', () => {
    const officialResolver = loadOfficialResolver();
    const source = makePack(A, {
      dependencies: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
      records: [record('reference', { references: [{
        packageId: SRD_CONTENT_PACKAGE_ID, category: 'spells', recordId: 'spells.fire-bolt', revision: 1, relation: 'requires',
      }] })],
    });
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [source], { legacyIdResolver: officialResolver });
    expect(plan.ready).toBe(false);
    expect(plan.diagnostics.some((item) => item.code === 'package.builtin-unavailable')).toBe(true);
    expect(plan.referencedRecords[0]).toMatchObject({ status: 'unverified', target: {
      packageId: SRD_CONTENT_PACKAGE_ID, category: 'spells', recordId: 'spells.fire-bolt', revision: 1,
    } });
  });

  it('detects qualified record identity conflicts across incompatible releases', () => {
    const source1 = makePack(A, { version: '1.0.0', records: [record('same-record', { name: 'Original' })] });
    const source2 = makePack(A, { version: '2.0.0', records: [record('same-record', { name: 'Alterado sem revisão' })] });
    const plan = resolve([{ packageId: A, version: '1.0.0' }, { packageId: A, version: '2.0.0' }], [source1, source2]);
    expect(plan.conflicts.some((item) => item.code === 'record.identity-conflict')).toBe(true);
  });

  it('detects alias collisions and protects official aliases', () => {
    const officialResolver = loadOfficialResolver();
    const a = makePack(A, { records: [record('first')] });
    const b = makePack(B, { records: [record('second')] });
    const aliases: PersonalLegacyAliasDefinition[] = [
      { legacyId: 'shared-legacy-name', category: 'species', target: { kind: 'record', address: address(A, 'first') } },
    ];
    const collision = resolve([{ packageId: A, version: '1.0.0' }, { packageId: B, version: '1.0.0' }], [a, b], {
      legacyIdResolver: officialResolver,
      personalAliases: [
        { packageId: A, aliases },
        { packageId: B, aliases: [{ ...aliases[0], target: { kind: 'record', address: address(B, 'second') } }] },
      ],
    });
    expect(collision.conflicts.some((item) => item.code === 'alias.ambiguous')).toBe(true);

    const official = resolve([{ packageId: A, version: '1.0.0' }], [a], {
      legacyIdResolver: officialResolver,
      personalAliases: [{ packageId: A, aliases: [{
        legacyId: 'classes.wizard', category: 'classes', target: { kind: 'record', address: { ...address(A, 'first'), category: 'classes' } },
      }] }],
    });
    expect(official.diagnostics.some((item) => item.code === 'alias.official-collision')).toBe(true);
  });

  it('detects alias redirect cycles and refuses an unresolved range request in schema v1', () => {
    const officialResolver = loadOfficialResolver();
    const pack = makePack(A, { records: [record('one')] });
    const aliases: PersonalLegacyAliasDefinition[] = [
      { legacyId: 'first', category: 'species', target: { kind: 'alias', legacyId: 'second' } },
      { legacyId: 'second', category: 'species', target: { kind: 'alias', legacyId: 'first' } },
    ];
    const cycle = resolve([{ packageId: A, version: '1.0.0' }], [pack], {
      legacyIdResolver: officialResolver, personalAliases: [{ packageId: A, aliases }],
    });
    expect(cycle.conflicts.some((item) => item.code === 'alias.cycle')).toBe(true);

    const range = resolve([{ packageId: A, version: '^1.0.0' }], [pack]);
    expect(range.ready).toBe(false);
    expect(range.diagnostics.some((item) => item.code === 'request.invalid')).toBe(true);
  });

  it('limits the alias compatibility input before traversing the registry', () => {
    const pack = makePack(A, { records: [record('one')] });
    const aliases: PersonalLegacyAliasDefinition[] = Array.from({ length: 4_097 }, (_, index) => ({
      legacyId: `legacy-${index}`,
      category: 'species',
      target: { kind: 'record', address: address(A, 'one') },
    }));
    const plan = resolve([{ packageId: A, version: '1.0.0' }], [pack], {
      personalAliases: [{ packageId: A, aliases }],
    });
    expect(plan.diagnostics.some((item) => item.code === 'alias.limit')).toBe(true);
    expect(plan.ready).toBe(false);
  });

  it('enforces the graph size bound without mutating candidate packages', () => {
    const candidates = Array.from({ length: 257 }, (_, index) => makePack(
      `urn:amandoka:content-pack:60000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    ));
    const before = JSON.stringify(candidates);
    const plan = resolve([{ packageId: candidates[0].id, version: '1.0.0' }], candidates);
    expect(plan.ready).toBe(false);
    expect(plan.diagnostics.some((item) => item.code === 'resolution.graph-limit')).toBe(true);
    expect(JSON.stringify(candidates)).toBe(before);
  });
});
