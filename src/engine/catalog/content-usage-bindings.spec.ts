import {
  CONTENT_USAGE_BINDING_FORMAT, CONTENT_USAGE_BINDING_SCHEMA_VERSION, createContentUsageBinding,
  createContentUsageBindingExport, createContentUsageBindingStore, inspectContentUsageBinding,
} from './content-usage-bindings';
import { SRD_CONTENT_PACKAGE_ID } from './legacy-id-aliases';

function binding(overrides: Record<string, unknown> = {}) {
  return {
    format: CONTENT_USAGE_BINDING_FORMAT,
    schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
    owner: { kind: 'character', id: 'character-1' },
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1' },
    packages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', role: 'direct', requiredBy: [] }],
    records: [{ packageId: SRD_CONTENT_PACKAGE_ID, category: 'species', recordId: 'species.human', revision: 1 }],
    legacyReferences: [{ id: 'species.human', category: 'species', path: '$.species' }],
    ...overrides,
  };
}

describe('versioned content usage bindings', () => {
  it('normalizes exact pins and references without mutating its input', () => {
    const input = binding({ legacyReferences: [{ id: 'unknown.legacy', category: 'species' }] });
    const original = JSON.stringify(input);
    const normalized = createContentUsageBinding(input);
    expect(JSON.stringify(input)).toBe(original);
    expect(normalized.records[0]).toEqual({ packageId: SRD_CONTENT_PACKAGE_ID, category: 'species', recordId: 'species.human', revision: 1 });
    expect(Object.isFrozen(normalized)).toBe(true);
    expect(Object.isFrozen(normalized.packages[0])).toBe(true);
  });

  it('rejects duplicate owners, unknown fields, missing pins, and invalid record revisions', () => {
    expect(inspectContentUsageBinding({ ...binding(), unexpected: true }).map((item) => item.code)).toContain('binding.format-invalid');
    expect(() => createContentUsageBindingStore({
      format: 'amandoka-magicka.content-usage-binding-store', schemaVersion: 1,
      bindings: [binding(), binding()],
    })).toThrowError(/vinculação/i);
    expect(inspectContentUsageBinding(binding({ records: [
      { packageId: SRD_CONTENT_PACKAGE_ID, category: 'species', recordId: 'species.human', revision: 0 },
    ] })).map((item) => item.code)).toContain('binding.record-reference-invalid');
    expect(inspectContentUsageBinding(binding({ records: [
      { packageId: 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001', category: 'species', recordId: 'species.human', revision: 1 },
    ] })).map((item) => item.code)).toContain('binding.record-package-unpinned');
  });

  it('rejects cyclic dependency snapshots and orphan dependency pins', () => {
    const dependency = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
    const root = 'urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002';
    const cyclic = inspectContentUsageBinding(binding({
      packages: [
        { packageId: root, version: '1.0.0', role: 'direct', requiredBy: [{ packageId: dependency, version: '1.0.0' }] },
        { packageId: dependency, version: '1.0.0', role: 'dependency', requiredBy: [{ packageId: root, version: '1.0.0' }] },
      ],
      records: [],
    }));
    expect(cyclic.map((item) => item.code)).toContain('binding.dependency-cycle');
    const orphan = inspectContentUsageBinding(binding({ packages: [
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', role: 'dependency', requiredBy: [] },
    ], records: [] }));
    expect(orphan.map((item) => item.code)).toContain('binding.dependency-orphan');
  });

  it('keeps exports as a separate versioned sidecar contract', () => {
    const value = createContentUsageBinding(binding());
    const exported = createContentUsageBindingExport(value);
    expect(exported).toMatchObject({ format: 'amandoka-magicka.content-usage-binding-export', schemaVersion: 1, binding: value });
    expect(JSON.stringify(exported)).not.toContain('character-format');
  });
});
