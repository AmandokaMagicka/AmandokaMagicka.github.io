import { TestBed } from '@angular/core/testing';
import { CharacterRecord } from '../../../engine/characters/character';
import { MINIATURE_COMPONENT_TYPES, CharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MINIATURE_CATALOG_FORMAT_VERSION, MINIATURE_CANVAS_SIZE, MiniatureCatalog, MiniatureCatalogComponent } from '../../../engine/characters/miniature-catalog';
import { MiniatureImageProcessorService } from '../../core/characters/miniature-image-processor.service';
import { MiniatureAppearanceEditorComponent } from './miniature-appearance-editor';

const emptyCategories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, [] as MiniatureCatalogComponent[]])) as MiniatureCatalog['categories'];
const compatibility: MiniatureCatalogComponent['compatibility'] = { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] };

function visualComponent(id: string, category: MiniatureCatalogComponent['category'], options: {
  artworkStatus?: 'available' | 'pending'; colorSlots?: Record<string, string>; colorVariants?: MiniatureCatalogComponent['colorVariants'];
  colorSlotModes?: MiniatureCatalogComponent['colorSlotModes'];
} = {}): MiniatureCatalogComponent {
  return { id, name: id, category,
    asset: { path: `assets/miniatures/components/${category}/${id.split('.').at(-1)}.png`, format: 'png', transparency: 'alpha' },
    order: (MINIATURE_COMPONENT_TYPES.indexOf(category) + 1) * 10, availability: 'available', artworkStatus: options.artworkStatus ?? 'available',
    dimensions: { width: MINIATURE_CANVAS_SIZE, height: MINIATURE_CANVAS_SIZE }, position: { x: 0, y: 0 }, anchors: { neck: { x: .5, y: .23 } },
    compatibility, ...(options.colorSlots ? { colorSlots: options.colorSlots } : {}), ...(options.colorSlotModes ? { colorSlotModes: options.colorSlotModes } : {}),
    ...(options.colorVariants ? { colorVariants: options.colorVariants } : {}) };
}

const body = { ...visualComponent('body.standard', 'body', { colorSlots: { skin: '#ffb46f' }, colorSlotModes: { skin: 'shaded-skin' },
  colorVariants: [{ id: 'skin.warm', name: 'Quente', colors: { skin: '#b9875c' } }] }), order: 8 };
const feminineBody = { ...body, id: 'body.feminine', name: 'Base corporal feminina', order: 9,
  asset: { ...body.asset, path: 'assets/miniatures/components/body/feminine.png' } };
const skin = visualComponent('skin.base', 'skin-tone', { colorSlots: { skin: '#ff00ff' },
  colorVariants: [{ id: 'skin.warm', name: 'Quente', colors: { skin: '#b9875c' } }, { id: 'skin.cool', name: 'Fria', colors: { skin: '#c8a9a0' } }] });
const eyes = visualComponent('eyes.angular', 'eyes', { colorSlots: { iris: '#d99534' }, colorSlotModes: { iris: 'shaded-iris' },
  colorVariants: [{ id: 'iris.blue', name: 'Azul', colors: { iris: '#4b9bd3' } }] });
const eyeliner = visualComponent('makeup.eyeliner', 'makeup', { colorSlots: { liner: '#201c23' },
  colorVariants: [{ id: 'liner.black', name: 'Preto', colors: { liner: '#201c23' } }, { id: 'liner.blue', name: 'Azul', colors: { liner: '#5387bc' } }] });
const hair = visualComponent('hair.short', 'hair', { colorSlots: { hair: '#00ffff' },
  colorVariants: [{ id: 'hair.silver', name: 'Prateado', colors: { hair: '#c5c3cc' } }] });
