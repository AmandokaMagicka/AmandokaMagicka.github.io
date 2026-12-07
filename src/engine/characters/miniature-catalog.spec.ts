import { MINIATURE_COMPONENT_TYPES } from './miniature-appearance';
import { MINIATURE_CATALOG_FORMAT_VERSION, MINIATURE_CANVAS_SIZE, MiniatureCatalog,
  getMiniatureComponents, isMiniatureSelectionCompatible, validateMiniatureCatalog } from './miniature-catalog';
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
  it('validates the checked-in static catalog against the available species references', () => {
    const catalog = validateMiniatureCatalog(rawMiniatureCatalog as unknown, { speciesIds });
    expect(Object.keys(catalog.categories)).toEqual([...MINIATURE_COMPONENT_TYPES]);
    expect(getMiniatureComponents(catalog)).toHaveLength(20);
    expect(getMiniatureComponents(catalog, 'body').filter((component) => component.artworkStatus === 'available').map((component) => component.id))
      .toEqual(['miniature.body.humanoid-masculine', 'miniature.body.humanoid-feminine']);
    expect(catalog.availableImagePaths).toHaveLength(7);
    expect(catalog.categories.eyes.find((item) => item.id === 'miniature.eyes.angular-serious')?.colorSlotModes).toEqual({ iris: 'shaded-iris' });
  });

  it('validates and organizes all fifteen categories with stable data-only entries', () => {
    const catalog = validateMiniatureCatalog(validCatalog(), { speciesIds });
    expect(Object.keys(catalog.categories)).toHaveLength(15);
    expect(getMiniatureComponents(catalog, 'hair').map((item) => item.id)).toEqual(['hair.short']);
    expect(getMiniatureComponents(catalog)).toHaveLength(4);
    expect(getMiniatureComponents(catalog).every((item) => item.asset.path.endsWith('.png')
      && item.asset.format === 'png' && item.asset.transparency === 'alpha' && item.artworkStatus === 'pending')).toBe(true);
    expect(catalog.categories.hair[0].colorVariants?.[0].colors).toEqual({ hair: '#28232b' });
  });

  it('checks species, body type, required components, and explicit incompatible pairs', () => {
    const catalog = validateMiniatureCatalog(validCatalog(), { speciesIds });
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
