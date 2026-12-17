import { MINIATURE_COMPONENT_TYPES } from './miniature-appearance';
import { MINIATURE_CATALOG_FORMAT_VERSION, MINIATURE_CANVAS_SIZE, MiniatureCatalog,
  getMiniatureComponents, isMiniatureSelectionCompatible, validateMiniatureCatalog } from './miniature-catalog';
import { getCompatibleMiniatureComponents, restoreDefaultMiniatureAppearance, selectMiniatureComponent } from './miniature-personalization';
import rawMiniatureCatalog from '../../../public/data/character/miniature-components.json';

const speciesIds = new Set(['species.human', 'species.dragonborn']);

function validCatalog(): MiniatureCatalog {
  const categories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, []])) as unknown as MiniatureCatalog['categories'];
  const common = {
    availability: 'available' as const,
    artworkStatus: 'pending' as const,
    dimensions: { width: MINIATURE_CANVAS_SIZE, height: MINIATURE_CANVAS_SIZE },
    position: { x: 0, y: 0 },
    anchors: { neck: { x: 0.5, y: 0.23 } },
    compatibility: { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] },
  };
  categories.body = [{ ...common, id: 'body.standard', name: 'Corpo', category: 'body', asset: { path: 'assets/miniatures/components/body/base.png', format: 'png', transparency: 'alpha' }, order: 10,
    compatibility: { ...common.compatibility, requiresComponentIds: [] } }];
  categories.face = [{ ...common, id: 'face.neutral', name: 'Rosto', category: 'face', asset: { path: 'assets/miniatures/components/face/neutral.png', format: 'png', transparency: 'alpha' }, order: 20,
    compatibility: { ...common.compatibility, requiresComponentIds: ['body.standard'] } }];
  categories.hair = [{ ...common, id: 'hair.short', name: 'Cabelo', category: 'hair', asset: { path: 'assets/miniatures/components/hair/short.png', format: 'png', transparency: 'alpha' }, order: 30,
    compatibility: { ...common.compatibility, requiresComponentIds: ['face.neutral'] },
    colorSlots: { hair: '#00ffff' },
    colorVariants: [{ id: 'color.hair.black', name: 'Negro', colors: { hair: '#28232b' } }] }];
  categories['species-trait'] = [{ ...common, id: 'trait.dragon', name: 'Chifres', category: 'species-trait', asset: { path: 'assets/miniatures/components/species-trait/horns.png', format: 'png', transparency: 'alpha' }, order: 40,
    compatibility: { speciesIds: ['species.dragonborn'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['body.standard'] } }];
  return {
    formatVersion: MINIATURE_CATALOG_FORMAT_VERSION,
    coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
    standardAnchors: ['neck'],
    availableImagePaths: [],
    bodyTypes: [{ id: 'humanoid-standard', name: 'Humanoide padrão' }],
    categories,
    incompatibilities: [{ componentIds: ['hair.short', 'trait.dragon'] }],
  };
}

