import { TestBed } from '@angular/core/testing';
import { ContentPack, ContentPackRecord, SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';
import { ContentPackEffectDsl, validateContentPackEffectDsl } from '../../../engine/catalog/content-pack-effects';
import { EffectEditorComponent, createDefaultEffect, inspectHomebrewEffects } from './effect-editor.component';

const PACKAGE_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
const DEPENDENCY_ID = 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222';

describe('EffectEditorComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EffectEditorComponent] }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('starts with a structurally valid v1 declaration and saves it to the dedicated record mechanics field', () => {
    const fixture = makeFixture(pack([record('moonborn', 'species')]));
    const component = fixture.componentInstance;
    const changes: ContentPackRecord[][] = [];
    component.recordsChange.subscribe((records) => changes.push(records));
    component.selectedRecordId = 'moonborn';
    component.createEffect();

    expect(component.validateDraft().valid).toBe(true);
    component.setEffectId('manto-lunar');
    component.saveEffect();

    expect(changes[0][0].mechanics['homebrewEffects']).toEqual([expect.objectContaining({
      format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'manto-lunar', trigger: 'passive',
    })]);
    expect(changes[0][0].effects).toEqual([]);
    expect(changes[0][0].revision).toBe(2);
    expect(changes[0][0].behavior).toBe('descriptive');
  });

  it('preserves legacy declarative behavior and typed effects when adding a DSL declaration', () => {
    const legacyEffect = { op: 'modifier', target: 'speed', amount: 5 } as const;
    const source = { ...record('moonborn', 'species'), behavior: 'declarative' as const,
      effects: [legacyEffect] as unknown as ContentPackRecord['effects'] };
    const fixture = makeFixture(pack([source]));
    const component = fixture.componentInstance;
    const changes: ContentPackRecord[][] = [];
    component.recordsChange.subscribe((records) => changes.push(records));
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.saveEffect();

    expect(changes[0][0].behavior).toBe('declarative');
    expect(changes[0][0].effects).toEqual([legacyEffect]);
    expect(changes[0][0].mechanics['homebrewEffects']).toHaveLength(1);
  });

  it('keeps secondary settings progressive by default and exposes them when advanced mode is enabled', async () => {
    const fixture = makeFixture(pack([record('moonborn', 'species')]));
    const component = fixture.componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.draft).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Configurar efeito');
    expect(fixture.nativeElement.querySelector('.effect-form__advanced').open).toBe(false);

    fixture.componentRef.setInput('advanced', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.effect-form__advanced').open).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('schemaVersion 1');
  });

  it('composes a trigger, target, precondition, modifier, duration, cost and independent stacking', () => {
    const component = makeFixture(pack([record('moonborn', 'species'), record('acrobatics', 'skills')])).componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.setEffectId('teste-de-lua');
    component.setTrigger('d20-test');
    component.addPrecondition();
    component.setPreconditionKind(0, 'ability-score-at-least');
    component.setPreconditionField(0, 'ability', 'wisdom');
    component.setPreconditionField(0, 'value', 14);
    component.setOperationField(0, 'amount', 2);
    component.setOperationField(0, 'ability', 'wisdom');
    component.setDurationKind('turns');
    component.setDurationValue(3);
    component.setCostAction('reaction');
    component.setStackingPolicy('independent');
    component.setMaxStacks(4);

    expect(component.validateDraft()).toMatchObject({ valid: true });
    expect(component.summary(component.draft!.effect)).toContain('teste de d20');
    expect(component.draft!.effect).toMatchObject({
      trigger: 'd20-test', preconditions: [{ kind: 'ability-score-at-least', target: 'self', ability: 'wisdom', value: 14 }],
      operations: [{ op: 'modifier', target: 'ability-score', ability: 'wisdom', amount: 2 }],
      duration: { kind: 'turns', value: 3 }, cost: { action: 'reaction' }, stacking: { policy: 'independent', maxStacks: 4 },
    });
  });

  it('clears a hidden ability field when a modifier changes to a non-ability target', () => {
    const component = makeFixture(pack([record('moonborn', 'species')])).componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.setTrigger('d20-test');
    component.setOperationField(0, 'target', 'test-roll');

    expect(component.operationField(0, 'ability')).toBeUndefined();
    expect(component.validateDraft()).toMatchObject({ valid: true });

    component.setOperationField(0, 'target', 'ability-score');
    expect(component.operationField(0, 'ability')).toBe('strength');
    expect(component.validateDraft()).toMatchObject({ valid: true });
  });

  it('shows contextual Portuguese diagnostics and rejects incompatible effects before saving', () => {
    const component = makeFixture(pack([record('moonborn', 'species')])).componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.setTarget('attacked-creature');

    expect(component.validateDraft().valid).toBe(false);
    expect(component.validateDraft().diagnostics.some((item) => item.message.includes('gatilho'))).toBe(true);
    component.saveEffect();
    expect(component.error).toContain('Corrija os campos');
  });

  it('offers only the current package and exact declared dependency releases for qualified references', () => {
    const own = { ...pack([record('moonborn', 'species')]), dependencies: [{ packageId: DEPENDENCY_ID, version: '1.2.0' }] };
    const dependency = { ...pack([record('arcane-bolt', 'spells')]), id: DEPENDENCY_ID, version: '1.2.0', name: 'Magias da Lua' };
    const wrongRelease = { ...dependency, version: '1.3.0', records: [record('other', 'spells')] };
    const unrelated = { ...pack([record('hidden', 'spells')]), id: 'urn:amandoka:content-pack:33333333-3333-4333-8333-333333333333' };
    const component = makeFixture(own, [dependency, wrongRelease, unrelated]).componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.setTrigger('passive');
    component.setOperationKind(0, 'progression');
    component.addOperationReference(0, 'grants');

    const labels = component.referenceOptions.map((item) => item.label).join(' ');
    expect(labels).toContain('Povo das sombras');
    expect(labels).toContain('Magias da Lua · 1.2.0');
    expect(labels).not.toContain('1.3.0');
    expect(labels).not.toContain('hidden');
  });

  it.each([
    ['modifier', 'passive'], ['proficiency', 'passive'], ['test', 'd20-test'], ['damage', 'attack'],
    ['healing', 'damage'], ['resource', 'passive'], ['recovery', 'short-rest'], ['condition', 'attack'],
    ['requirement', 'passive'], ['choice', 'passive'], ['progression', 'passive'], ['action', 'passive'],
  ] as const)('creates a typed %s operation using the %s trigger', (operation, trigger) => {
    const fixture = makeFixture(pack([record('moonborn', 'species'), record('acrobatics', 'skills')]));
    const component = fixture.componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.setTrigger(trigger);
    component.setOperationKind(0, operation);
    if (operation === 'proficiency') {
      component.setOperationReference(0, 'reference', component.referenceOptionsForOperation(0, 'reference')[0].key);
    }
    if (operation === 'choice') {
      component.addOperationReference(0, 'options');
      component.setOperationReferenceAt(0, 'options', 0, component.referenceOptions[0].key);
    }
    if (operation === 'progression') {
      component.addOperationReference(0, 'grants');
      component.setOperationReferenceAt(0, 'grants', 0, component.referenceOptions[0].key);
    }

    fixture.detectChanges();
    expect(component.validateDraft().valid, JSON.stringify(component.validateDraft().diagnostics)).toBe(true);
    expect(component.draft?.effect.operations[0].op).toBe(operation);
  });

  it('uses a skill-specific selector for skill checks and preserves exact qualified addresses', () => {
    const source = pack([record('acrobatics', 'skills')]);
    const component = makeFixture(source).componentInstance;
    component.selectedRecordId = 'acrobatics';
    component.createEffect();
    component.setTrigger('d20-test');
    component.setOperationKind(0, 'test');
    component.setOperationField(0, 'kind', 'skill-check');
    const options = component.referenceOptionsForOperation(0, 'skill');
    expect(options).toHaveLength(1);
    component.setOperationReference(0, 'skill', options[0].key);

    expect(component.validateDraft().valid).toBe(true);
    expect(component.draft?.effect.operations[0]).toMatchObject({
      op: 'test', kind: 'skill-check', skill: { packageId: PACKAGE_ID, category: 'skills', recordId: 'acrobatics', revision: 1 },
    });
  });

  it('increments the source record revision and updates internal pins, including references inside reusable effects', () => {
    const referencedEffect = createDefaultEffect('senda-lunar');
    referencedEffect.operations = [{ op: 'progression', level: 2, grants: [{
      packageId: PACKAGE_ID, category: 'species', recordId: 'moonborn', revision: 1, relation: 'grants',
    }] }];
    const target = record('moonborn', 'species');
    const consumer = { ...record('moonborn-path', 'feats', mechanics({ homebrewEffects: json([referencedEffect]) })),
      references: [{ packageId: PACKAGE_ID, category: 'species', recordId: 'moonborn', revision: 1, relation: 'requires' }] as ContentPackRecord['references'] };
    const component = makeFixture(pack([target, consumer])).componentInstance;
    component.selectedRecordId = 'moonborn';
    component.createEffect();
    component.saveEffect();

    expect(component.pack.records[0].revision).toBe(2);
    expect(component.pack.records[1].revision).toBe(2);
    expect(component.pack.records[1].references[0].revision).toBe(2);
    expect((component.pack.records[1].mechanics['homebrewEffects'] as unknown as ContentPackEffectDsl[])[0].operations[0])
      .toMatchObject({ grants: [{ recordId: 'moonborn', revision: 2 }] });
  });

  it('copies a reusable effect to another record with a unique identity and preserves its declaration', () => {
    const source = record('moonborn', 'species', mechanics({ homebrewEffects: json([createDefaultEffect('manto-lunar')]) }));
    const destination = record('moonborn-path', 'feats');
    const component = makeFixture(pack([source, destination])).componentInstance;
    component.selectedRecordId = 'moonborn-path';
    component.reuseChoice = 'moonborn::0';
    component.reuseSelectedEffect();

    expect(component.draft?.recordId).toBe('moonborn-path');
    expect(component.draft?.effect.id).toBe('manto-lunar-copia');
    expect(component.draft?.effect.operations).toEqual((source.mechanics['homebrewEffects'] as unknown as ContentPackEffectDsl[])[0].operations);
    component.saveEffect();
    expect(component.pack.records[1].mechanics['homebrewEffects']).toHaveLength(1);
    expect(component.pack.records[0].mechanics['homebrewEffects']).toEqual(source.mechanics['homebrewEffects']);
  });

  it('edits, duplicates and removes effects without changing other mechanics or legacy effects', () => {
    const saved = createDefaultEffect('manto-lunar');
    const source = { ...record('moonborn', 'species', mechanics({ speed: 30, homebrewEffects: json([saved]) })),
      effects: [{ op: 'modifier', target: 'speed', amount: 5 }] as ContentPackRecord['effects'] };
    const component = makeFixture(pack([source])).componentInstance;
    component.selectedRecordId = 'moonborn';
    const entry = component.effectEntries[0];
    component.editEffect(entry);
    component.setEffectId('manto-lunar-revisado');
    component.saveEffect();
    expect(component.pack.records[0].mechanics).toMatchObject({ speed: 30, homebrewEffects: [{ id: 'manto-lunar-revisado' }] });
    expect(component.pack.records[0].effects).toEqual(source.effects);
    component.duplicateEffect(component.effectEntries[0]);
    expect(component.draft?.effect.id).toBe('manto-lunar-revisado-copia');
    component.saveEffect();
    component.removeEffect(0);
    expect(component.pack.records[0].mechanics['homebrewEffects']).toHaveLength(1);
    expect(component.pack.records[0].effects).toEqual(source.effects);
  });

  it('preserves invalid imported declarations and reports their exact DSL diagnostics', () => {
    const invalid = { ...createDefaultEffect('broken'), trigger: 'unknown-trigger' };
    const value = pack([record('moonborn', 'species', mechanics({ homebrewEffects: json([invalid]) }))]);
    const diagnostics = inspectHomebrewEffects(value);
    const component = makeFixture(value).componentInstance;
    component.selectedRecordId = 'moonborn';

    expect(diagnostics.some((item) => item.recordId === 'moonborn' && item.path.endsWith('.trigger'))).toBe(true);
    expect(component.effectEntries[0].effect).toBeUndefined();
    expect(component.effectEntries[0].diagnostics[0].message).toContain('Gatilho');
    expect(component.pack.records[0].mechanics['homebrewEffects']).toEqual([invalid]);
  });

  it('summarizes qualified references and keeps the v1 source, version and DSL identity separate', () => {
    const source = pack([record('moonborn', 'species'), record('lunar-path', 'feats')]);
    const effect = createDefaultEffect('senda-lunar');
    effect.operations = [{ op: 'progression', level: 2, grants: [{
      packageId: source.id, category: 'species', recordId: 'moonborn', revision: 1, relation: 'grants',
    }] }];
    const withEffect = { ...source.records[1], mechanics: mechanics({ homebrewEffects: json([effect]) }) };
    const packWithEffect = { ...source, records: [source.records[0], withEffect] };
    const component = makeFixture(packWithEffect).componentInstance;
    component.selectedRecordId = 'lunar-path';

    expect(validateContentPackEffectDsl(effect).valid).toBe(true);
    expect(component.effectEntries[0].summary).toContain('concessão');
    expect(component.effectReferenceDescriptions(effect)[0]).toContain('Este pacote / Povo das sombras');
    expect(effect).toMatchObject({ format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'senda-lunar' });
  });
});

function makeFixture(value: ContentPack, referencePacks: ContentPack[] = []) {
  const fixture = TestBed.createComponent(EffectEditorComponent);
  fixture.componentRef.setInput('pack', value);
  fixture.componentRef.setInput('referencePacks', referencePacks);
  fixture.componentInstance.recordsChange.subscribe((records) => {
    fixture.componentRef.setInput('pack', { ...fixture.componentInstance.pack, records });
    fixture.detectChanges();
  });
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

function record(
  id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics'] = {},
): ContentPackRecord {
  return { id, category, revision: 1, name: id === 'moonborn' ? 'Povo das sombras' : id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}

function json(value: unknown): SafeJsonValue { return JSON.parse(JSON.stringify(value)) as SafeJsonValue; }
function mechanics(value: Record<string, unknown>): SafeJsonObject { return json(value) as SafeJsonObject; }
