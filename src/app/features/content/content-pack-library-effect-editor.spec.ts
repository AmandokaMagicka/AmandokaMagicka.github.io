import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ContentPackRecord, SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';
import { createDefaultEffect } from './effect-editor.component';
import { ContentPackLibraryPage } from './content-pack-library-page';
import { EditableContentPack } from '../../core/content/local-content-pack.service';
import { LocalContentPackService } from '../../core/content/local-content-pack.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';

const PACKAGE_ID = 'urn:amandoka:content-pack:55555555-5555-4555-8555-555555555555';

describe('ContentPackLibraryPage effect editor integration', () => {
  let fixture: ComponentFixture<ContentPackLibraryPage>;
  let service: { validateCalls: number; exportCalls: number };

  beforeEach(async () => {
    service = { validateCalls: 0, exportCalls: 0 };
    await TestBed.configureTestingModule({
      imports: [ContentPackLibraryPage],
      providers: [
        { provide: LocalAccountService, useValue: { experienceMode: 'standard', activeNickname: 'Teste' } },
        { provide: LocalContentPackService, useValue: {
          load: () => ({ status: 'ready', packages: [] }),
          validate: async () => { service.validateCalls += 1; return {}; },
          exportJson: () => { service.exportCalls += 1; return '{}'; },
        } },
        { provide: CatalogDataService, useValue: {} },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ContentPackLibraryPage);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('hides the dedicated effect array from generic mechanics controls and preserves it when a record is edited', () => {
    const component = fixture.componentInstance;
    const originalEffect = createDefaultEffect('manto-lunar');
    component.editor = draft([
      record('moonborn', 'species', mechanics({ speed: 30, homebrewEffects: json([originalEffect]) })),
    ]);

    const projection = component.recordEditorPack;
    expect(projection.records[0].mechanics).toEqual({ speed: 30 });
    component.onRecordsChange([{ ...projection.records[0], mechanics: mechanics({ speed: 35 }) }]);

    expect(component.editor!.records[0].mechanics).toEqual({ speed: 35, homebrewEffects: json([originalEffect]) });
    expect(component.dirty).toBe(true);
  });

  it('retains imported effect declarations and accepts typed editor updates without rewriting other record mechanics', () => {
    const component = fixture.componentInstance;
    component.editor = draft([record('moonborn', 'species', mechanics({ speed: 30 }))]);
    const effect = createDefaultEffect('manto-lunar');
    const imported = record('lunar-path', 'feats', mechanics({ notes: { source: 'caderno' }, homebrewEffects: json([effect]) }));
    component.onRecordsChange([...component.recordEditorPack.records, imported]);
    expect(component.editor!.records[1].mechanics).toEqual(imported.mechanics);

    const updatedEffect = { ...effect, id: 'manto-lunar-revisado' };
    component.onEffectRecordsChange([{ ...component.editor!.records[1], mechanics: mechanics({
      notes: { source: 'caderno' }, homebrewEffects: json([updatedEffect]),
    }) }]);
    expect(component.editor!.records[0].id).toBe('lunar-path');
    expect(component.editor!.records[0].mechanics).toEqual({ notes: { source: 'caderno' }, homebrewEffects: json([updatedEffect]) });
  });

  it('blocks package validation, save and export while any nested DSL declaration is invalid', async () => {
    const component = fixture.componentInstance;
    const invalid = { ...createDefaultEffect('quebrado'), trigger: 'gatilho-invalido' };
    component.editor = draft([record('moonborn', 'species', mechanics({ homebrewEffects: json([invalid]) }))]);
    component.authorsText = 'Teste';
    component.dirty = true;

    await component.validatePackage();
    expect(component.error).toContain('efeitos DSL inválidos');
    await component.savePackage();
    expect(component.error).toContain('não foi salvo');
    component.exportPackage(component.editor);
    expect(component.error).toContain('não foi exportado');
    expect(component.effectDiagnostics.length).toBeGreaterThan(0);
    expect(service.validateCalls).toBe(0);
    expect(service.exportCalls).toBe(0);
  });
});

function draft(records: ContentPackRecord[]): EditableContentPack {
  return {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: PACKAGE_ID,
    version: '1.0.0', name: 'Pacote de teste', authors: ['Teste'],
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies: [], records,
  } as EditableContentPack;
}

function record(id: string, category: ContentPackRecord['category'], mechanicsValue: SafeJsonObject = {}): ContentPackRecord {
  return { id, category, revision: 1, name: id, mechanics: mechanicsValue, references: [], behavior: 'descriptive', effects: [] };
}

function json(value: unknown): SafeJsonValue { return JSON.parse(JSON.stringify(value)) as SafeJsonValue; }
function mechanics(value: Record<string, unknown>): SafeJsonObject { return json(value) as SafeJsonObject; }
