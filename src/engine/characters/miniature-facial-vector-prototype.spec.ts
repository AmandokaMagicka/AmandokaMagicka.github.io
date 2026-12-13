import { CharacterMiniatureAppearance, MINIATURE_COMPONENT_TYPES } from './miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent } from './miniature-catalog';
import { composeFacialVectorPrototype, FACIAL_VECTOR_VARIANTS, renderFacialVector } from './miniature-facial-vector-prototype';

const emptyCategories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, []])) as unknown as MiniatureCatalog['categories'];
const body: MiniatureCatalogComponent = {
  id: 'miniature.body.humanoid-masculine', name: 'Base masculina', category: 'body',
  asset: { path: 'assets/miniatures/components/body/humanoid-masculine-faceless.png', format: 'png', transparency: 'alpha' },
  order: 8, availability: 'available', artworkStatus: 'available', dimensions: { width: 1024, height: 1024 }, position: { x: 0, y: 0 },
  anchors: { eyes: { x: .526, y: .105 }, eyebrows: { x: .526, y: .086 }, nose: { x: .539, y: .128 }, mouth: { x: .535, y: .148 } },
  compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] }, colorSlots: { skin: '#ffb46f' },
};
const catalog: MiniatureCatalog = {
  formatVersion: 1, coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['eyes', 'eyebrows', 'nose', 'mouth'], availableImagePaths: [body.asset.path],
  bodyTypes: [{ id: 'humanoid-standard', name: 'Padrão' }],
  categories: { ...emptyCategories, body: [body] }, incompatibilities: [],
};
const appearance: CharacterMiniatureAppearance = { formatVersion: 1, bodyTypeId: 'humanoid-standard', layers: [
  { id: 'base', component: 'body', asset: { id: body.id, ...body.asset }, order: body.order },
] };
const palette = { iris: '#8b5437', skin: '#ffb46f', lipstick: '' };

describe('Fase 5C facial vector prototypes', () => {
  it('defines three original SVG variants for each requested facial category', () => {
    expect(Object.values(FACIAL_VECTOR_VARIANTS).map((variants) => variants.length)).toEqual([3, 3, 3, 3]);
    for (const [category, variants] of Object.entries(FACIAL_VECTOR_VARIANTS)) {
      for (const variant of variants) {
        const anchor = body.anchors[category === 'eyebrows' ? 'eyebrows' : category];
        const svg = renderFacialVector(category as keyof typeof FACIAL_VECTOR_VARIANTS, variant.id, anchor!, palette);
        expect(svg).toContain('viewBox="0 0 1024 1024"');
        expect(svg).toContain('<path');
        expect(svg).toContain(`translate(${(anchor!.x * 1024).toFixed(2)} ${(anchor!.y * 1024).toFixed(2)})`);
      }
    }
  });

  it('mixes the existing PNG base with four independent, full-canvas SVG layers at the base anchors', () => {
    const composition = composeFacialVectorPrototype(appearance, catalog, body, 'species.human', 'humanoid-standard',
      { eyes: 'almond', eyebrows: 'natural', nose: 'soft', mouth: 'closed' }, palette);
    expect(composition.issues).toEqual([]);
    expect(composition.layers.map((layer) => layer.source.startsWith('data:image/svg+xml'))).toEqual([false, true, true, true, true]);
    expect(composition.layers.map((layer) => layer.order)).toEqual([8, 40, 45, 50, 55]);
    expect(composition.layers.slice(1).every((layer) => layer.left === 0 && layer.top === 0
      && layer.width === 100 && layer.height === 100 && layer.sourceWidth === 1024 && layer.sourceHeight === 1024)).toBe(true);
  });

  it('changes only the iris fills when the eye color changes', () => {
    const anchor = body.anchors['eyes'];
    const brown = renderFacialVector('eyes', 'almond', anchor, palette);
    const violet = renderFacialVector('eyes', 'almond', anchor, { ...palette, iris: '#9166b0' });
    expect(violet).toBe(brown.replaceAll('#8b5437', '#9166b0'));
  });

  it('colors separate upper and lower lip surfaces while retaining contour, mouth interior, shadows, and highlights', () => {
    const natural = renderFacialVector('mouth', 'open-smile', body.anchors['mouth'], palette);
    const red = renderFacialVector('mouth', 'open-smile', body.anchors['mouth'], { ...palette, lipstick: '#c73545' });
    expect((red.match(/#c73545/g) ?? []).length).toBe(2);
    expect(red).toContain('stroke="#301b19"');
    expect(red).toContain('fill="#642d2d"');
    expect(red).toContain('fill="#fff1dd"');
    expect(red).toContain('stroke="#e8d2b8"');
    expect(red).not.toContain('#a85b4a');
    expect(natural).toContain('#a85b4a');
    expect(natural).not.toContain('#c73545');
  });
});
