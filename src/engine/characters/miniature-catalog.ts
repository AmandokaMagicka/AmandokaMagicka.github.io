import { MINIATURE_COMPONENT_TYPES, MiniatureComponentType } from './miniature-appearance';

export const MINIATURE_CATALOG_FORMAT_VERSION = 1 as const;
export const MINIATURE_CANVAS_SIZE = 1024 as const;

export interface MiniaturePoint { x: number; y: number }
export interface MiniatureBodyType { id: string; name: string }
export interface MiniatureColorVariant { id: string; name: string; colors: Record<string, string> }
export type MiniatureEquipmentCatalogCategory = 'equipment' | 'weapons' | 'armor' | 'shields' | 'tools';
export interface MiniatureEquipmentReference { category: MiniatureEquipmentCatalogCategory; id: string }
export interface MiniatureHeadFit { anchor: string; scale: number; offsetX: number; offsetY: number; perspective: 'three-quarter-right'; assetPath?: string }
export interface MiniatureComponentAdjustment {
  offsetX: number; offsetY: number; scale: number; rotation: number; opacity: number; visible: boolean; compatible: boolean; order: number;
  anchor?: string;
}

export interface MiniatureCatalogComponent {
  id: string;
  name: string;
  category: MiniatureComponentType;
  side?: 'left' | 'right';
  asset: { path: string; format: 'png'; transparency: 'alpha' };
  order: number;
  availability: 'available' | 'pending';
  artworkStatus: 'available' | 'pending';
  dimensions: { width: number; height: number };
  position: MiniaturePoint;
  scale?: number;
  headFits?: Record<string, MiniatureHeadFit>;
  /** Development studio overrides, persisted as a separate versioned overlay. */
  studioAdjustments?: Record<string, MiniatureComponentAdjustment>;
  studioMasksByBody?: Record<string, { colorMasks: Record<string, string>; bodyOcclusionMask?: string | null }>;
  anchors: Record<string, MiniaturePoint>;
  compatibility: {
    speciesIds: string[];
    bodyTypeIds: string[];
    requiresComponentIds: string[];
  };
  /** Reserved RGB source pixels in the PNG for precise, alpha-preserving recoloring. */
  colorSlots?: Record<string, string>;
  /** Full-canvas PNG alpha masks registered to this exact artwork. */
  colorMasks?: Record<string, string>;
  /** Alpha mask hiding matching pixels of the selected body beneath this component. */
  bodyOcclusionMask?: string;
  /** Pixel recoloring mode for each declared slot. */
  colorSlotModes?: Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>;
  colorVariants?: MiniatureColorVariant[];
  /** Exact SRD item references represented by this visual-only component. */
  equipmentRefs?: MiniatureEquipmentReference[];
}

export interface MiniatureCatalog {
  formatVersion: typeof MINIATURE_CATALOG_FORMAT_VERSION;
  coordinateSystem: {
    canvasWidth: typeof MINIATURE_CANVAS_SIZE;
    canvasHeight: typeof MINIATURE_CANVAS_SIZE;
    unit: 'px';
    anchorUnit: 'normalized';
    origin: 'top-left';
  };
  standardAnchors: string[];
  availableImagePaths: string[];
  bodyTypes: MiniatureBodyType[];
  categories: Record<MiniatureComponentType, MiniatureCatalogComponent[]>;
  incompatibilities: Array<{ componentIds: [string, string] }>;
}

export interface MiniatureCatalogReferences {
  speciesIds: ReadonlySet<string>;
  equipmentRefs?: ReadonlySet<string>;
}

