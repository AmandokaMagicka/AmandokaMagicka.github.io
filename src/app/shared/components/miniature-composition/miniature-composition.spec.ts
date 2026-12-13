import { TestBed } from '@angular/core/testing';
import { CharacterMiniatureAppearance, MINIATURE_COMPONENT_TYPES } from '../../../../engine/characters/miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent } from '../../../../engine/characters/miniature-catalog';
import { MiniatureImageProcessorService } from '../../../core/characters/miniature-image-processor.service';
import { MiniatureCompositionComponent } from './miniature-composition';

const categories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, []])) as unknown as MiniatureCatalog['categories'];
const body: MiniatureCatalogComponent = {
  id: 'body.fixture', name: 'Corpo de teste', category: 'body',
  asset: { path: 'assets/miniatures/components/body/fixture-body.png', format: 'png', transparency: 'alpha' }, order: 10,
  availability: 'available', artworkStatus: 'available', dimensions: { width: 2, height: 2 }, position: { x: 0, y: 0 },
  anchors: { eyes: { x: 0.5, y: 0.5 } }, compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
};
const hair: MiniatureCatalogComponent = {
  id: 'hair.fixture', name: 'Cabelo de teste', category: 'hair',
  asset: { path: 'assets/miniatures/components/hair/fixture-overlay.png', format: 'png', transparency: 'alpha' }, order: 50,
  availability: 'available', artworkStatus: 'available', dimensions: { width: 2, height: 2 }, position: { x: 0, y: 0 },
  anchors: { eyes: { x: 0.5, y: 0.5 } }, compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['body.fixture'] },
  colorSlots: { hair: '#00ffff' },
};
const catalog: MiniatureCatalog = {
  formatVersion: 1,
  coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['eyes'], availableImagePaths: [body.asset.path, hair.asset.path],
  bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
  categories: { ...categories, body: [body], hair: [hair] }, incompatibilities: [],
};
const appearance: CharacterMiniatureAppearance = {
  formatVersion: 1,
  layers: [
    { id: 'layer:body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
    { id: 'layer:hair', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 50, colors: { hair: '#c5c3cc' } },
  ],
};

describe('MiniatureCompositionComponent', () => {
  let processor: { colorize: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    processor = { colorize: vi.fn().mockResolvedValue('data:image/png;base64,colorized-fixture') };
    TestBed.configureTestingModule({
      imports: [MiniatureCompositionComponent],
      providers: [{ provide: MiniatureImageProcessorService, useValue: processor }],
    });
  });
  afterEach(() => TestBed.resetTestingModule());

  function createFixture(config = appearance, miniatureCatalog = catalog) {
    const fixture = TestBed.createComponent(MiniatureCompositionComponent);
    fixture.componentRef.setInput('appearance', config);
    fixture.componentRef.setInput('catalog', miniatureCatalog);
    fixture.componentRef.setInput('speciesId', 'species.human');
    fixture.componentRef.setInput('bodyTypeId', 'humanoid-standard');
    fixture.detectChanges();
    return fixture;
  }

  it('renders transparent PNG layers in stacking order and applies per-slot colors', async () => {
    const fixture = createFixture();
    await fixture.whenStable();
    fixture.detectChanges();
    const stage = fixture.nativeElement.querySelector('.miniature-composition') as HTMLElement;
    const images = [...fixture.nativeElement.querySelectorAll('img.miniature-layer')] as HTMLImageElement[];
    expect(stage.getAttribute('role')).toBe('img');
    expect(stage.style.aspectRatio).toBe('1024 / 1024');
    expect(images.map((image) => image.getAttribute('src'))).toEqual([body.asset.path, 'data:image/png;base64,colorized-fixture']);
    expect(images.map((image) => image.style.zIndex)).toEqual(['10', '50']);
    expect(images.every((image) => image.alt === '' && image.draggable === false)).toBe(true);
    expect(processor.colorize).toHaveBeenCalledWith(hair.asset.path, { hair: '#00ffff' }, { hair: '#c5c3cc' }, {}, undefined, undefined);
  });

  it('adds the portrait stage only when explicitly requested and keeps the character layers intact', () => {
    const fixture = createFixture();
    const stage = fixture.nativeElement.querySelector('.miniature-composition') as HTMLElement;
    expect(stage.classList.contains('miniature-composition--portrait-stage')).toBe(false);
    fixture.componentRef.setInput('portraitStage', true);
    fixture.detectChanges();
    expect(stage.classList.contains('miniature-composition--portrait-stage')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(2);
    expect(fixture.componentInstance.composition.layers.map((layer) => layer.componentId)).toEqual([body.id, hair.id]);
  });

  it('rebuilds the layer stack when character appearance changes', async () => {
    const fixture = createFixture();
    const updated: CharacterMiniatureAppearance = { formatVersion: 1, layers: [appearance.layers[0]] };
    fixture.componentRef.setInput('appearance', updated);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(1);
    expect(fixture.componentInstance.composition.layers.map((layer) => layer.componentId)).toEqual([body.id]);
  });

  it('isolates a layer and displays its alpha and bounds only in diagnostic mode', () => {
    const fixture = createFixture();
    fixture.componentRef.setInput('debug', true);
    fixture.componentRef.setInput('debugLayer', 'layer:hair');
    fixture.componentRef.setInput('debugMask', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.debug-anchor')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('.debug-bounds')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('img.debug-mask')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.debug-bounds').textContent).toContain('hair');
    fixture.componentRef.setInput('debug', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.debug-anchor, .debug-bounds, img.debug-mask')).toHaveLength(0);
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(2);
  });

  it('keeps pending art out of the image stack and exposes an accessible status', () => {
    const pendingCatalog: MiniatureCatalog = { ...catalog,
      categories: { ...catalog.categories, hair: [{ ...hair, artworkStatus: 'pending' }] },
      availableImagePaths: [body.asset.path],
    };
    const fixture = createFixture(appearance, pendingCatalog);
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('pendente');
  });

  it('hides broken or incorrectly sized assets without replacing them with generic artwork', () => {
    const fixture = createFixture();
    const layer = fixture.componentInstance.composition.layers[0];
    fixture.componentInstance.verifyImageDimensions(layer, { target: { naturalWidth: 1, naturalHeight: 1 } } as unknown as Event);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('img.miniature-layer')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('dimensões');
    expect(fixture.nativeElement.querySelector('img[alt=""]')).not.toBeNull();
  });
});
