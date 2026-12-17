import { ContentPack, ContentPackRecord, ContentPackReference } from '../../../engine/catalog/content-pack-schema';
import { inspectRecordReferences, mergeImportedPackRecords, RecordImportError } from './record-catalog.service';

const TARGET_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
const SOURCE_ID = 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222';
const OTHER_ID = 'urn:amandoka:content-pack:33333333-3333-4333-8333-333333333333';

describe('mergeImportedPackRecords', () => {
  it('preserves nested typed data and remaps package-local references into the destination', () => {
    const sourceRef = ref(SOURCE_ID, 'species', 'moonkin', 2, 'related');
    const target = pack(TARGET_ID, []);
    const incoming = pack(SOURCE_ID, [
      record('moonkin', 'species', { traits: ['lunar', 'quiet'], size: { minimum: 1, maximum: 2 } }, 2),
      { ...record('moonblade', 'weapons', { damage: { count: 1, faces: 8 } }), derivedFrom: sourceRef,
        references: [ref(SOURCE_ID, 'species', 'moonkin', 2, 'requires')] },
    ]);

    const merged = mergeImportedPackRecords(target, incoming);

    expect(merged.records).toHaveLength(2);
    expect(merged.records[0].mechanics).toEqual({ traits: ['lunar', 'quiet'], size: { minimum: 1, maximum: 2 } });
    expect(merged.records[1].derivedFrom?.packageId).toBe(TARGET_ID);
    expect(merged.records[1].references[0]).toEqual({ ...sourceRef, packageId: TARGET_ID, relation: 'requires' });
    expect(incoming.records[1].references[0].packageId).toBe(SOURCE_ID);
  });

  it('merges exact dependencies and keeps references to external packages qualified', () => {
    const target = pack(TARGET_ID, []);
    const incoming = { ...pack(SOURCE_ID, [record('gift', 'feats', {})]),
      dependencies: [{ packageId: OTHER_ID, version: '1.2.0' }] };
    const merged = mergeImportedPackRecords(target, incoming);
    expect(merged.dependencies).toEqual([{ packageId: OTHER_ID, version: '1.2.0' }]);

    const conflict = { ...target, dependencies: [{ packageId: OTHER_ID, version: '2.0.0' }] };
    expect(() => mergeImportedPackRecords(conflict, incoming)).toThrow(RecordImportError);
  });

  it('rejects duplicate identifiers without replacing existing records', () => {
    const original = record('same-id', 'skills', { rank: 1 });
    const target = pack(TARGET_ID, [original]);
    const incoming = pack(SOURCE_ID, [record('same-id', 'skills', { rank: 9 })]);

    expect(() => mergeImportedPackRecords(target, incoming)).toThrow('Nenhum registro foi importado');
    expect(target.records[0].mechanics).toEqual({ rank: 1 });
  });

  it('remaps only reference fields and leaves mechanics that resemble an address intact', () => {
    const reference = ref(SOURCE_ID, 'equipment', 'rope', 1, 'related');
    const mechanics = { note: { ...reference } };
    const incoming = pack(SOURCE_ID, [{ ...record('climb-kit', 'equipment', mechanics), references: [reference] }]);
    const merged = mergeImportedPackRecords(pack(TARGET_ID, []), incoming);

    expect(merged.records[0].references[0].packageId).toBe(TARGET_ID);
    expect(merged.records[0].mechanics['note']).toEqual({ ...reference });
  });

  it('rejects missing, category-mismatched and stale-revision reference targets', () => {
    const target = record('moonborn', 'species', {});
    const source = { ...record('origin', 'backgrounds', {}), references: [
      ref(TARGET_ID, 'species', 'missing', 1, 'related'),
      ref(TARGET_ID, 'spells', 'moonborn', 1, 'related'),
      ref(TARGET_ID, 'species', 'moonborn', 2, 'related'),
    ] };
    const issues = inspectRecordReferences(pack(TARGET_ID, [target, source]), []);

    expect(issues).toHaveLength(3);
    expect(issues[0].message).toContain('não existe');
    expect(issues[1].message).toContain('categoria');
    expect(issues[2].message).toContain('revisão 2');
  });

  it('requires exact declared dependencies for references to other packages', () => {
    const dependency = pack(OTHER_ID, [record('longbow', 'weapons', {})]);
    const source = pack(TARGET_ID, [{ ...record('archer', 'classes', {}), references: [
      ref(OTHER_ID, 'weapons', 'longbow', 1, 'grants'),
    ] }]);

    expect(inspectRecordReferences(source, [dependency])[0].message).toContain('não declara o pacote');
    const declared = { ...source, dependencies: [{ packageId: OTHER_ID, version: '1.0.0' }] };
    expect(inspectRecordReferences(declared, [dependency])).toEqual([]);
    expect(inspectRecordReferences(declared, [{ ...dependency, version: '2.0.0' }])[0].message).toContain('não está disponível');
  });
});

function pack(id: string, records: ContentPackRecord[]): ContentPack {
  return {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id, version: '1.0.0', name: 'Pacote',
    authors: ['Teste'], rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies: [], records,
  };
}

function record(id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics'], revision = 1): ContentPackRecord {
  return { id, category, revision, name: id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}

function ref(packageId: string, category: ContentPackReference['category'], recordId: string, revision: number, relation: ContentPackReference['relation']): ContentPackReference {
  return { packageId, category, recordId, revision, relation };
}