describe('character miniature component catalog', () => {
  it('requires registered mask paths and declared slots for available artwork', () => {
    const catalog = validCatalog();
    const face = catalog.categories.face[0];
    face.artworkStatus = 'available';
    face.colorSlots = { 'iris-left': '#ffffff' };
    face.colorMasks = { 'iris-left': 'assets/miniatures/components/masks/left.png' };
    catalog.availableImagePaths.push(face.asset.path, face.colorMasks['iris-left']);
    expect(() => validateMiniatureCatalog(catalog, { speciesIds })).not.toThrow();
    catalog.availableImagePaths.pop();
    expect(() => validateMiniatureCatalog(catalog, { speciesIds })).toThrow();
    catalog.availableImagePaths.push(face.colorMasks['iris-left']);
    face.colorMasks = { unknown: 'assets/miniatures/components/masks/left.png' };
    expect(() => validateMiniatureCatalog(catalog, { speciesIds })).toThrow();
  });
  it('validates the checked-in static catalog against the available species references', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    expect(Object.keys(catalog.categories)).toEqual([...MINIATURE_COMPONENT_TYPES]);
    expect(getMiniatureComponents(catalog)).toHaveLength(25);
    expect(getMiniatureComponents(catalog, 'body').filter((component) => component.artworkStatus === 'available').map((component) => component.id))
      .toEqual(['miniature.body.humanoid-masculine', 'miniature.body.humanoid-feminine', 'miniature.body.humanoid-androgynous']);
    expect(catalog.availableImagePaths).toHaveLength(48);
    const existingEye = catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.angular-serious');
    const f5dEyes = catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.f5d.masculine-structural');
    const f5dMouth = catalog.categories.mouth.find((item) => item.id === 'miniature.mouth.f5d.masculine-natural');
    const f5dEyeliner = catalog.categories.makeup.find((item) => item.id === 'miniature.makeup.f5d.masculine-eyeliner');
    expect(f5dEyes?.asset.path).not.toBe(existingEye?.asset.path);
    expect(f5dEyes?.colorMasks?.['iris']).toBe('assets/miniatures/components/masks/f5d/iris-masculine.png');
    expect(f5dMouth?.colorMasks?.['lipstick']).toBe('assets/miniatures/components/masks/f5d/lipstick-masculine.png');
    expect(f5dEyeliner?.colorMasks?.['liner']).toBe('assets/miniatures/components/masks/f5d/eyeliner-masculine.png');
    expect(f5dEyes?.headFits?.['miniature.body.humanoid-masculine']).not.toHaveProperty('assetPath');
    expect(catalog.categories.eyes.some((item) => item.id === 'miniature.eyes.angular-serious')).toBe(true);
    expect(catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.angular-serious')?.colorSlotModes).toEqual({ iris: 'shaded-iris' });
    const calibratedBodies = catalog.categories.body.filter((body) => body.artworkStatus === 'available');
    const iris = catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.angular-serious');
    const hair = catalog.categories.hair.find((item) => item.id === 'miniature.hair.short-layered');
    for (const body of calibratedBodies) {
      expect(body.studioMasksByBody?.[body.id]?.colorMasks['skin']).toBeDefined();
      expect(iris?.studioMasksByBody?.[body.id]?.colorMasks['iris']).toBeDefined();
      expect(hair?.studioMasksByBody?.[body.id]?.colorMasks['hair']).toBeDefined();
      for (const side of ['left', 'right']) {
        const brow = catalog.categories.eyebrows.find((item) => item.id === (side === 'left' ? 'miniature.eyebrows.angular-stern.left' : 'miniature.eyebrows.angular-stern.right'));
        expect(brow?.studioMasksByBody?.[body.id]?.colorMasks['brow']).toBeDefined();
      }
    }
  });

  it('keeps the checked-in anatomical map individual to every available body and fits each facial asset per base', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    const bodyBases = catalog.categories.body.filter((body) => body.artworkStatus === 'available');
    const requiredVisibleAnchors = catalog.standardAnchors.filter((name) => name !== 'ear-right');
    for (const body of bodyBases) {
      expect(Object.keys(body.anchors)).toEqual(expect.arrayContaining(requiredVisibleAnchors));
    }
    for (const category of ['eyes', 'eyebrows', 'nose', 'mouth', 'hair'] as const) {
      for (const component of catalog.categories[category].filter((item) => item.artworkStatus === 'available' && !item.id.includes('.f5d.'))) {
        for (const body of bodyBases) expect(component.headFits?.[body.id]).toBeDefined();
      }
    }
    expect(bodyBases.every((body) => body.anchors['ear-right'] === undefined)).toBe(true);
  });

  it('registers F5D facial options as independent masculine-only raster components', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    const maleId = 'miniature.body.humanoid-masculine';
    for (const component of [
      catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.f5d.masculine-structural')!,
      catalog.categories.mouth.find((item) => item.id === 'miniature.mouth.f5d.masculine-natural')!,
      catalog.categories.makeup.find((item) => item.id === 'miniature.makeup.f5d.masculine-eyeliner')!,
    ]) {
      expect(component.headFits).toEqual({ [maleId]: expect.objectContaining({ scale: 1, offsetX: 0, offsetY: 0 }) });
      expect(component.dimensions).toEqual({ width: 1024, height: 1024 });
      expect(component.compatibility.requiresComponentIds).toEqual([maleId]);
    }
    expect(catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.f5d.masculine-structural')?.headFits?.[maleId]).not.toHaveProperty('assetPath');
    expect(catalog.categories.mouth.find((item) => item.id === 'miniature.mouth.f5d.masculine-natural')?.headFits?.[maleId]).not.toHaveProperty('assetPath');
    expect(catalog.categories.makeup).toHaveLength(1);
  });

  it('keeps both body bases and the facial layers selectable in the real catalog', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    const appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    const compatibleBodies = getCompatibleMiniatureComponents(appearance, catalog, 'body', 'species.human');
    expect(compatibleBodies.map((component) => component.id)).toEqual(expect.arrayContaining([
      'miniature.body.humanoid-masculine', 'miniature.body.humanoid-feminine', 'miniature.body.humanoid-androgynous',
    ]));
    for (const category of ['eyes', 'nose', 'mouth', 'hair'] as const) {
      expect(getCompatibleMiniatureComponents(appearance, catalog, category, 'species.human')).not.toHaveLength(0);
    }
    expect(getCompatibleMiniatureComponents(appearance, catalog, 'eyebrows', 'species.human', undefined, 'left')).not.toHaveLength(0);
    expect(getCompatibleMiniatureComponents(appearance, catalog, 'eyebrows', 'species.human', undefined, 'right')).not.toHaveLength(0);
    expect(appearance.layers.filter((layer) => layer.component === 'eyebrows')).toHaveLength(2);
    const feminine = selectMiniatureComponent(appearance, catalog, 'miniature.body.humanoid-feminine', 'species.human');
    expect(feminine.layers.find((layer) => layer.component === 'body')?.asset.id).toBe('miniature.body.humanoid-feminine');
    const androgynous = selectMiniatureComponent(appearance, catalog, 'miniature.body.humanoid-androgynous', 'species.human');
    expect(androgynous.layers.find((layer) => layer.component === 'body')?.asset.id).toBe('miniature.body.humanoid-androgynous');
    for (const category of ['eyes', 'nose', 'mouth', 'hair'] as const) {
      expect(getCompatibleMiniatureComponents(androgynous, catalog, category, 'species.human')).not.toHaveLength(0);
    }
    expect(getCompatibleMiniatureComponents(androgynous, catalog, 'eyebrows', 'species.human', undefined, 'left')).not.toHaveLength(0);
    expect(getCompatibleMiniatureComponents(androgynous, catalog, 'eyebrows', 'species.human', undefined, 'right')).not.toHaveLength(0);
  });

  it('refuses a head component for a body without an anatomical fit', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    const hair = catalog.categories.hair.find((component) => component.artworkStatus === 'available')!;
    const withoutFemale = { ...catalog, categories: { ...catalog.categories,
      hair: catalog.categories.hair.map((component) => component.id !== hair.id ? component : {
        ...component, headFits: { 'miniature.body.humanoid-masculine': component.headFits!['miniature.body.humanoid-masculine'] },
      }) } };
    expect(isMiniatureSelectionCompatible(withoutFemale, ['miniature.body.humanoid-masculine', hair.id], 'species.human', 'humanoid-standard')).toBe(true);
    expect(isMiniatureSelectionCompatible(withoutFemale, ['miniature.body.humanoid-feminine', hair.id], 'species.human', 'humanoid-standard')).toBe(false);
  });

  it('validates and organizes all sixteen categories with stable data-only entries', () => {
    const catalog = validateMiniatureCatalog(validCatalog(), { speciesIds });
    expect(Object.keys(catalog.categories)).toHaveLength(16);
    expect(getMiniatureComponents(catalog, 'hair').map((item) => item.id)).toEqual(['hair.short']);
    expect(getMiniatureComponents(catalog)).toHaveLength(4);
    expect(getMiniatureComponents(catalog).every((item) => item.asset.path.endsWith('.png')
      && item.asset.format === 'png' && item.asset.transparency === 'alpha' && item.artworkStatus === 'pending')).toBe(true);
    expect(catalog.categories.hair[0].colorVariants?.[0].colors).toEqual({ hair: '#28232b' });
  });

  it('checks species, body type, required components, and explicit incompatible pairs', () => {
    const catalog = validateMiniatureCatalog(validCatalog(), { speciesIds });
    for (const items of Object.values(catalog.categories)) for (const component of items) component.artworkStatus = 'available';
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard', 'face.neutral', 'hair.short'], 'species.human', 'humanoid-standard')).toBe(true);
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard', 'face.neutral', 'trait.dragon'], 'species.human', 'humanoid-standard')).toBe(false);
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard', 'trait.dragon'], 'species.dragonborn', 'humanoid-standard')).toBe(true);
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard', 'hair.short'], 'species.human', 'humanoid-standard')).toBe(false);
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard', 'face.neutral', 'face.neutral'], 'species.human', 'humanoid-standard')).toBe(false);
    expect(isMiniatureSelectionCompatible(catalog, ['body.standard'], 'species.human', 'humanoid-unknown')).toBe(false);
  });

  it('keeps catalog entries distinguishable from component records that are pending availability', () => {
    const catalog = validCatalog();
    catalog.categories.hair[0].availability = 'pending';
    const validated = validateMiniatureCatalog(catalog, { speciesIds });
    expect(validated.categories.hair[0].artworkStatus).toBe('pending');
    expect(isMiniatureSelectionCompatible(validated, ['body.standard', 'face.neutral', 'hair.short'], 'species.human', 'humanoid-standard')).toBe(false);
  });

  it.each([
    ['duplicate identifiers', (catalog: MiniatureCatalog) => { catalog.categories.hair.push({ ...catalog.categories.hair[0] }); }],
    ['unknown species references', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].compatibility.speciesIds = ['species.missing']; }],
    ['unknown body type references', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].compatibility.bodyTypeIds = ['winged']; }],
    ['missing component references', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].compatibility.requiresComponentIds = ['missing.component']; }],
    ['invalid category placement', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].category = 'beard'; }],
    ['unstandardized anchors', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].anchors = { unknown: { x: 0.5, y: 0.5 } }; }],
    ['out-of-frame positions', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].position = { x: 1.1, y: 0.5 }; }],
    ['invalid asset paths', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].asset.path = '../outside.png'; }],
    ['art marked available without a listed image', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].artworkStatus = 'available'; }],
    ['orphaned available image references', (catalog: MiniatureCatalog) => { catalog.availableImagePaths = ['assets/miniatures/components/body/ghost.png']; }],
    ['incompatibility references', (catalog: MiniatureCatalog) => { catalog.incompatibilities[0].componentIds = ['hair.short', 'missing.component']; }],
    ['duplicate incompatibility rules', (catalog: MiniatureCatalog) => { catalog.incompatibilities.push({ componentIds: ['trait.dragon', 'hair.short'] }); }],
    ['duplicate color variants', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].colorVariants?.push({ ...catalog.categories.hair[0].colorVariants![0] }); }],
    ['required incompatible components', (catalog: MiniatureCatalog) => { catalog.categories.hair[0].compatibility.requiresComponentIds = ['trait.dragon']; }],
  ])('rejects %s', (_name, mutate) => {
    const catalog = validCatalog();
    mutate(catalog);
    expect(() => validateMiniatureCatalog(catalog, { speciesIds })).toThrow();
  });
});
