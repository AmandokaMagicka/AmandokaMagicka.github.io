import { CharacterMiniatureAppearance, CharacterMiniatureLayer,
  MiniatureComponentType, createCharacterMiniatureAppearance, validateCharacterMiniatureAppearance } from './miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent, getMiniatureComponents, isMiniatureSelectionCompatible } from './miniature-catalog';

export const PERSONALIZABLE_MINIATURE_CATEGORIES = ['body', 'skin-tone', 'face', 'eyes', 'eyebrows', 'nose', 'mouth', 'makeup', 'hair', 'beard', 'species-trait', 'clothing', 'accessory'] as const;
export type PersonalizableMiniatureCategory = typeof PERSONALIZABLE_MINIATURE_CATEGORIES[number];

export class MiniatureAppearanceError extends Error {
  constructor(message: string, readonly code: 'component-not-found' | 'component-unavailable' | 'incompatible'
    | 'category-not-personalizable' | 'color-variant-not-found' | 'body-type-not-found' | 'invalid-appearance') {
    super(message);
    this.name = 'MiniatureAppearanceError';
  }
}

export function getCompatibleMiniatureComponents(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  category: PersonalizableMiniatureCategory,
  speciesId?: string,
  requestedBodyTypeId?: string,
  side?: 'left' | 'right',
): MiniatureCatalogComponent[] {
  const appearance = reconcileMiniatureAppearance(appearanceValue, catalog, speciesId, requestedBodyTypeId);
  const bodyTypeId = appearance.bodyTypeId ?? catalog.bodyTypes[0]?.id;
  if (!bodyTypeId) return [];
  const bodyLayer = appearance.layers.find((layer) => layer.component === 'body');
  const currentBody = bodyLayer && getMiniatureComponents(catalog, 'body').find((item) => item.id === bodyLayer.asset.id
    && item.asset.path === bodyLayer.asset.path && item.availability === 'available' && item.artworkStatus === 'available'
    && item.compatibility.bodyTypeIds.includes(bodyTypeId) && isSpeciesCompatible(item, speciesId));
  if (category !== 'body' && bodyLayer && !currentBody) return [];
  return getMiniatureComponents(catalog, category).filter((component) => {
    if (category === 'eyebrows' && component.side !== side) return false;
    if (component.availability !== 'available' || component.artworkStatus !== 'available') return false;
    const selectedBody = category === 'body' ? component : currentBody;
    const baseline = appearance.layers.filter((layer) => (layer.component !== category || category === 'eyebrows'
        && getMiniatureComponents(catalog, 'eyebrows').find((item) => item.id === layer.asset.id)?.side !== side)
      && isCurrentlySelectableLayer(layer, catalog, speciesId, bodyTypeId, selectedBody)).map((layer) => layer.asset.id);
    const proposed = pruneMissingDependencies([...baseline, component.id], catalog);
    return proposed.includes(component.id)
      && isMiniatureSelectionCompatible(catalog, proposed, speciesId ?? '__unknown_species__', bodyTypeId);
  });
}

export function selectMiniatureComponent(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  componentId: string,
  speciesId?: string,
  side?: 'left' | 'right',
): CharacterMiniatureAppearance {
  const appearance = reconcileMiniatureAppearance(appearanceValue, catalog, speciesId);
  const component = getMiniatureComponents(catalog).find((item) => item.id === componentId);
  if (!component) throw new MiniatureAppearanceError(`Componente inexistente: ${componentId}.`, 'component-not-found');
  if (!isPersonalizableCategory(component.category)) {
    throw new MiniatureAppearanceError(`A categoria ${component.category} não pode ser personalizada nesta etapa.`, 'category-not-personalizable');
  }
  if (component.availability !== 'available' || component.artworkStatus !== 'available') {
    throw new MiniatureAppearanceError(`O componente ${component.name} ainda não possui arte disponível.`, 'component-unavailable');
  }
  const targetSide = component.category === 'eyebrows' ? side ?? component.side : undefined;
  if (component.category === 'eyebrows' && (!targetSide || component.side !== targetSide)) {
    throw new MiniatureAppearanceError('A arte não corresponde ao lado da sobrancelha selecionado.', 'incompatible');
  }
  const options = getCompatibleMiniatureComponents(appearance, catalog, component.category, speciesId, undefined, targetSide);
  if (!options.some((option) => option.id === component.id)) {
    throw new MiniatureAppearanceError(`O componente ${component.name} não é compatível com a aparência atual.`, 'incompatible');
  }

  const previous = appearance.layers.find((layer) => layer.component === component.category
    && (component.category !== 'eyebrows' || getMiniatureComponents(catalog, 'eyebrows').find((item) => item.id === layer.asset.id)?.side === targetSide));
  const keptLayers = appearance.layers.filter((layer) => !(component.category === 'face'
      && ['eyes', 'eyebrows', 'nose', 'mouth'].includes(layer.component))
    && (layer.component !== component.category
      || component.category === 'eyebrows' && getMiniatureComponents(catalog, 'eyebrows').find((item) => item.id === layer.asset.id)?.side !== targetSide));
  const layer: CharacterMiniatureLayer = {
    id: previous?.id ?? stableLayerId(component.category, keptLayers),
    component: component.category,
    asset: { id: component.id, ...component.asset },
    order: previous?.order ?? uniqueOrder(component.order, keptLayers),
    ...(previous?.asset.id === component.id && previous.colors ? { colors: previous.colors } : {}),
  };
  return reconcileMiniatureAppearance({ ...appearance, layers: [...keptLayers, layer] }, catalog, speciesId);
}

