import { TestBed } from '@angular/core/testing';
import { CharacterMiniatureAppearance } from '../../../../engine/characters/miniature-appearance';
import { MINIATURE_CANVAS_SIZE, MiniatureCatalog, MiniatureCatalogComponent } from '../../../../engine/characters/miniature-catalog';
import { MiniatureCompositionComponent } from '../miniature-composition/miniature-composition';
import { MiniatureImageProcessorService } from '../../../core/characters/miniature-image-processor.service';
import { TacticalMiniatureTokenComponent } from './tactical-miniature-token';

const body: MiniatureCatalogComponent = {
  id: 'body.token-test', name: 'Corpo de teste', category: 'body',
  asset: { path: 'assets/miniatures/components/body/token-test.png', format: 'png', transparency: 'alpha' },
  order: 10, availability: 'available', artworkStatus: 'available',
  dimensions: { width: MINIATURE_CANVAS_SIZE, height: MINIATURE_CANVAS_SIZE }, position: { x: 0, y: 0 },
  anchors: { neck: { x: 0.5, y: 0.2 } }, compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
};
const equipment: MiniatureCatalogComponent = {
  ...body, id: 'visual.armor.token-test', name: 'Armadura de teste', category: 'armor', order: 40,
  asset: { path: 'assets/miniatures/components/armor/token-test.png', format: 'png', transparency: 'alpha' },
  compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['body.token-test'] },
};
const catalog: MiniatureCatalog = {
  formatVersion: 1, coordinateSystem: { canvasWidth: MINIATURE_CANVAS_SIZE, canvasHeight: MINIATURE_CANVAS_SIZE,
    unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['neck'], availableImagePaths: [body.asset.path, equipment.asset.path],
  bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
  categories: { body: [body], 'skin-tone': [], face: [], eyes: [], eyebrows: [], nose: [], mouth: [], hair: [], beard: [], 'species-trait': [], clothing: [],
    armor: [equipment], weapon: [], shield: [], accessory: [], makeup: [] }, incompatibilities: [],
};
const appearance: CharacterMiniatureAppearance = { formatVersion: 1, bodyTypeId: 'humanoid-standard', layers: [
  { id: 'layer.body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
  { id: 'layer.armor', component: 'armor', asset: { id: equipment.id, ...equipment.asset }, order: 40 },
] };

describe('TacticalMiniatureTokenComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [TacticalMiniatureTokenComponent],
    providers: [{ provide: MiniatureImageProcessorService, useValue: { colorize: vi.fn() } }] }));
  afterEach(() => TestBed.resetTestingModule());

  function createToken(size: 'Tiny' | 'Medium' | 'Large' = 'Medium', selected = true) {
    const fixture = TestBed.createComponent(TacticalMiniatureTokenComponent);
    fixture.componentRef.setInput('name', 'Lyra');
    fixture.componentRef.setInput('appearance', appearance);
    fixture.componentRef.setInput('catalog', catalog);
    fixture.componentRef.setInput('speciesId', 'species.human');
    fixture.componentRef.setInput('bodyTypeId', 'humanoid-standard');
    fixture.componentRef.setInput('size', size);
    fixture.componentRef.setInput('position', { column: 3, row: 2 });
    fixture.componentRef.setInput('cellSizePx', 64);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('states', [{ id: 'prone', label: 'Caída' }]);
    fixture.detectChanges();
    return fixture;
  }

  it('renders existing composed body and equipment layers inside the reduced, proportional cell footprint', () => {
    const fixture = createToken('Large');
    const token = fixture.nativeElement.querySelector('.tactical-token') as HTMLElement;
    const composition = fixture.nativeElement.querySelector('.miniature-composition') as HTMLElement;
    const layerImages = fixture.nativeElement.querySelectorAll('.miniature-layer');
    expect(token.style.width).toBe('128px');
    expect(token.style.height).toBe('128px');
    expect(composition.style.aspectRatio).toBe('1024 / 1024');
    expect(layerImages).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.pending-art')).toBeNull();
  });

  it('exposes selection and visual state indicators without changing appearance data', () => {
    const original = structuredClone(appearance);
    const fixture = createToken();
    expect(fixture.nativeElement.querySelector('.tactical-token').classList.contains('selected')).toBe(true);
    expect(fixture.nativeElement.querySelector('.selection-marker')?.textContent).toContain('Selecionado');
    expect(fixture.nativeElement.querySelector('.state-markers [data-state="prone"]')?.textContent).toContain('Caída');
    expect(fixture.nativeElement.querySelector('.tactical-token').getAttribute('aria-label')).toContain('Tamanho Medium');
    expect(appearance).toEqual(original);
  });

  it('marks pending body art without adding a substitute image', () => {
    const pendingCatalog = { ...catalog, categories: { ...catalog.categories, body: [{ ...body, artworkStatus: 'pending' as const }] },
      availableImagePaths: [equipment.asset.path] };
    const fixture = TestBed.createComponent(TacticalMiniatureTokenComponent);
    for (const [key, value] of Object.entries({ name: 'Tiny sprite', appearance, catalog: pendingCatalog,
      speciesId: 'species.fairy', bodyTypeId: 'humanoid-standard', size: 'Tiny' as const })) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pending-art')?.textContent).toContain('Arte pendente');
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(0);
    expect(fixture.componentInstance.placement.widthPx).toBe(32);
  });
});
