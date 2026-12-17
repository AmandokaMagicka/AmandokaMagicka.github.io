import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CharacterService } from '../../core/characters/character.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { CharacterLibraryPage } from './character-library-page';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { CharacterRecord } from '../../../engine/characters/character';
import { By } from '@angular/platform-browser';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { MiniatureAppearanceEditorComponent } from './miniature-appearance-editor';

const sampleCharacter = {
  id: 'character-preview', name: 'Mira', status: 'complete', experience: 0, species: { id: 'species.human', category: 'species' },
  classProgression: [], selectedSkills: [], proficiencies: [], feats: [], languages: [], conditions: { creatureId: 'character-preview' },
  inventory: [], equipment: {}, spells: [], resources: [], narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', notes: '' },
  miniatureAppearance: { formatVersion: 1, layers: [] }, catalogSnapshot: { formatVersion: 1, sourceVersion: 'test' },
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
} as unknown as CharacterRecord;

function emptyMiniatureCatalog() {
  return { formatVersion: 1 as const,
    coordinateSystem: { canvasWidth: 1024 as const, canvasHeight: 1024 as const, unit: 'px' as const, anchorUnit: 'normalized' as const, origin: 'top-left' as const },
    standardAnchors: ['neck'], availableImagePaths: [], bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
    categories: { body: [], 'skin-tone': [], face: [], eyes: [], eyebrows: [], nose: [], mouth: [], hair: [], beard: [], 'species-trait': [], clothing: [], armor: [], weapon: [], shield: [], accessory: [], makeup: [] },
    incompatibilities: [] };
}