export function selectMiniatureColorVariant(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  layerId: string,
  variantId: string,
  speciesId?: string,
): CharacterMiniatureAppearance {
  const appearance = reconcileMiniatureAppearance(appearanceValue, catalog, speciesId);
  const index = appearance.layers.findIndex((layer) => layer.id === layerId);
  if (index < 0) throw new MiniatureAppearanceError(`Camada de miniatura inexistente: ${layerId}.`, 'component-not-found');
  const layer = appearance.layers[index];
  const component = getMiniatureComponents(catalog).find((item) => item.id === layer.asset.id);
  const variant = component?.colorVariants?.find((item) => item.id === variantId);
  if (!component || !variant || Object.keys(variant.colors).some((slot) => !component.colorSlots || !Object.hasOwn(component.colorSlots, slot))) {
    throw new MiniatureAppearanceError(`Variação de cor inexistente para ${layer.asset.id}: ${variantId}.`, 'color-variant-not-found');
  }
  const layers = [...appearance.layers];
  layers[index] = { ...layer, colors: { ...variant.colors } };
  return { ...appearance, layers };
}

export function removeMiniatureComponent(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  category: PersonalizableMiniatureCategory,
  speciesId?: string,
  side?: 'left' | 'right',
): CharacterMiniatureAppearance {
  const appearance = reconcileMiniatureAppearance(appearanceValue, catalog, speciesId);
  if (category === 'eyebrows' && side) {
    const ids = new Set(getMiniatureComponents(catalog, 'eyebrows').filter((component) => component.side === side).map((component) => component.id));
    return reconcileMiniatureAppearance({ ...appearance, layers: appearance.layers.filter((layer) => !ids.has(layer.asset.id)) }, catalog, speciesId);
  }
  return reconcileMiniatureAppearance({ ...appearance,
    layers: appearance.layers.filter((layer) => layer.component !== category) }, catalog, speciesId);
}

export function selectMiniatureBodyType(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  bodyTypeId: string,
  speciesId?: string,
): CharacterMiniatureAppearance {
  if (!catalog.bodyTypes.some((bodyType) => bodyType.id === bodyTypeId)) {
    throw new MiniatureAppearanceError(`Tipo de corpo inexistente: ${bodyTypeId}.`, 'body-type-not-found');
  }
  const appearance = reconcileMiniatureAppearance(appearanceValue, catalog, speciesId, bodyTypeId);
  const bodyLayer = appearance.layers.find((layer) => layer.component === 'body');
  const currentBody = bodyLayer && getMiniatureComponents(catalog, 'body').find((component) => component.id === bodyLayer.asset.id
    && component.asset.path === bodyLayer.asset.path && component.availability === 'available' && component.artworkStatus === 'available'
    && isSpeciesCompatible(component, speciesId) && component.compatibility.bodyTypeIds.includes(bodyTypeId));
  if (!bodyLayer || currentBody) return appearance;
  const replacement = getCompatibleMiniatureComponents(appearance, catalog, 'body', speciesId, bodyTypeId)[0];
  // Changing body type is an explicit user replacement. If no base art is available,
  // keep the old reference so the compositor can report it without losing its data.
  return replacement ? selectMiniatureComponent(appearance, catalog, replacement.id, speciesId) : appearance;
}

export function restoreDefaultMiniatureAppearance(
  catalog: MiniatureCatalog,
  speciesId?: string,
  bodyTypeId = catalog.bodyTypes[0]?.id,
): CharacterMiniatureAppearance {
  if (!bodyTypeId || !catalog.bodyTypes.some((bodyType) => bodyType.id === bodyTypeId)) {
    throw new MiniatureAppearanceError(`Tipo de corpo inexistente: ${bodyTypeId ?? ''}.`, 'body-type-not-found');
  }
  let appearance: CharacterMiniatureAppearance = { ...createCharacterMiniatureAppearance(), bodyTypeId };
  for (const category of ['body', 'skin-tone', 'face', 'hair', 'eyes', 'eyebrows', 'nose', 'mouth'] as const) {
    const sides: Array<'left' | 'right' | undefined> = category === 'eyebrows' ? ['left', 'right'] : [undefined];
    for (const side of sides) {
      const available = getCompatibleMiniatureComponents(appearance, catalog, category, speciesId, bodyTypeId, side);
      if (available[0]) appearance = selectMiniatureComponent(appearance, catalog, available[0].id, speciesId, side);
    }
  }
  return appearance;
}