export function validateMiniatureCatalog(value: unknown, references: MiniatureCatalogReferences): MiniatureCatalog {
  if (!isRecord(value) || value['formatVersion'] !== MINIATURE_CATALOG_FORMAT_VERSION
    || !isRecord(value['coordinateSystem']) || value['coordinateSystem']['canvasWidth'] !== MINIATURE_CANVAS_SIZE
    || value['coordinateSystem']['canvasHeight'] !== MINIATURE_CANVAS_SIZE || value['coordinateSystem']['unit'] !== 'px'
    || value['coordinateSystem']['anchorUnit'] !== 'normalized' || value['coordinateSystem']['origin'] !== 'top-left'
    || !isIdList(value['standardAnchors']) || value['standardAnchors'].length === 0
    || new Set(value['standardAnchors']).size !== value['standardAnchors'].length
    || !Array.isArray(value['availableImagePaths']) || !value['availableImagePaths'].every(validAssetPath)
    || new Set(value['availableImagePaths']).size !== value['availableImagePaths'].length
    || !Array.isArray(value['bodyTypes']) || !isRecord(value['categories']) || !Array.isArray(value['incompatibilities'])) {
    throw new Error('Catálogo de miniaturas inválido ou incompatível.');
  }

  const bodyTypes = new Set<string>();
  for (const bodyType of value['bodyTypes']) {
    if (!isRecord(bodyType) || !validStableId(bodyType['id']) || bodyTypes.has(bodyType['id']) || !validText(bodyType['name'])) {
      throw new Error('Tipo de corpo inválido ou duplicado no catálogo de miniaturas.');
    }
    bodyTypes.add(bodyType['id']);
  }
  if (!bodyTypes.size) throw new Error('O catálogo de miniaturas precisa declarar tipos de corpo.');

  const categories = value['categories'];
  const categoryKeys = Object.keys(categories);
  if (categoryKeys.length !== MINIATURE_COMPONENT_TYPES.length
    || MINIATURE_COMPONENT_TYPES.some((category) => !Array.isArray(categories[category]))) {
    throw new Error(`O catálogo deve declarar exatamente as ${MINIATURE_COMPONENT_TYPES.length} categorias de miniatura.`);
  }

  const ids = new Set<string>();
  const availableImagePaths = new Set(value['availableImagePaths'] as string[]);
  const components = new Map<string, MiniatureCatalogComponent>();
  for (const category of MINIATURE_COMPONENT_TYPES) {
    for (const component of categories[category] as unknown[]) {
      validateComponent(component, category, references, bodyTypes, new Set(value['standardAnchors'] as string[]), availableImagePaths, ids);
      const typedComponent = component as unknown as MiniatureCatalogComponent;
      components.set(typedComponent.id, typedComponent);
    }
  }

  const colorVariantIds = new Set<string>();
  const declaredAvailableImages = new Set<string>();
  for (const component of components.values()) {
    if (component.artworkStatus === 'available') {
      declaredAvailableImages.add(component.asset.path);
      for (const fit of Object.values(component.headFits ?? {})) if (fit.assetPath) declaredAvailableImages.add(fit.assetPath);
      for (const path of Object.values(component.colorMasks ?? {})) declaredAvailableImages.add(path);
      if (component.bodyOcclusionMask) declaredAvailableImages.add(component.bodyOcclusionMask);
      for (const masks of Object.values(component.studioMasksByBody ?? {})) {
        for (const path of Object.values(masks.colorMasks)) declaredAvailableImages.add(path);
        if (masks.bodyOcclusionMask) declaredAvailableImages.add(masks.bodyOcclusionMask);
      }
    }
    for (const variant of component.colorVariants ?? []) {
      if (colorVariantIds.has(variant.id)) throw new Error(`Identificador de variação de cor duplicado: ${variant.id}.`);
      colorVariantIds.add(variant.id);
    }
    if (component.equipmentRefs) {
      const referenceKeys = component.equipmentRefs.map((reference) => `${reference.category}:${reference.id}`);
      if (new Set(referenceKeys).size !== referenceKeys.length
        || references.equipmentRefs && referenceKeys.some((key) => !references.equipmentRefs!.has(key))) {
        throw new Error(`Referência de equipamento ausente ou duplicada no componente ${component.id}.`);
      }
      const expectedCategory: Partial<Record<MiniatureComponentType, readonly MiniatureEquipmentCatalogCategory[]>> = {
        clothing: ['equipment'], armor: ['armor'], weapon: ['weapons', 'equipment'], shield: ['shields'], accessory: ['equipment', 'tools'],
      };
      if (!expectedCategory[component.category]
        || component.equipmentRefs.some((reference) => !expectedCategory[component.category]!.includes(reference.category))) {
        throw new Error(`Categoria de equipamento incompatível com o componente ${component.id}.`);
      }
    }
    for (const requiredId of component.compatibility.requiresComponentIds) {
      if (!components.has(requiredId)) throw new Error(`Componente requerido inexistente: ${component.id} -> ${requiredId}.`);
      if (requiredId === component.id) throw new Error(`Componente não pode exigir a si mesmo: ${component.id}.`);
    }
  }
  for (const component of components.values()) {
    for (const [bodyId, adjustment] of Object.entries(component.studioAdjustments ?? {})) {
      const body = components.get(bodyId);
      if (!body || body.category !== 'body' || adjustment.anchor !== undefined
        && (!component.anchors[adjustment.anchor] || !body.anchors[adjustment.anchor])) {
        throw new Error(`Ajuste de Estúdio inválido: ${component.id} / ${bodyId}.`);
      }
    }
    for (const [bodyId, masks] of Object.entries(component.studioMasksByBody ?? {})) {
      const body = components.get(bodyId);
      if (!body || body.category !== 'body'
        || Object.values(masks.colorMasks).some((path) => !availableImagePaths.has(path))
        || masks.bodyOcclusionMask !== undefined && masks.bodyOcclusionMask !== null
          && (component.category === 'body' || !availableImagePaths.has(masks.bodyOcclusionMask))) {
        throw new Error(`Máscara de Estúdio inválida: ${component.id} / ${bodyId}.`);
      }
    }
  }
  if (declaredAvailableImages.size !== availableImagePaths.size
    || [...availableImagePaths].some((path) => !declaredAvailableImages.has(path))) {
    throw new Error('Manifesto de imagens disponíveis não corresponde às artes dos componentes.');
  }

  const incompatibilityPairs = new Set<string>();
  for (const item of value['incompatibilities']) {
    if (!isRecord(item) || !Array.isArray(item['componentIds']) || item['componentIds'].length !== 2) {
      throw new Error('Regra de incompatibilidade de componentes inválida.');
    }
    const [first, second] = item['componentIds'];
    if (typeof first !== 'string' || typeof second !== 'string' || first === second || !components.has(first) || !components.has(second)) {
      throw new Error(`Referência inválida na regra de incompatibilidade: ${String(first)} / ${String(second)}.`);
    }
    const pairKey = [first, second].sort().join('|');
    if (incompatibilityPairs.has(pairKey)) throw new Error(`Regra de incompatibilidade duplicada: ${pairKey}.`);
    incompatibilityPairs.add(pairKey);
  }
  for (const component of components.values()) for (const requiredId of component.compatibility.requiresComponentIds) {
    if (incompatibilityPairs.has([component.id, requiredId].sort().join('|'))) {
      throw new Error(`Componente ${component.id} exige um componente incompatível: ${requiredId}.`);
    }
  }
  for (const component of components.values()) for (const [bodyId, fit] of Object.entries(component.headFits ?? {})) {
    const body = components.get(bodyId);
    if (!body || body.category !== 'body' || !body.anchors[fit.anchor] || !component.anchors[fit.anchor]) {
      throw new Error(`Encaixe anatômico inválido: ${component.id} / ${bodyId}.`);
    }
  }

  return value as unknown as MiniatureCatalog;
}

