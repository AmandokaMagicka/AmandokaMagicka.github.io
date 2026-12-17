import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CONTENT_PACK_CATEGORIES, CONTENT_PACK_LIMITS, ContentPack, ContentPackValidationError, contentPackJsonSchema,
  validateContentPack,
} from './content-pack-schema';

const FIXTURE_ROOT = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs');
const readFixture = (group: 'valid' | 'invalid', name: string): unknown => JSON.parse(readFileSync(join(FIXTURE_ROOT, group, `${name}.json`), 'utf8')) as unknown;
const codes = (error: unknown): string[] => error instanceof ContentPackValidationError ? error.issues.map((item) => item.code) : [];

describe('V02-02 Homebrew package schema', () => {
  it('accepts the minimum, the 15 catalog categories, derivation and supported declarative examples', () => {
    const names = ['minimal', 'species', 'background', 'item', 'spell-effects', 'class-progression', 'dependency', 'derived-record'];
    const packages = names.map((name) => validateContentPack(readFixture('valid', name)));
    const typed: ContentPack = packages[4];
    expect(typed.records[0].effects.map((effect) => effect.op)).toEqual(['test', 'damage']);
    expect(packages[6].dependencies).toHaveLength(1);

    expect(CONTENT_PACK_CATEGORIES.slice(-2)).toEqual(['npcs', 'conditions']);
    for (const category of CONTENT_PACK_CATEGORIES) {
      const value = readFixture('valid', 'minimal') as { records: unknown[] };
      value.records.push({ id: `record-${category}`, revision: 1, category, name: category, mechanics: {}, references: [], behavior: 'descriptive', effects: [] });
      expect(() => validateContentPack(value), category).not.toThrow();
    }
  });

  it('rejects missing references, duplicate record IDs, unknown effects and incompatible engine versions with actionable issues', () => {
    const cases = [
      ['missing-reference', 'reference.missing'],
      ['missing-dependency', 'dependency.missing'],
      ['duplicate-identifiers', 'record.duplicate-id'],
      ['unsupported-effect', 'effect.unsupported'],
      ['incompatible-version', 'compat.engine-api'],
      ['incompatible-rules-version', 'compat.rules-version'],
    ] as const;
    for (const [name, expectedCode] of cases) {
      try {
        validateContentPack(readFixture('invalid', name));
        throw new Error(`Fixture ${name} deveria ter sido rejeitada.`);
      } catch (error) {
        expect(codes(error), name).toContain(expectedCode);
        expect(error).toBeInstanceOf(ContentPackValidationError);
        const issue = (error as ContentPackValidationError).issues.find((item) => item.code === expectedCode);
        expect(issue?.path.startsWith('$.'), name).toBe(true);
        expect(issue?.message.length, name).toBeGreaterThan(10);
      }
    }
  });

  it('rejects cyclic required references and duplicate dependencies', () => {
    const base = readFixture('valid', 'minimal') as Record<string, unknown>;
    const id = base['id'];
    const reference = (recordId: string) => ({ packageId: id, category: 'species', recordId, revision: 1, relation: 'requires' });
    const cycle = { ...base, records: [
      { id: 'one', revision: 1, category: 'species', name: 'Um', mechanics: {}, references: [reference('two')], behavior: 'descriptive', effects: [] },
      { id: 'two', revision: 1, category: 'species', name: 'Dois', mechanics: {}, references: [reference('one')], behavior: 'descriptive', effects: [] },
    ] };
    expect(() => validateContentPack(cycle)).toThrow(/ciclo/);
    const dependency = { packageId: 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222', version: '1.0.0' };
    expect(() => validateContentPack({ ...base, dependencies: [dependency, dependency] })).toThrow(/Dependência duplicada/);
    expect(() => validateContentPack({ ...base, dependencies: [dependency], conflicts: [{ packageId: dependency.packageId }] })).toThrow(/dependência e conflito/);
    expect(() => validateContentPack({ ...base, conflicts: [{ packageId: dependency.packageId }, { packageId: dependency.packageId }] })).toThrow(/conflito duplicada/);
  });

  it('rejects unknown fields, invalid derivation references, empty licenses, and descriptive records with effects', () => {
    const base = readFixture('valid', 'minimal') as Record<string, unknown>;
    expect(() => validateContentPack({ ...base, surprise: true })).toThrow(/Campo desconhecido/);
    expect(() => validateContentPack({ ...base, license: {} })).toThrow(/SPDX|URL HTTPS/);
    const withBadBehavior = { ...base, records: [{ id: 'note', revision: 1, category: 'feats', name: 'Nota', mechanics: {}, references: [], behavior: 'descriptive', effects: [{ op: 'modifier', target: 'speed', amount: 5 }] }] };
    expect(() => validateContentPack(withBadBehavior)).toThrow(/descritivo/);
    expect(() => validateContentPack({ ...base, records: [{ id: 'script-field', revision: 1, category: 'feats', name: 'Script', mechanics: { script: 'return true' }, references: [], behavior: 'descriptive', effects: [] }] })).toThrow(/código ou scripts/);
    const nested = Array.from({ length: 13 }, (_, index) => index).reduce<unknown>((child) => ({ nested: child }), true);
    const excessiveDepth = { ...base, metadata: nested };
    expect(() => validateContentPack(excessiveDepth)).toThrow(/níveis/);
  });

  it('enforces declared package limits and version syntax', () => {
    const base = readFixture('valid', 'minimal') as Record<string, unknown>;
    expect(CONTENT_PACK_LIMITS.bytes).toBe(3_145_728);
    expect(() => validateContentPack({ ...base, version: '1.2' })).toThrow(/formato exigido/);
    expect(() => validateContentPack({ ...base, version: '1.0.0-01' })).toThrow(/formato exigido/);
    expect(() => validateContentPack({ ...base, description: 'x'.repeat(4_001) })).toThrow(/limite de 4000/);
    expect(() => validateContentPack({ ...base, metadata: { sourceText: 'x'.repeat(16_001) } })).toThrow(/16000/);
    expect(() => validateContentPack({ ...base, metadata: { weight: 1_000_000_001 } })).toThrow(/número deve ser finito/);
    const oversized = { ...base, metadata: Object.fromEntries(Array.from({ length: 15 }, (_, index) => [`field-${index}`, Array.from({ length: 53 }, () => 'x'.repeat(4_000))])) };
    expect(() => validateContentPack(oversized)).toThrow(/3 MiB/);
  });

  it('rejects non-JSON objects and does not evaluate computed fields', () => {
    const base = readFixture('valid', 'minimal') as Record<string, unknown>;
    let getterCalled = false;
    const withGetter = { ...base };
    Object.defineProperty(withGetter, 'metadata', { enumerable: true, get: () => { getterCalled = true; return {}; } });
    expect(() => validateContentPack(withGetter)).toThrow(/getters/);
    expect(getterCalled).toBe(false);
    expect(() => validateContentPack({ ...base, metadata: { timestamp: new Date() } })).toThrow(/objetos JSON simples/);
  });

  it('validates passive file manifests and rejects traversal, duplicate paths and aggregate excess', () => {
    const base = readFixture('valid', 'minimal') as Record<string, unknown>;
    const file = { path: 'assets/other/compass.png', mediaType: 'image/png', sizeBytes: 1024, sha256: 'a'.repeat(64) };
    expect(() => validateContentPack({ ...base, files: [file] })).not.toThrow();
    expect(() => validateContentPack({ ...base, files: [{ ...file, path: '../compass.png' }] })).toThrow(/formato exigido/);
    expect(() => validateContentPack({ ...base, files: [file, file] })).toThrow(/Caminho de arquivo duplicado/);
    expect(() => validateContentPack({ ...base, files: [
      { ...file, path: 'one.png', sizeBytes: 10_000_000 }, { ...file, path: 'two.png', sizeBytes: 10_000_000 },
    ] })).toThrow(/limite agregado de 16 MiB/);
  });

  it('publishes a JSON Schema artifact identical to the typed source contract', () => {
    const schemaPath = join(process.cwd(), 'docs', 'schemas', 'content-pack-v1.schema.json');
    expect(JSON.parse(readFileSync(schemaPath, 'utf8'))).toEqual(contentPackJsonSchema());
  });
});
