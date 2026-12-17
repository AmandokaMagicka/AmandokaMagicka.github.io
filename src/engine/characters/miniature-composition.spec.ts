import { CharacterMiniatureAppearance, MINIATURE_COMPONENT_TYPES } from './miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent } from './miniature-catalog';
import { composeCharacterMiniature } from './miniature-composition';

const allCategories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, []])) as unknown as MiniatureCatalog['categories'];
const base = {
  availability: 'available' as const,
  artworkStatus: 'available' as const,
  dimensions: { width: 1024, height: 1024 },
  position: { x: 0, y: 0 },
  anchors: { 'head-top': { x: 0.5, y: 0.08 }, eyes: { x: 0.5, y: 0.16 }, neck: { x: 0.5, y: 0.23 } },
  compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
};

const body: MiniatureCatalogComponent = {
  ...base, id: 'component.body', name: 'Corpo base', category: 'body',
  asset: { path: 'assets/miniatures/components/body/fixture-body.png', format: 'png', transparency: 'alpha' }, order: 10,
  anchors: { 'head-top': { x: 0.5, y: 0.08 }, eyes: { x: 0.5, y: 0.16 }, neck: { x: 0.5, y: 0.23 } },
  colorSlots: { skin: '#ffb46f' },
};
const face: MiniatureCatalogComponent = {
  ...base, id: 'component.face', name: 'Rosto', category: 'face',
  asset: { path: 'assets/miniatures/components/face/fixture-face.png', format: 'png', transparency: 'alpha' }, order: 30,
  dimensions: { width: 512, height: 1024 }, position: { x: 0.02, y: 0.01 },
  anchors: { eyes: { x: 0.5, y: 0.16 } },
  compatibility: { speciesIds: ['species.human'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['component.body'] },
};
const hair: MiniatureCatalogComponent = {
  ...base, id: 'component.hair', name: 'Cabelo', category: 'hair',
  asset: { path: 'assets/miniatures/components/hair/fixture-hair.png', format: 'png', transparency: 'alpha' }, order: 50,
  anchors: { 'head-top': { x: 0.5, y: 0.08 } },
  compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['component.face'] },
  colorSlots: { hair: '#00ffff' },
};
const nose: MiniatureCatalogComponent = {
  ...base, id: 'component.nose', name: 'Nariz', category: 'nose',
  asset: { path: 'assets/miniatures/components/nose/fixture-nose.png', format: 'png', transparency: 'alpha' }, order: 25,
  anchors: { nose: { x: 0.5, y: 0.2 } }, colorSlots: { skin: '#f0a66e' }, colorSlotModes: { skin: 'shaded-skin' },
};

const catalog: MiniatureCatalog = {
  formatVersion: 1,
  coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['head-top', 'eyes', 'neck'],
  availableImagePaths: [body.asset.path, face.asset.path, hair.asset.path, nose.asset.path],
  bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
  categories: { ...allCategories, body: [body], face: [face], hair: [hair], nose: [nose] },
  incompatibilities: [],
};