export function getMiniatureComponents(catalog: MiniatureCatalog, category?: MiniatureComponentType): MiniatureCatalogComponent[] {
  const components = category ? [...catalog.categories[category]] : MINIATURE_COMPONENT_TYPES.flatMap((key) => [...catalog.categories[key]]);
  return components.sort((first, second) => first.order - second.order || first.id.localeCompare(second.id));
}

/** Checks a proposed set of purely visual components against the catalog's data rules. */
export function isMiniatureSelectionCompatible(
  catalog: MiniatureCatalog,
  componentIds: readonly string[],
  speciesId: string,
  bodyTypeId: string,
): boolean {
  const components = new Map(getMiniatureComponents(catalog).map((component) => [component.id, component]));
  const uniqueIds = new Set(componentIds);
  if (uniqueIds.size !== componentIds.length || !catalog.bodyTypes.some((bodyType) => bodyType.id === bodyTypeId)) return false;
  const selected = [...uniqueIds].map((id) => components.get(id));
  if (selected.some((component) => !component || component.availability !== 'available' || component.artworkStatus !== 'available')) return false;
  const items = selected as MiniatureCatalogComponent[];
  const body = items.find((component) => component.category === 'body');
  for (const component of items) {
    const { speciesIds, bodyTypeIds, requiresComponentIds } = component.compatibility;
    if ((!speciesIds.includes('*') && !speciesIds.includes(speciesId)) || !bodyTypeIds.includes(bodyTypeId)
      || requiresComponentIds.some((requiredId) => !uniqueIds.has(requiredId))
      || body && component.category !== 'body' && component.headFits && !component.headFits[body.id]
      || body && component.category !== 'body' && !component.headFits?.[body.id]
        && !catalog.standardAnchors.some((name) => component.anchors[name] && body.anchors[name])) return false;
    if (body) {
      const adjustment = component.studioAdjustments?.[body.id];
      if (adjustment?.compatible === false || adjustment?.visible === false) return false;
    }
  }
  if (items.filter((component) => component.category === 'body').length > 1) return false;
  return catalog.incompatibilities.every(({ componentIds: pair }) => !(uniqueIds.has(pair[0]) && uniqueIds.has(pair[1])));
}