describe('CharacterLibraryPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders the loaded library without requiring a user interaction', async () => {
    TestBed.configureTestingModule({
      imports: [CharacterLibraryPage],
      providers: [
        provideRouter([]),
        { provide: CharacterService, useValue: { list: vi.fn().mockResolvedValue([]), update: vi.fn() } },
        { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockResolvedValue({ formatVersion: 1,
          coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
          standardAnchors: ['neck'], availableImagePaths: [], bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
          categories: { body: [], 'skin-tone': [], face: [], eyes: [], eyebrows: [], nose: [], mouth: [], hair: [], beard: [], 'species-trait': [], clothing: [], armor: [], weapon: [], shield: [], accessory: [], makeup: [] },
          incompatibilities: [] }) } },
        { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ catalogs: new Map(), locale: { locale: 'pt-BR', translations: {} } }) } },
      ],
    });
    const fixture = TestBed.createComponent(CharacterLibraryPage);
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.querySelector('.library-empty')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('O perfil completo não é necessário');
    expect(fixture.nativeElement.querySelector('.library-empty-actions a')?.getAttribute('href')).toBe('/personagens/criar');
    expect(fixture.nativeElement.querySelector('app-contextual-guidance')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Carregando personagens');
  });

  it('opens the appearance editor and cancelling leaves the persisted record untouched', async () => {
    const update = vi.fn();
    const characterService = { list: vi.fn().mockResolvedValue([sampleCharacter]), update };
    TestBed.configureTestingModule({ imports: [CharacterLibraryPage], providers: [
      provideRouter([]), { provide: CharacterService, useValue: characterService },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockResolvedValue(emptyMiniatureCatalog()) } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ catalogs: new Map(), locale: { locale: 'pt-BR', translations: {} } }) } },
    ] });
    const fixture = TestBed.createComponent(CharacterLibraryPage);
    fixture.detectChanges(); await new Promise((resolve) => setTimeout(resolve, 0)); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Editar personagem');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('PNG sem moldura');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('PNG com moldura');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.appearance-action')?.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-miniature-appearance-editor')).not.toBeNull();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.cancel-button')?.click();
    fixture.detectChanges();
    expect(update).not.toHaveBeenCalled();
    expect(sampleCharacter.miniatureAppearance).toEqual({ formatVersion: 1, layers: [] });
    expect(fixture.nativeElement.querySelector('app-miniature-appearance-editor')).toBeNull();
  });

  it('saves only the visual appearance through CharacterService', async () => {
    const update = vi.fn().mockImplementation(async (id: string, changes: Partial<CharacterRecord>) => ({ ...sampleCharacter, ...changes, id }));
    const catalog = emptyMiniatureCatalog() as MiniatureCatalog;
    catalog.categories.body.push({
      id: 'visual.body.base', name: 'Corpo-base', category: 'body',
      asset: { path: 'assets/miniatures/components/body/base.png', format: 'png', transparency: 'alpha' },
      order: 10, availability: 'available', artworkStatus: 'available',
      dimensions: { width: 1024, height: 1024 }, position: { x: 0, y: 0 }, anchors: { neck: { x: 0.5, y: 0.25 } },
      compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
    });
    catalog.availableImagePaths.push('assets/miniatures/components/body/base.png');
    TestBed.configureTestingModule({ imports: [CharacterLibraryPage], providers: [
      provideRouter([]), { provide: CharacterService, useValue: { list: vi.fn().mockResolvedValue([sampleCharacter]), update } },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockResolvedValue(catalog) } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ catalogs: new Map(), locale: { locale: 'pt-BR', translations: {} } }) } },
    ] });
    const fixture = TestBed.createComponent(CharacterLibraryPage);
    fixture.detectChanges(); await new Promise((resolve) => setTimeout(resolve, 0)); fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.appearance-action')?.click();
    await fixture.whenStable(); fixture.detectChanges();
    const editor = fixture.debugElement.query(By.directive(MiniatureAppearanceEditorComponent)).componentInstance as MiniatureAppearanceEditorComponent;
    expect(editor.visibleComponents.map((item) => item.id)).toContain('visual.body.base');
    expect(editor.compatibleIds.has('visual.body.base')).toBe(true);
    editor.selectComponent(editor.visibleComponents[0]);
    fixture.detectChanges();
    expect(editor.appearance.layers.map((layer) => layer.asset.id)).toContain('visual.body.base');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.save-button')?.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(update).toHaveBeenCalledWith('character-preview', { miniatureAppearance: expect.objectContaining({ bodyTypeId: 'humanoid-standard',
      layers: expect.arrayContaining([expect.objectContaining({ asset: expect.objectContaining({ id: 'visual.body.base' }) })]) }) });
    expect(fixture.nativeElement.querySelector('app-miniature-appearance-editor')).toBeNull();
    const details = fixture.nativeElement.querySelector('.character-details') as HTMLDetailsElement;
    expect(fixture.nativeElement.querySelector('app-miniature-composition')).toBeNull();
    details.open = true; details.dispatchEvent(new Event('toggle')); fixture.detectChanges();
    const composition = fixture.debugElement.query(By.directive(MiniatureCompositionComponent)).componentInstance as MiniatureCompositionComponent;
    expect(composition.appearance.layers.map((layer) => layer.asset.id)).toContain('visual.body.base');
  });

  it('shows the compositor, pending-art status, and editor access for legacy characters', async () => {
    const legacyCharacter = { ...sampleCharacter, miniatureAppearance: undefined } as CharacterRecord;
    TestBed.configureTestingModule({ imports: [CharacterLibraryPage], providers: [
      provideRouter([]), { provide: CharacterService, useValue: { list: vi.fn().mockResolvedValue([legacyCharacter]), update: vi.fn() } },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockResolvedValue(emptyMiniatureCatalog()) } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ catalogs: new Map(), locale: { locale: 'pt-BR', translations: {} } }) } },
    ] });
    const fixture = TestBed.createComponent(CharacterLibraryPage);
    fixture.detectChanges(); await new Promise((resolve) => setTimeout(resolve, 0)); fixture.detectChanges();
    const details = fixture.nativeElement.querySelector('.character-details') as HTMLDetailsElement;
    expect(fixture.nativeElement.querySelector('app-miniature-composition')).toBeNull();
    details.open = true; details.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-miniature-composition')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.sheet-miniature-status')?.textContent).toContain('Arte da miniatura pendente');
    expect(fixture.nativeElement.querySelector('.sheet-miniature-heading .text-action')?.textContent).toContain('Editar aparência');
    const composition = fixture.debugElement.query(By.directive(MiniatureCompositionComponent)).componentInstance as MiniatureCompositionComponent;
    expect(composition.appearance.bodyTypeId).toBe('humanoid-standard');
  });

  it('projects equipped mechanical items through the shared visual equipment rules without mutating the record', async () => {
    const catalog = emptyMiniatureCatalog() as MiniatureCatalog;
    catalog.categories.weapon.push({
      id: 'visual.weapon.short', name: 'Espada curta', category: 'weapon',
      asset: { path: 'assets/miniatures/components/weapon/short.png', format: 'png', transparency: 'alpha' },
      order: 100, availability: 'available', artworkStatus: 'available',
      dimensions: { width: 1024, height: 1024 }, position: { x: 0, y: 0 }, anchors: { neck: { x: 0.5, y: 0.25 } },
      compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
      equipmentRefs: [{ category: 'weapons', id: 'weapons.shortsword' }],
    });
    const equippedCharacter = { ...sampleCharacter, equipment: { mainHand: { id: 'weapons.shortsword', category: 'weapons' } } } as CharacterRecord;
    TestBed.configureTestingModule({ imports: [CharacterLibraryPage], providers: [
      provideRouter([]), { provide: CharacterService, useValue: { list: vi.fn().mockResolvedValue([equippedCharacter]), update: vi.fn() } },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockResolvedValue(catalog) } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ catalogs: new Map(), locale: { locale: 'pt-BR', translations: {} } }) } },
    ] });
    const fixture = TestBed.createComponent(CharacterLibraryPage);
    fixture.detectChanges(); await new Promise((resolve) => setTimeout(resolve, 0)); fixture.detectChanges();
    const appearance = fixture.componentInstance.miniatureAppearanceFor(equippedCharacter);

    expect(appearance.layers.map((layer) => layer.asset.id)).toContain('visual.weapon.short');
    expect(equippedCharacter.equipment.mainHand).toEqual({ id: 'weapons.shortsword', category: 'weapons' });
    expect(equippedCharacter.miniatureAppearance).toEqual(sampleCharacter.miniatureAppearance);
  });
});