const pendingClothes = visualComponent('clothing.travelers', 'clothing', { artworkStatus: 'pending' });
const catalog: MiniatureCatalog = {
  formatVersion: MINIATURE_CATALOG_FORMAT_VERSION,
  coordinateSystem: { canvasWidth: MINIATURE_CANVAS_SIZE, canvasHeight: MINIATURE_CANVAS_SIZE, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['neck'], availableImagePaths: [body.asset.path, feminineBody.asset.path, skin.asset.path, hair.asset.path],
  bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
  categories: { ...emptyCategories, body: [body, feminineBody], 'skin-tone': [skin], eyes: [eyes], makeup: [eyeliner], hair: [hair], clothing: [pendingClothes] }, incompatibilities: [],
};
const originalAppearance: CharacterMiniatureAppearance = { formatVersion: 1, layers: [
  { id: 'layer:body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
  { id: 'layer:skin', component: 'skin-tone', asset: { id: skin.id, ...skin.asset }, order: 20 },
] };
const character = { id: 'character-1', name: 'Mira', status: 'complete', species: { id: 'species.human', category: 'species' },
  equipment: {}, miniatureAppearance: originalAppearance } as CharacterRecord;

describe('MiniatureAppearanceEditorComponent', () => {
  it('automatically opens facial categories in portrait and centers their card thumbnails', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    for (const category of ['face', 'eyes', 'eyebrows', 'nose', 'mouth', 'makeup', 'hair', 'beard'] as const) {
      editor.selectCategory(category);
      expect(editor.portrait).toBe(true);
    }
    expect(editor.thumbnailTransformOrigin('eyes')).toBe('50% 5.00%');
    expect(editor.thumbnailTransformOrigin('hair')).not.toBe(editor.thumbnailTransformOrigin('mouth'));
    editor.selectCategory('body');
    expect(editor.portrait).toBe(false);
  });

  let colorize: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    colorize = vi.fn().mockResolvedValue('data:image/png;base64,test');
    TestBed.configureTestingModule({ imports: [MiniatureAppearanceEditorComponent], providers: [
      { provide: MiniatureImageProcessorService, useValue: { colorize } },
    ] });
  });
  afterEach(() => TestBed.resetTestingModule());

  function createEditor() {
    const fixture = TestBed.createComponent(MiniatureAppearanceEditorComponent);
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('catalog', catalog);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the full-body preview, compact categories, and a clear empty state for pending art', () => {
    const fixture = createEditor();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-miniature-composition')).not.toBeNull();
    const labels = [...element.querySelectorAll('.category-tab')].map((button) => button.textContent?.trim());
    expect(labels).toContain('Cabeças');
    for (const label of ['Pele', 'Olhos', 'Sobrancelhas', 'Nariz', 'Boca', 'Cabelo']) expect(labels).toContain(label);
    expect(element.querySelector('.preview-pending')).toBeNull();
    [...element.querySelectorAll<HTMLButtonElement>('.category-tab')].find((button) => button.textContent?.includes('Roupas'))?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.visibleComponents.map((item) => item.id)).not.toContain(pendingClothes.id);
    expect(element.querySelectorAll('.component-option')).toHaveLength(0);
    expect(element.querySelector('.empty-category')?.textContent).toContain('aguardam disponibilidade ou arte');
    expect(element.querySelectorAll('.component-option img')).toHaveLength(0);
  });

  it('exposes skin and facial layers as categories and hides unsupported perspective buttons', () => {
    const fixture = createEditor();
    const element = fixture.nativeElement as HTMLElement;
    const tabs = [...element.querySelectorAll<HTMLButtonElement>('.category-tab')].map((button) => button.textContent?.trim());
    for (const label of ['Pele', 'Olhos', 'Sobrancelhas', 'Nariz', 'Boca']) expect(tabs).toContain(label);
    expect(tabs).toContain('Maquiagem');
    [...element.querySelectorAll<HTMLButtonElement>('.category-tab')].find((button) => button.textContent?.includes('Pele'))?.click();
    fixture.detectChanges();
    expect(element.querySelector('.category-content h3')?.textContent).toContain('Tom e recoloração da pele');
    expect(element.querySelectorAll('.skin-palette')).toHaveLength(1);
    expect(element.querySelectorAll('.color-section .color-options')).toHaveLength(0);
    expect(element.querySelector('.custom-color-control input[type="color"]')).not.toBeNull();
    expect(element.querySelector('.perspectives')).toBeNull();
    const swatch = element.querySelector<HTMLButtonElement>('.skin-swatch')!;
    swatch.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.bodyLayer?.colors?.['skin']).toBe('#b9875c');
  });

  it('edits components and catalog colors in a local draft; cancel leaves the character untouched', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    const canceled = vi.fn();
    const saved = vi.fn();
    editor.cancelled.subscribe(canceled);
    editor.saved.subscribe(saved);
    editor.selectCategory('hair');
    fixture.detectChanges();
    expect(editor.compatibleIds.has(hair.id)).toBe(true);
    editor.selectComponent(hair);
    editor.selectColor('hair.silver');
    expect(editor.appearance.layers.find((layer) => layer.component === 'hair')?.colors).toEqual({ hair: '#c5c3cc' });
    editor.cancel();
    expect(canceled).toHaveBeenCalledOnce();
    expect(saved).not.toHaveBeenCalled();
    expect(character.miniatureAppearance).toEqual(originalAppearance);
  });

  it('recolors and removes makeup independently while preserving the structural eye layer', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    editor.selectCategory('eyes');
    editor.selectComponent(eyes);
    editor.selectCategory('makeup');
    expect(editor.visibleComponents.map((component) => component.id)).toContain(eyeliner.id);
    editor.selectComponent(eyeliner);
    editor.selectColor('liner.blue');
    expect(editor.appearance.layers.find((layer) => layer.component === 'makeup')?.colors).toEqual({ liner: '#5387bc' });
    editor.selectCustomColor('liner', '#783f9f');
    expect(editor.appearance.layers.find((layer) => layer.component === 'makeup')?.colors).toEqual({ liner: '#783f9f' });
    editor.removeSelected();
    expect(editor.appearance.layers.some((layer) => layer.component === 'makeup')).toBe(false);
    expect(editor.appearance.layers.find((layer) => layer.component === 'eyes')?.asset.id).toBe(eyes.id);
  });

  it('restores catalog defaults and emits only the visual configuration on save', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    const saved = vi.fn();
    editor.saved.subscribe(saved);
    editor.selectCategory('hair');
    editor.selectComponent(hair);
    editor.selectColor('hair.silver');
    editor.restoreDefault();
    expect(editor.appearance.layers.map((layer) => layer.asset.id)).toContain('body.standard');
    expect(editor.appearance.layers.map((layer) => layer.asset.id)).toContain('eyes.angular');
    expect(editor.appearance.layers.map((layer) => layer.asset.id)).toContain('hair.short');
    editor.save();
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ bodyTypeId: 'humanoid-standard', layers: expect.any(Array) }));
    expect(character.miniatureAppearance).toEqual(originalAppearance);
  });

  it('provides shaded and custom skin colors with undo and redo', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    editor.selectCategory('skin-tone');
    editor.selectColor('skin.warm');
    expect(editor.bodyLayer?.colors?.['skin']).toBe('#b9875c');
    editor.selectCustomSkinColor('#3b83a4');
    expect(editor.currentSkinColor).toBe('#3b83a4');
    editor.undo();
    expect(editor.currentSkinColor).toBe('#b9875c');
    editor.redo();
    expect(editor.currentSkinColor).toBe('#3b83a4');
    editor.selectCategory('eyes');
    editor.selectComponent(eyes);
    editor.selectColor('iris.blue');
    expect(editor.customColorValue).toBe('#4b9bd3');
    editor.selectCustomColor('iris', '#693aa8');
    expect(editor.customColorValue).toBe('#693aa8');
    editor.undo();
    expect(editor.customColorValue).toBe('#4b9bd3');
  });

  it('switches directly between masculine and feminine body bases and keeps the chosen skin color', () => {
    const fixture = createEditor();
    const editor = fixture.componentInstance;
    expect(editor.compatibleBodyComponents.map((component) => component.id)).toEqual(expect.arrayContaining([body.id, feminineBody.id]));
    editor.selectCategory('skin-tone');
    editor.selectCustomSkinColor('#3b83a4');
    const bodySelect = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#body-base')!;
    bodySelect.value = feminineBody.id;
    bodySelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(editor.bodyLayer?.asset.id).toBe(feminineBody.id);
    expect(editor.bodyLayer?.colors?.['skin']).toBe('#3b83a4');
    expect(bodySelect?.value).toBe(feminineBody.id);
  });

  it('edits the left and right eyebrow as independent layers', () => {
    const left = visualComponent('brow.left', 'eyebrows');
    const right = { ...visualComponent('brow.right', 'eyebrows'), side: 'right' as const };
    left.side = 'left';
    const eyebrowCatalog = { ...catalog, availableImagePaths: [...catalog.availableImagePaths, left.asset.path, right.asset.path],
      categories: { ...catalog.categories, eyebrows: [left, right] } };
    const fixture = TestBed.createComponent(MiniatureAppearanceEditorComponent);
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('catalog', eyebrowCatalog);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.selectCategory('eyebrows');
    editor.selectComponent(left);
    editor.selectEyebrowSide('right');
    editor.selectComponent(right);
    expect(editor.appearance.layers.filter((layer) => layer.component === 'eyebrows').map((layer) => layer.asset.id))
      .toEqual(['brow.left', 'brow.right']);
    editor.removeSelected();
    expect(editor.appearance.layers.filter((layer) => layer.component === 'eyebrows').map((layer) => layer.asset.id)).toEqual(['brow.left']);
  });

  it('shows the saved body in the selector when reopening an appearance', () => {
    const fixture = TestBed.createComponent(MiniatureAppearanceEditorComponent);
    fixture.componentRef.setInput('character', { ...character, miniatureAppearance: { ...originalAppearance, layers: [
      { id: 'layer:body', component: 'body', asset: { id: feminineBody.id, ...feminineBody.asset }, order: 10 },
    ] } });
    fixture.componentRef.setInput('catalog', catalog);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#body-base')?.value).toBe(feminineBody.id);
  });
});