function validateComponent(
  value: unknown,
  category: MiniatureComponentType,
  references: MiniatureCatalogReferences,
  bodyTypes: ReadonlySet<string>,
  standardAnchors: ReadonlySet<string>,
  availableImagePaths: ReadonlySet<string>,
  ids: Set<string>,
): void {
  if (!isRecord(value) || !validStableId(value['id']) || ids.has(value['id']) || !validText(value['name'])
    || value['category'] !== category || value['side'] !== undefined && (category !== 'eyebrows' || !['left', 'right'].includes(value['side'] as string))
    || !isRecord(value['asset']) || !validAssetPath(value['asset']['path'])
    || value['asset']['format'] !== 'png' || value['asset']['transparency'] !== 'alpha'
    || !Number.isSafeInteger(value['order']) || (value['order'] as number) < 0
    || !['available', 'pending'].includes(value['availability'] as string)
    || !['available', 'pending'].includes(value['artworkStatus'] as string)
    || value['artworkStatus'] === 'available' && !availableImagePaths.has(value['asset']['path'] as string)
    || value['artworkStatus'] === 'pending' && availableImagePaths.has(value['asset']['path'] as string)
    || value['scale'] !== undefined && (typeof value['scale'] !== 'number' || !Number.isFinite(value['scale']) || value['scale'] <= 0 || value['scale'] > 1)
    || value['headFits'] !== undefined && (!isRecord(value['headFits']) || !Object.keys(value['headFits']).length
      || Object.entries(value['headFits']).some(([bodyId, fit]) => !validStableId(bodyId) || !isRecord(fit)
        || typeof fit['anchor'] !== 'string' || !standardAnchors.has(fit['anchor'])
        || typeof fit['scale'] !== 'number' || !Number.isFinite(fit['scale']) || fit['scale'] <= 0 || fit['scale'] > 1
        || typeof fit['offsetX'] !== 'number' || !Number.isFinite(fit['offsetX']) || Math.abs(fit['offsetX']) > .25
        || typeof fit['offsetY'] !== 'number' || !Number.isFinite(fit['offsetY']) || Math.abs(fit['offsetY']) > .25
        || fit['assetPath'] !== undefined && (!validAssetPath(fit['assetPath']) || !availableImagePaths.has(fit['assetPath'] as string))
        || fit['perspective'] !== 'three-quarter-right'))
    || !isRecord(value['dimensions']) || value['dimensions']['width'] !== MINIATURE_CANVAS_SIZE
    || value['dimensions']['height'] !== MINIATURE_CANVAS_SIZE || !isPoint(value['position'])
    || !isRecord(value['anchors']) || Object.keys(value['anchors']).length === 0
    || Object.entries(value['anchors']).some(([anchor, point]) => !standardAnchors.has(anchor) || !isPoint(point))
    || !isRecord(value['compatibility']) || !isSpeciesList(value['compatibility']['speciesIds'])
    || !isIdList(value['compatibility']['bodyTypeIds']) || !isIdList(value['compatibility']['requiresComponentIds'])
    || value['compatibility']['speciesIds'].length === 0 || value['compatibility']['bodyTypeIds'].length === 0
    || new Set(value['compatibility']['speciesIds']).size !== value['compatibility']['speciesIds'].length
    || new Set(value['compatibility']['bodyTypeIds']).size !== value['compatibility']['bodyTypeIds'].length
    || new Set(value['compatibility']['requiresComponentIds']).size !== value['compatibility']['requiresComponentIds'].length
    || value['compatibility']['speciesIds'].some((id) => id !== '*' && !references.speciesIds.has(id))
    || value['compatibility']['speciesIds'].includes('*') && value['compatibility']['speciesIds'].length !== 1
    || value['compatibility']['bodyTypeIds'].some((id) => !bodyTypes.has(id))
    || value['colorSlots'] !== undefined && !validColorSlots(value['colorSlots'])
    || value['bodyOcclusionMask'] !== undefined && (category === 'body' || !validAssetPath(value['bodyOcclusionMask'])
      || value['artworkStatus'] === 'available' && !availableImagePaths.has(value['bodyOcclusionMask'] as string)
      || value['artworkStatus'] === 'pending' && availableImagePaths.has(value['bodyOcclusionMask'] as string))
    || value['colorMasks'] !== undefined && (!isRecord(value['colorMasks']) || !Object.keys(value['colorMasks']).length
      || Object.entries(value['colorMasks']).some(([slot, path]) => !isRecord(value['colorSlots'])
        || !Object.hasOwn(value['colorSlots'], slot) || !validAssetPath(path)
        || value['artworkStatus'] === 'available' && !availableImagePaths.has(path as string)
        || value['artworkStatus'] === 'pending' && availableImagePaths.has(path as string))
      || isRecord(value['headFits']) && Object.values(value['headFits']).some((fit) => isRecord(fit) && fit['assetPath'] !== undefined))
    || value['studioAdjustments'] !== undefined && (!isRecord(value['studioAdjustments']) || Object.entries(value['studioAdjustments']).some(([bodyId, adjustment]) =>
      !validStableId(bodyId) || !isStudioAdjustment(adjustment, standardAnchors)))
    || value['studioMasksByBody'] !== undefined && (!isRecord(value['studioMasksByBody']) || Object.entries(value['studioMasksByBody']).some(([bodyId, masks]) =>
      !validStableId(bodyId) || !isStudioMasks(masks, category, value['colorSlots'], availableImagePaths)))
    || value['colorSlotModes'] !== undefined && (!isRecord(value['colorSlotModes'])
      || Object.entries(value['colorSlotModes']).some(([slot, mode]) => !validStableId(slot)
        || !['exact', 'shaded-skin', 'shaded-iris'].includes(mode as string)
        || !isRecord(value['colorSlots']) || !Object.hasOwn(value['colorSlots'], slot)))
    || value['colorVariants'] !== undefined && (!validColorVariants(value['colorVariants'])
      || !isRecord(value['colorSlots']) || value['colorVariants'].some((variant) =>
        Object.keys(variant['colors']).some((slot) => !Object.hasOwn(value['colorSlots'] as object, slot))))
    || value['equipmentRefs'] !== undefined && !validEquipmentReferences(value['equipmentRefs'])) {
    throw new Error(`Componente inválido ou identificador duplicado na categoria ${category}.`);
  }
  ids.add(value['id']);
}

