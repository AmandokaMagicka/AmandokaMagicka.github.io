import { TestBed } from '@angular/core/testing';
import { CONTENT_PACK_CATEGORIES, ContentPack, ContentPackRecord } from '../../../engine/catalog/content-pack-schema';
import { RecordCatalogEditorComponent } from './record-catalog-editor.component';

const PACKAGE_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';

describe('RecordCatalogEditorComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RecordCatalogEditorComponent] }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('offers every v1 catalog category, including package-only categories', () => {
    const fixture = makeFixture(pack([]));
    fixture.componentInstance.createRecord();
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.categories).toEqual(CONTENT_PACK_CATEGORIES);
    expect(component.draft?.category).toBe('species');
    expect(component.categoryName('species')).toBe('Espécies');
    expect(component.categoryName('classes')).toBe('Classes');
    expect(component.categoryName('equipment')).toBe('Equipamentos');
    expect(component.categoryName('spells')).toBe('Magias');
    expect(component.categoryName('npcs')).toBe('NPCs');
    expect(component.categoryName('conditions')).toBe('Condições');
  });

  it('creates a typed record with nested mechanics and a generated local identifier', () => {
    const fixture = makeFixture(pack([]));
    const component = fixture.componentInstance;
    const changes: ContentPackRecord[][] = [];
    component.recordsChange.subscribe((records) => changes.push(records));
    component.createRecord();
    component.draft!.category = 'equipment';
    component.draft!.name = 'Kit de Escalada';
    component.draft!.mechanics = { weight: 2, tags: ['corda', 'gancho'], properties: { magical: false } };
    const generatedId = component.generatedId;

    component.saveRecord();

    expect(generatedId).toBe('kit-de-escalada');
    expect(changes[0]).toHaveLength(1);
    expect(changes[0][0]).toMatchObject({
      id: 'kit-de-escalada', category: 'equipment', revision: 1, name: 'Kit de Escalada',
      mechanics: { weight: 2, tags: ['corda', 'gancho'], properties: { magical: false } }, behavior: 'descriptive', effects: [],
    });
  });

  it('increments edited record revisions and updates package-local reference pins', () => {
    const target = record('moonborn', 'species', { speed: 30 });
    const dependent: ContentPackRecord = {
      ...record('moonborn-path', 'backgrounds', {}),
      references: [{ packageId: PACKAGE_ID, category: 'species', recordId: 'moonborn', revision: 1, relation: 'requires' }],
    };
    const consumer: ContentPackRecord = {
      ...record('path-feature', 'feats', {}),
      references: [{ packageId: PACKAGE_ID, category: 'backgrounds', recordId: 'moonborn-path', revision: 1, relation: 'related' }],
    };
    const fixture = makeFixture(pack([target, dependent, consumer]));
    const component = fixture.componentInstance;
    let saved: ContentPackRecord[] = [];
    component.recordsChange.subscribe((records) => saved = records);
    component.editRecord(target);
    component.draft!.name = 'Povo do luar';

    component.saveRecord();

    expect(saved[0].revision).toBe(2);
    expect(saved[1].revision).toBe(2);
    expect(saved[1].references[0].revision).toBe(2);
    expect(saved[2].revision).toBe(2);
    expect(saved[2].references[0].revision).toBe(2);
    expect(component.message).toContain('revisão 2');
  });

  it('identifies and prevents deletion while an internal reference points at the record', () => {
    const target = record('moonborn', 'species', {});
    const dependent: ContentPackRecord = {
      ...record('moonborn-path', 'backgrounds', {}),
      references: [{ packageId: PACKAGE_ID, category: 'species', recordId: 'moonborn', revision: 1, relation: 'related' }],
    };
    const component = makeFixture(pack([target, dependent])).componentInstance;
    let emitted = false;
    component.recordsChange.subscribe(() => emitted = true);

    component.beginDelete(target);
    component.confirmDelete(target);

    expect(component.referencesTo(target)).toHaveLength(1);
    expect(component.error).toContain('ainda é referenciado');
    expect(emitted).toBe(false);
  });

  it('shows only exact declared dependency packages in reference selectors', () => {
    const dependency = { ...pack([record('arcane-bolt', 'spells', {})]),
      id: 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222', version: '1.2.0', name: 'Magias locais' };
    const own = { ...pack([record('dagger', 'weapons', {})]), dependencies: [{ packageId: dependency.id, version: dependency.version }] };
    const unrelated = { ...pack([record('hidden', 'spells', {})]),
      id: 'urn:amandoka:content-pack:33333333-3333-4333-8333-333333333333', version: '1.0.0' };
    const component = makeFixture(own, [dependency, unrelated]).componentInstance;

    expect(component.referencePackageChoices.map((choice) => choice.packageId)).toEqual([own.id, dependency.id]);
  });
});

function makeFixture(value: ContentPack, referencePacks: ContentPack[] = []) {
  const fixture = TestBed.createComponent(RecordCatalogEditorComponent);
  fixture.componentRef.setInput('pack', value);
  fixture.componentRef.setInput('referencePacks', referencePacks);
  fixture.detectChanges();
  return fixture;
}

function pack(records: ContentPackRecord[]): ContentPack {
  return {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: PACKAGE_ID,
    version: '1.0.0', name: 'Pacote de teste', authors: ['Teste'],
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies: [], records,
  };
}

function record(id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics']): ContentPackRecord {
  return { id, category, revision: 1, name: id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}