function appearance(layers: CharacterMiniatureAppearance['layers'] = [
  { id: 'layer:hair', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 30, colors: { hair: '#aabbcc' } },
  { id: 'layer:body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
  { id: 'layer:face', component: 'face', asset: { id: face.id, ...face.asset }, order: 20 },
]): CharacterMiniatureAppearance { return { formatVersion: 1, layers }; }

describe('character miniature composition engine', () => {
  it('applies the head occlusion mask only while a compatible complete head is present', () => {
    const mask = 'assets/miniatures/components/masks/skull.png';
    const maskedFace = { ...face, bodyOcclusionMask: mask };
    const maskedCatalog = { ...catalog, categories: { ...catalog.categories, face: [maskedFace] } };
    const withHead = composeCharacterMiniature(appearance(), maskedCatalog, 'species.human', 'humanoid-standard');
    expect(withHead.layers.find((layer) => layer.component === 'body')?.occlusionMask).toBe(mask);
    const withoutHead = composeCharacterMiniature(appearance([appearance().layers[1]]), maskedCatalog, 'species.human', 'humanoid-standard');
    expect(withoutHead.layers[0].occlusionMask).toBeUndefined();
    const incompatible = composeCharacterMiniature(appearance(), maskedCatalog, 'species.dragonborn', 'humanoid-standard');
    expect(incompatible.layers.find((layer) => layer.component === 'body')?.occlusionMask).toBeUndefined();
  });
  it('combines per-asset, per-body masks on the body layer and applies component color masks by body', () => {
    const skullMask = 'assets/miniatures/components/masks/skull.png';
    const hairMask = 'assets/miniatures/components/masks/hairline.png';
    const bodyColorMask = 'assets/miniatures/components/masks/body-color.png';
    const selectedFace = { ...face, studioMasksByBody: { [body.id]: { colorMasks: {}, bodyOcclusionMask: skullMask } } };
    const selectedHair = { ...hair, studioMasksByBody: { [body.id]: { colorMasks: { hair: hairMask }, bodyOcclusionMask: hairMask } } };
    const selectedBody = { ...body, studioMasksByBody: { [body.id]: { colorMasks: { skin: bodyColorMask } } } };
    const configured = appearance([
      { id: 'layer:body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
      { id: 'layer:face', component: 'face', asset: { id: face.id, ...face.asset }, order: 20 },
      { id: 'layer:hair', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 30 },
    ]);
    const result = composeCharacterMiniature(configured, { ...catalog, categories: { ...catalog.categories, body: [selectedBody], face: [selectedFace], hair: [selectedHair] } }, 'species.human', 'humanoid-standard');
    expect(result.layers[0].colorMasks).toMatchObject({ skin: bodyColorMask });
    expect(result.layers[0].occlusionMasks).toEqual([skullMask, hairMask]);
    expect(result.layers[0].occlusionMask).toBeUndefined();
    expect(result.layers[2].colorMasks).toMatchObject({ hair: hairMask });
  });

  it('uses the fitted anchor and scale for each head component and refuses an unfitted body', () => {
    const fittedHair: MiniatureCatalogComponent = { ...hair, compatibility: { ...hair.compatibility, requiresComponentIds: [] },
      headFits: { [body.id]: { anchor: 'head-top', scale: .75, offsetX: .01, offsetY: -.02, perspective: 'three-quarter-right' } } };
    const fittedCatalog = { ...catalog, categories: { ...catalog.categories, hair: [fittedHair] } };
    const configured = appearance([
      { id: 'body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
      { id: 'hair', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 20 },
    ]);
    const result = composeCharacterMiniature(configured, fittedCatalog, 'species.human', 'humanoid-standard');
    expect(result.layers[1]).toMatchObject({ width: 75, height: 75, left: .135 });
    expect(result.layers[1].top).toBeCloseTo(0);
    const incompatible = { ...fittedCatalog, categories: { ...fittedCatalog.categories, hair: [{ ...fittedHair, headFits: {} }] } };
    const rejected = composeCharacterMiniature(configured, incompatible, 'species.human', 'humanoid-standard');
    expect(rejected.layers.map((item) => item.component)).toEqual(['body']);
    expect(rejected.issues.map((issue) => issue.code)).toContain('incompatible');
  });
  it('uses the artwork registered for the selected body without changing the saved component', () => {
    const variantPath = 'assets/miniatures/components/hair/fixture-body-variant.png';
    const fittedHair: MiniatureCatalogComponent = { ...hair, compatibility: { ...hair.compatibility, requiresComponentIds: [] },
      headFits: { [body.id]: { anchor: 'head-top', scale: 1, offsetX: 0, offsetY: 0, perspective: 'three-quarter-right', assetPath: variantPath } } };
    const configured = appearance([
      { id: 'body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10 },
      { id: 'hair', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 20 },
    ]);
    const result = composeCharacterMiniature(configured, { ...catalog, categories: { ...catalog.categories, hair: [fittedHair] } }, 'species.human', 'humanoid-standard');
    expect(result.layers.find((layer) => layer.component === 'hair')?.source).toBe(variantPath);
    expect(configured.layers[1].asset.path).toBe(hair.asset.path);
  });
  it('infers a proportional rotation, scale, and translation from two shared anatomical anchors', () => {
    const fittedBody = { ...body, anchors: { 'head-top': { x: .5, y: .08 }, eyes: { x: .5, y: .16 }, neck: { x: .5, y: .23 } } };
    const fittedFace = { ...face, anchors: { 'head-top': { x: .3, y: .5 }, eyes: { x: .7, y: .5 } } };
    const fittedCatalog = { ...catalog, categories: { ...catalog.categories, body: [fittedBody], face: [fittedFace] } };
    const result = composeCharacterMiniature(appearance(), fittedCatalog, 'species.human', 'humanoid-standard');
    const layer = result.layers.find((item) => item.component === 'face')!;
    expect(layer.width).toBeCloseTo(20);
    expect(layer.height).toBeCloseTo(40);
    expect(layer.left).toBeCloseTo(40);
    expect(layer.top).toBeCloseTo(-8);
    expect(layer.rotation).toBeCloseTo(90);
  });
  it('resolves configured assets, sorts overlays, preserves frame proportions, and aligns shared anchors', () => {
    const result = composeCharacterMiniature(appearance(), catalog, 'species.human', 'humanoid-standard');
    expect(result.issues).toEqual([]);
    expect(result.layers.map((layer) => layer.componentId)).toEqual(['component.body', 'component.face', 'component.hair']);
    expect(result.width / result.height).toBe(1);
    expect(result.layers[1]).toMatchObject({ order: 20, width: 50, height: 100, left: 0.27, top: 0.01, source: face.asset.path });
    expect(result.layers[2].colors).toEqual({ hair: '#aabbcc' });
    expect(result.layers[2].sourceColors).toEqual({ hair: '#00ffff' });
  });

  it('passes the chosen body skin color to facial components with skin shading', () => {
    const configured = appearance([
      { id: 'layer:body', component: 'body', asset: { id: body.id, ...body.asset }, order: 10, colors: { skin: '#3b83a4' } },
      { id: 'layer:nose', component: 'nose', asset: { id: nose.id, ...nose.asset }, order: 25 },
    ]);
    const result = composeCharacterMiniature(configured, catalog, 'species.human', 'humanoid-standard');
    expect(result.layers.find((layer) => layer.component === 'nose')?.colors).toEqual({ skin: '#3b83a4' });
  });

  it('keeps the body behind facial layers and hides eyeliner when its chosen color equals the skin', () => {
    const eyeliner: MiniatureCatalogComponent = {
      ...base, id: 'component.eyeliner', name: 'Delineador', category: 'makeup',
      asset: { path: 'assets/miniatures/components/makeup/eyeliner.png', format: 'png', transparency: 'alpha' }, order: 45,
      anchors: { eyes: { x: 0.5, y: 0.16 } }, colorSlots: { liner: '#201c23' },
    };
    const selectedBody = { ...body, order: 60 };
    const configured = appearance([
      { id: 'layer:body', component: 'body', asset: { id: selectedBody.id, ...selectedBody.asset }, order: 60 },
      { id: 'layer:face', component: 'face', asset: { id: face.id, ...face.asset }, order: 20 },
      { id: 'layer:eyeliner', component: 'makeup', asset: { id: eyeliner.id, ...eyeliner.asset }, order: 45, colors: { liner: '#ffb46f' } },
    ]);
    const result = composeCharacterMiniature(configured, {
      ...catalog, categories: { ...catalog.categories, body: [selectedBody], makeup: [eyeliner] },
    }, 'species.human', 'humanoid-standard');
    expect(result.layers.find((layer) => layer.component === 'body')?.order).toBe(19);
    expect(result.layers.find((layer) => layer.component === 'makeup')?.opacity).toBe(0);
  });

  it('reports missing components, stale references, pending artwork, and unavailable catalog entries without broken layers', () => {
    const pendingCatalog: MiniatureCatalog = {
      ...catalog,
      categories: { ...catalog.categories, hair: [{ ...hair, artworkStatus: 'pending' }] },
      availableImagePaths: [body.asset.path, face.asset.path],
    };
    const configured = appearance([
      { id: 'layer:missing', component: 'accessory', asset: { id: 'component.missing', path: 'assets/miniatures/components/accessory/gone.png', format: 'png', transparency: 'alpha' }, order: 5 },
      { id: 'layer:wrong-path', component: 'hair', asset: { id: hair.id, path: 'assets/miniatures/components/hair/other.png', format: 'png', transparency: 'alpha' }, order: 6 },
      { id: 'layer:pending-art', component: 'hair', asset: { id: hair.id, ...hair.asset }, order: 7 },
    ]);
    const result = composeCharacterMiniature(configured, pendingCatalog, 'species.human', 'humanoid-standard');
    expect(result.layers).toEqual([]);
    expect(result.issues.map((issue) => issue.code)).toEqual(['component-missing', 'reference-mismatch', 'artwork-pending']);
  });

  it('distinguishes an unavailable catalog component from an available component with pending artwork', () => {
    const unavailableCatalog: MiniatureCatalog = {
      ...catalog,
      categories: { ...catalog.categories, hair: [{ ...hair, availability: 'pending' }] },
      availableImagePaths: [body.asset.path, face.asset.path, hair.asset.path],
    };
    const result = composeCharacterMiniature(appearance(), unavailableCatalog, 'species.human', 'humanoid-standard');
    expect(result.layers.map((layer) => layer.component)).toEqual(['body', 'face']);
    expect(result.issues.map((issue) => issue.code)).toContain('component-pending');
  });

  it('omits incompatible and dependent layers and reports unsupported color slots', () => {
    const incompatibleCatalog: MiniatureCatalog = {
      ...catalog,
      categories: { ...catalog.categories, hair: [{ ...hair, compatibility: { ...hair.compatibility, speciesIds: ['species.dragonborn'] } }] },
    };
    const incompatible = composeCharacterMiniature(appearance(), incompatibleCatalog, 'species.human', 'humanoid-standard');
    expect(incompatible.layers.map((layer) => layer.component)).toEqual(['body', 'face']);
    expect(incompatible.issues.map((issue) => issue.code)).toContain('incompatible');

    const withoutFace = composeCharacterMiniature(appearance([appearance().layers[0], appearance().layers[1]]), catalog, 'species.human', 'humanoid-standard');
    expect(withoutFace.layers.map((layer) => layer.component)).toEqual(['body']);
    expect(withoutFace.issues.map((issue) => issue.code)).toContain('required-component-missing');

    const wrongColor = appearance();
    wrongColor.layers[0] = { ...wrongColor.layers[0], colors: { trim: '#ffffff' } };
    const colors = composeCharacterMiniature(wrongColor, catalog, 'species.human', 'humanoid-standard');
    expect(colors.layers[0].colors).toEqual({});
    expect(colors.issues.map((issue) => issue.code)).toContain('unsupported-color-slot');
  });

  it('does not compose selections with explicitly incompatible component pairs', () => {
    const conflicted: MiniatureCatalog = { ...catalog, incompatibilities: [{ componentIds: [body.id, hair.id] }] };
    const result = composeCharacterMiniature(appearance(), conflicted, 'species.human', 'humanoid-standard');
    expect(result.layers).toEqual([]);
    expect(result.issues.filter((issue) => issue.code === 'incompatible')).toHaveLength(2);
    expect(result.issues.map((issue) => issue.code)).toContain('required-component-missing');
  });

  it('returns a safe empty composition for malformed visual data', () => {
    const result = composeCharacterMiniature({ formatVersion: 8, layers: [] }, catalog, 'species.human', 'humanoid-standard');
    expect(result.layers).toEqual([]);
    expect(result.issues[0].code).toBe('invalid-configuration');
  });
});