function validEquipmentReferences(value: unknown): value is MiniatureEquipmentReference[] {
  return Array.isArray(value) && value.length > 0 && value.every((reference) => isRecord(reference)
    && ['equipment', 'weapons', 'armor', 'shields', 'tools'].includes(reference['category'] as string)
    && validStableId(reference['id']));
}

function validColorVariants(value: unknown): value is MiniatureColorVariant[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const variant of value) {
    if (!isRecord(variant) || !validStableId(variant['id']) || ids.has(variant['id']) || !validText(variant['name'])
      || !isRecord(variant['colors']) || Object.keys(variant['colors']).length === 0
      || Object.entries(variant['colors']).some(([slot, color]) => !validStableId(slot)
        || typeof color !== 'string' || !/^#[\da-fA-F]{6}$/.test(color))) return false;
    ids.add(variant['id']);
  }
  return true;
}

function isStudioAdjustment(value: unknown, anchors: ReadonlySet<string>): value is MiniatureComponentAdjustment {
  return isRecord(value) && typeof value['offsetX'] === 'number' && Number.isFinite(value['offsetX']) && Math.abs(value['offsetX']) <= .5
    && typeof value['offsetY'] === 'number' && Number.isFinite(value['offsetY']) && Math.abs(value['offsetY']) <= .5
    && typeof value['scale'] === 'number' && Number.isFinite(value['scale']) && value['scale'] >= .05 && value['scale'] <= 10
    && typeof value['rotation'] === 'number' && Number.isFinite(value['rotation']) && Math.abs(value['rotation']) <= 180
    && typeof value['opacity'] === 'number' && Number.isFinite(value['opacity']) && value['opacity'] >= 0 && value['opacity'] <= 1
    && typeof value['visible'] === 'boolean' && typeof value['compatible'] === 'boolean'
    && Number.isSafeInteger(value['order']) && (value['order'] as number) >= 0
    && (value['anchor'] === undefined || typeof value['anchor'] === 'string' && anchors.has(value['anchor']));
}

function isStudioMasks(value: unknown, category: MiniatureComponentType, colorSlots: unknown, availableImages: ReadonlySet<string>): boolean {
  return isRecord(value) && isRecord(value['colorMasks'])
    && Object.entries(value['colorMasks']).every(([slot, path]) => isRecord(colorSlots) && Object.hasOwn(colorSlots, slot)
      && typeof path === 'string' && availableImages.has(path))
    && (value['bodyOcclusionMask'] === undefined || value['bodyOcclusionMask'] === null
      || category !== 'body' && typeof value['bodyOcclusionMask'] === 'string' && availableImages.has(value['bodyOcclusionMask']));
}

function validColorSlots(value: unknown): value is Record<string, string> {
  if (!isRecord(value)) return false;
  const sourceColors = Object.values(value);
  if (!Object.keys(value).every(validStableId) || sourceColors.some((color) => typeof color !== 'string' || !/^#[\da-fA-F]{6}$/.test(color))) return false;
  const colorValues = sourceColors as string[];
  return new Set(colorValues.map((color) => color.toLowerCase())).size === colorValues.length;
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(validStableId);
}

function isSpeciesList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => id === '*' || validStableId(id));
}

function isPoint(value: unknown): value is MiniaturePoint {
  return isRecord(value) && typeof value['x'] === 'number' && Number.isFinite(value['x'])
    && value['x'] >= 0 && value['x'] <= 1 && typeof value['y'] === 'number' && Number.isFinite(value['y'])
    && value['y'] >= 0 && value['y'] <= 1;
}

function validAssetPath(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('assets/miniatures/components/') && value.endsWith('.png')
    && !value.includes('..') && !/[\\?#]/.test(value);
}

function validStableId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9._:-]{0,127}$/.test(value);
}

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