/** Reconciles against current catalog data and preserves each choice that remains valid. */
export function reconcileMiniatureAppearance(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  speciesId?: string,
  requestedBodyTypeId?: string,
): CharacterMiniatureAppearance {
  let appearance: CharacterMiniatureAppearance;
  try { appearance = validateCharacterMiniatureAppearance(appearanceValue); }
  catch (error) { throw new MiniatureAppearanceError(error instanceof Error ? error.message : 'Configuração visual inválida.', 'invalid-appearance'); }

  const bodyTypeId = requestedBodyTypeId ?? appearance.bodyTypeId ?? catalog.bodyTypes[0]?.id;
  if (!bodyTypeId || !catalog.bodyTypes.some((bodyType) => bodyType.id === bodyTypeId)) {
    throw new MiniatureAppearanceError(`Tipo de corpo inexistente: ${bodyTypeId ?? ''}.`, 'body-type-not-found');
  }

  const layers = appearance.layers.flatMap((layer): CharacterMiniatureLayer[] => {
    if (layer.component === 'eyebrows' && layer.asset.id === 'miniature.eyebrows.angular-stern') {
      const sideComponents = getMiniatureComponents(catalog, 'eyebrows').filter((item) => item.side === 'left' || item.side === 'right');
      if (sideComponents.length !== 2 || sideComponents.some((item) => item.availability !== 'available' || item.artworkStatus !== 'available')) return [layer];
      return sideComponents.map((item, index) => ({ id: index === 0 ? layer.id : `${layer.id}:right`, component: 'eyebrows',
        asset: { id: item.id, ...item.asset }, order: index === 0 ? layer.order : uniqueOrder(layer.order + 1, appearance.layers),
        ...(layer.colors ? { colors: layer.colors } : {}) }));
    }
    // Keep structurally valid references even when today's catalog cannot render them.
    // The compositor reports the problem; a later catalog can restore the original art.
    return [layer];
  });
  return { ...appearance, bodyTypeId, layers };
}

function isCurrentlySelectableLayer(
  layer: CharacterMiniatureLayer,
  catalog: MiniatureCatalog,
  speciesId: string | undefined,
  bodyTypeId: string,
  body: MiniatureCatalogComponent | undefined,
): boolean {
  const component = getMiniatureComponents(catalog).find((item) => item.id === layer.asset.id);
  if (!component || component.category !== layer.component || component.asset.path !== layer.asset.path
    || component.asset.format !== layer.asset.format || component.asset.transparency !== layer.asset.transparency
    || component.availability !== 'available' || component.artworkStatus !== 'available'
    || !isSpeciesCompatible(component, speciesId) || !component.compatibility.bodyTypeIds.includes(bodyTypeId)) return false;
  const adjustment = body && component.studioAdjustments?.[body.id];
  return adjustment?.compatible !== false && adjustment?.visible !== false
    && (!body || !component.headFits || Boolean(component.headFits[body.id])
      || catalog.standardAnchors.some((name) => component.anchors[name] && body.anchors[name]));
}

function pruneMissingDependencies(componentIds: readonly string[], catalog: MiniatureCatalog): string[] {
  const components = new Map(getMiniatureComponents(catalog).map((component) => [component.id, component]));
  let selected = [...new Set(componentIds)];
  let changed = true;
  while (changed) {
    changed = false;
    const next = selected.filter((id) => components.get(id)?.compatibility.requiresComponentIds.every((required) => selected.includes(required)));
    if (next.length !== selected.length) { selected = next; changed = true; }
  }
  return selected;
}

function isSpeciesCompatible(component: MiniatureCatalogComponent, speciesId?: string): boolean {
  return component.compatibility.speciesIds.includes('*')
    || speciesId !== undefined && component.compatibility.speciesIds.includes(speciesId);
}

function uniqueOrder(preferred: number, layers: readonly CharacterMiniatureLayer[]): number {
  const used = new Set(layers.map((layer) => layer.order));
  if (!used.has(preferred)) return preferred;
  let next = Math.max(preferred, ...used) + 1;
  while (used.has(next)) next++;
  return next;
}

function stableLayerId(category: MiniatureComponentType, layers: readonly CharacterMiniatureLayer[]): string {
  const base = `miniature-layer.${category}`;
  if (!layers.some((layer) => layer.id === base)) return base;
  let suffix = 2;
  while (layers.some((layer) => layer.id === `${base}.${suffix}`)) suffix++;
  return `${base}.${suffix}`;
}

function isPersonalizableCategory(category: MiniatureComponentType): category is PersonalizableMiniatureCategory {
  return (PERSONALIZABLE_MINIATURE_CATEGORIES as readonly string[]).includes(category);
}
