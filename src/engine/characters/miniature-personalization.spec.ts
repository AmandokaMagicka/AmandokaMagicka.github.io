import { CharacterMiniatureAppearance, MINIATURE_COMPONENT_TYPES } from './miniature-appearance';
import { MINIATURE_CATALOG_FORMAT_VERSION, MINIATURE_CANVAS_SIZE, MiniatureCatalog, MiniatureCatalogComponent } from './miniature-catalog';
import { getCompatibleMiniatureComponents, MiniatureAppearanceError, reconcileMiniatureAppearance, removeMiniatureComponent,
  restoreDefaultMiniatureAppearance, selectMiniatureBodyType, selectMiniatureColorVariant, selectMiniatureComponent } from './miniature-personalization';

const categories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, [] as MiniatureCatalogComponent[]])) as MiniatureCatalog['categories'];
const baseCompatibility: MiniatureCatalogComponent['compatibility'] = { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard', 'humanoid-small'], requiresComponentIds: [] };

function item(
  id: string,
  category: MiniatureCatalogComponent['category'],
  compatibility = baseCompatibility,
  colorSlots?: Record<string, string>,
  colorVariants?: MiniatureCatalogComponent['colorVariants'],
  availability: MiniatureCatalogComponent['availability'] = 'available',
  artworkStatus: MiniatureCatalogComponent['artworkStatus'] = 'available',
): MiniatureCatalogComponent {
  return {
    id, name: id, category,
    asset: { path: `assets/miniatures/components/${category}/${id.split('.').at(-1)}.png`, format: 'png', transparency: 'alpha' },
    order: ({ body: 10, 'skin-tone': 20, face: 30, eyes: 40, makeup: 45, hair: 50, beard: 60,
      'species-trait': 70, clothing: 80, armor: 90, weapon: 100, shield: 110, accessory: 120 } as Record<MiniatureCatalogComponent['category'], number>)[category],
    availability, artworkStatus,
    dimensions: { width: MINIATURE_CANVAS_SIZE, height: MINIATURE_CANVAS_SIZE }, position: { x: 0, y: 0 },
    anchors: { neck: { x: 0.5, y: 0.23 } }, compatibility,
    ...(colorSlots ? { colorSlots } : {}), ...(colorVariants ? { colorVariants } : {}),
  };
}

function makeCatalog(): MiniatureCatalog {
  const records = [
    item('body.standard', 'body', { ...baseCompatibility, bodyTypeIds: ['humanoid-standard'] }),
    item('body.small', 'body', { ...baseCompatibility, bodyTypeIds: ['humanoid-small'] }),
    item('skin.base', 'skin-tone', baseCompatibility, { skin: '#ff00ff' }, [
      { id: 'skin.warm', name: 'Quente', colors: { skin: '#b9875c' } },
      { id: 'skin.cool', name: 'Frio', colors: { skin: '#c8a9a0' } },
    ]),
    item('face.default', 'face'),
    item('face.scarred', 'face'),
    item('eyes.default', 'eyes', { ...baseCompatibility, requiresComponentIds: ['face.default'] }, { iris: '#00ff00' }, [
      { id: 'eyes.violet', name: 'Violetas', colors: { iris: '#754a9d' } },
    ]),
    item('makeup.eyeliner', 'makeup', baseCompatibility, { liner: '#201c23' }, [
      { id: 'liner.black', name: 'Preto', colors: { liner: '#201c23' } },
      { id: 'liner.blue', name: 'Azul', colors: { liner: '#5387bc' } },
    ]),
    item('hair.short', 'hair', { ...baseCompatibility, requiresComponentIds: ['face.default'] }, { hair: '#00ffff' }, [
      { id: 'hair.silver', name: 'Prateado', colors: { hair: '#c5c3cc' } },
    ]),
    item('beard.short', 'beard', { ...baseCompatibility, requiresComponentIds: ['face.default'] }),
    item('trait.human-mark', 'species-trait', { speciesIds: ['species.human'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['body.standard'] }),
    item('clothing.traveler', 'clothing'),
    item('armor.leather', 'armor'),
    item('hair.pending', 'hair', baseCompatibility, undefined, undefined, 'available', 'pending'),
  ];
  for (const record of records) categories[record.category].push(record);
  return {
    formatVersion: MINIATURE_CATALOG_FORMAT_VERSION,
    coordinateSystem: { canvasWidth: 1024, canvasHeight: 1024, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
    standardAnchors: ['neck'], availableImagePaths: records.filter((record) => record.artworkStatus === 'available').map((record) => record.asset.path),
    bodyTypes: [{ id: 'humanoid-standard', name: 'Padrão' }, { id: 'humanoid-small', name: 'Pequeno' }],
    categories: structuredClone(categories), incompatibilities: [{ componentIds: ['face.scarred', 'trait.human-mark'] }],
  };
}

function layer(component: MiniatureCatalogComponent, id = `layer:${component.category}`): CharacterMiniatureAppearance['layers'][number] {
  return { id, component: component.category, asset: { id: component.id, ...component.asset }, order: component.order };
}
function captureError(action: () => unknown): unknown {
  try { action(); } catch (error) { return error; }
  return undefined;
}

describe('miniature appearance personalization rules', () => {
  it('filters catalog choices by category, species, body type, availability, and selected dependencies', () => {
    const catalog = makeCatalog();
    const empty: CharacterMiniatureAppearance = { formatVersion: 1, bodyTypeId: 'humanoid-standard', layers: [] };
    expect(getCompatibleMiniatureComponents(empty, catalog, 'body', 'species.human').map((component) => component.id)).toEqual(['body.standard']);
    expect(getCompatibleMiniatureComponents(empty, catalog, 'species-trait', 'species.human').map((component) => component.id)).toEqual([]);
    const withBody = selectMiniatureComponent(empty, catalog, 'body.standard', 'species.human');
    expect(getCompatibleMiniatureComponents(withBody, catalog, 'species-trait', 'species.human').map((component) => component.id)).toEqual(['trait.human-mark']);
    expect(getCompatibleMiniatureComponents(withBody, catalog, 'hair', 'species.human').map((component) => component.id)).toEqual([]);
    const withFace = selectMiniatureComponent(withBody, catalog, 'face.default', 'species.human');
    expect(getCompatibleMiniatureComponents(withFace, catalog, 'hair', 'species.human').map((component) => component.id)).toEqual(['hair.short']);
    expect(getCompatibleMiniatureComponents(withFace, catalog, 'hair', 'species.human').some((component) => component.artworkStatus === 'pending')).toBe(false);
  });

  it('selects and replaces one component in a category while preserving other compatible layers', () => {
    const catalog = makeCatalog();
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, 'face.scarred', 'species.human');
    expect(appearance.layers.find((layer) => layer.component === 'face')?.asset.id).toBe('face.scarred');
    expect(appearance.layers.find((layer) => layer.component === 'body')?.asset.id).toBe('body.standard');
    expect(appearance.layers.find((layer) => layer.component === 'skin-tone')?.asset.id).toBe('skin.base');
    expect(appearance.layers.some((layer) => layer.component === 'eyes')).toBe(false);
  });

  it('removes legacy facial layers when selecting a complete head and keeps independent hair', () => {
    const catalog = makeCatalog();
    const eye = catalog.categories.eyes[0];
    const hair = catalog.categories.hair[0];
    eye.compatibility = baseCompatibility;
    hair.compatibility = baseCompatibility;
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, hair.id, 'species.human');
    expect(appearance.layers.some((entry) => entry.component === 'eyes')).toBe(true);
    appearance = selectMiniatureComponent(appearance, catalog, 'face.default', 'species.human');
    expect(appearance.layers.some((entry) => entry.component === 'eyes')).toBe(false);
    expect(appearance.layers.some((entry) => entry.component === 'hair')).toBe(true);
  });

  it('adds and removes makeup independently while preserving structural eyes', () => {
    const catalog = makeCatalog();
    const eyeliner = catalog.categories.makeup[0];
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, eyeliner.id, 'species.human');
    expect(appearance.layers.find((entry) => entry.component === 'eyes')?.asset.id).toBe('eyes.default');
    expect(appearance.layers.find((entry) => entry.component === 'makeup')?.asset.id).toBe(eyeliner.id);
    appearance = removeMiniatureComponent(appearance, catalog, 'makeup', 'species.human');
    expect(appearance.layers.some((entry) => entry.component === 'makeup')).toBe(false);
    expect(appearance.layers.find((entry) => entry.component === 'eyes')?.asset.id).toBe('eyes.default');
  });

  it('applies only catalog-listed color variants and rejects unknown colors or equipment categories', () => {
    const catalog = makeCatalog();
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    const skinLayer = appearance.layers.find((layer) => layer.component === 'skin-tone')!;
    appearance = selectMiniatureColorVariant(appearance, catalog, skinLayer.id, 'skin.warm', 'species.human');
    expect(appearance.layers.find((layer) => layer.id === skinLayer.id)?.colors).toEqual({ skin: '#b9875c' });
    expect(() => selectMiniatureColorVariant(appearance, catalog, skinLayer.id, 'skin.impossible', 'species.human'))
      .toThrow(MiniatureAppearanceError);
    expect(captureError(() => selectMiniatureComponent(appearance, catalog, 'armor.leather', 'species.human')))
      .toMatchObject({ code: 'category-not-personalizable' });
    expect(captureError(() => selectMiniatureComponent(appearance, catalog, 'hair.pending', 'species.human')))
      .toMatchObject({ code: 'component-unavailable' });
  });

  it('preserves dependent layers when their parent is cleared', () => {
    const catalog = makeCatalog();
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, 'hair.short', 'species.human');
    appearance = removeMiniatureComponent(appearance, catalog, 'face', 'species.human');
    expect(appearance.layers.map((layer) => layer.component)).toEqual(['body', 'skin-tone', 'eyes', 'hair']);
    expect(getCompatibleMiniatureComponents(appearance, catalog, 'hair', 'species.human')).toEqual([]);
  });

  it('restores a catalog-derived default and reconciles body type and species changes without losing valid choices', () => {
    const catalog = makeCatalog();
    let appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, 'hair.short', 'species.human');
    appearance = selectMiniatureComponent(appearance, catalog, 'trait.human-mark', 'species.human');
    appearance = selectMiniatureBodyType(appearance, catalog, 'humanoid-small', 'species.human');
    expect(appearance.bodyTypeId).toBe('humanoid-small');
    expect(appearance.layers.map((layer) => layer.component)).toEqual(['skin-tone', 'face', 'eyes', 'hair', 'species-trait', 'body']);
    expect(appearance.layers.find((layer) => layer.component === 'body')?.asset.id).toBe('body.small');
    expect(appearance.layers.find((layer) => layer.component === 'face')?.asset.id).toBe('face.default');

    appearance = reconcileMiniatureAppearance(appearance, catalog, undefined);
    expect(appearance.layers.map((layer) => layer.component)).toEqual(['skin-tone', 'face', 'eyes', 'hair', 'species-trait', 'body']);
    const reset = restoreDefaultMiniatureAppearance(catalog, 'species.human', 'humanoid-small');
    expect(reset.bodyTypeId).toBe('humanoid-small');
    expect(reset.layers.map((layer) => layer.asset.id)).toEqual(['body.small', 'skin.base', 'face.default', 'hair.short', 'eyes.default']);
  });

  it('preserves stale references and colors for diagnosis or later catalog recovery', () => {
    const catalog = makeCatalog();
    const legacy = { formatVersion: 1 as const, layers: [] };
    expect(reconcileMiniatureAppearance(legacy, catalog, 'species.human')).toMatchObject({ bodyTypeId: 'humanoid-standard', layers: [] });
    const invalidLayer = { ...layer(item('asset.gone', 'accessory')), colors: { surface: '#aa33ff' } };
    const stale = reconcileMiniatureAppearance({ ...legacy, layers: [invalidLayer] }, catalog, 'species.human');
    expect(stale.layers).toEqual([invalidLayer]);
  });

  it('preserves registered components that become pending or incompatible', () => {
    const catalog = makeCatalog();
    const appearance = restoreDefaultMiniatureAppearance(catalog, 'species.human');
    const reference = appearance.layers.find((item) => item.component === 'hair')!;
    const pendingCatalog = structuredClone(catalog);
    pendingCatalog.categories.hair.find((item) => item.id === 'hair.short')!.artworkStatus = 'pending';
    expect(reconcileMiniatureAppearance(appearance, pendingCatalog, 'species.human').layers).toContainEqual(reference);
    const incompatible = reconcileMiniatureAppearance(appearance, catalog, 'species.dragonborn');
    expect(incompatible.layers).toContainEqual(reference);
  });
});
