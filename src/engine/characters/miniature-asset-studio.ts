import { MiniatureCatalog, MiniatureCatalogComponent, MiniaturePoint, validateMiniatureCatalog } from './miniature-catalog';

export const MINIATURE_ASSET_STUDIO_FORMAT_VERSION = 1 as const;
export const MINIATURE_ANATOMICAL_ANCHOR_NAMES = ['head', 'scalp', 'chin', 'chest', 'hip-left', 'hip-right', 'elbow-left', 'elbow-right',
  'wrist-left', 'wrist-right', 'knee-left', 'knee-right', 'ankle-left', 'ankle-right'] as const;

export interface MiniatureAssetAdjustment {
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  compatible: boolean;
  anchor?: string;
  order: number;
}

export interface MiniatureAssetStudioConfig {
  formatVersion: typeof MINIATURE_ASSET_STUDIO_FORMAT_VERSION;
  catalogFormatVersion: number;
  anchors: Record<string, Record<string, MiniaturePoint>>;
  assets: Record<string, Record<string, MiniatureAssetAdjustment>>;
  masks: Record<string, Record<string, { colorMasks?: Record<string, string | null>; bodyOcclusionMask?: string | null }>>;
}

export function emptyMiniatureAssetStudioConfig(catalog: MiniatureCatalog): MiniatureAssetStudioConfig {
  return { formatVersion: MINIATURE_ASSET_STUDIO_FORMAT_VERSION, catalogFormatVersion: catalog.formatVersion, anchors: {}, assets: {}, masks: {} };
}

export function validateMiniatureAssetStudioConfig(value: unknown, catalog: MiniatureCatalog): MiniatureAssetStudioConfig {
  if (!record(value) || value['formatVersion'] !== MINIATURE_ASSET_STUDIO_FORMAT_VERSION
    || value['catalogFormatVersion'] !== catalog.formatVersion || !record(value['anchors']) || !record(value['assets'])
    || value['masks'] !== undefined && !record(value['masks'])) {
    throw new Error('Configuração do Estúdio inválida ou incompatível com o catálogo.');
  }
  const bodies = new Map(catalog.categories.body.map((body) => [body.id, body]));
  const components = new Map(Object.values(catalog.categories).flat().map((component) => [component.id, component]));
  for (const [bodyId, points] of Object.entries(value['anchors'])) {
    const body = bodies.get(bodyId);
    if (!body || !record(points) || Object.entries(points).some(([name, point]) =>
      (!Object.hasOwn(body.anchors, name) && !catalog.standardAnchors.includes(name)
        && !MINIATURE_ANATOMICAL_ANCHOR_NAMES.includes(name as typeof MINIATURE_ANATOMICAL_ANCHOR_NAMES[number])) || !validPoint(point))) {
      throw new Error(`Âncoras inválidas para a base ${bodyId}.`);
    }
  }
  for (const [assetId, byBody] of Object.entries(value['assets'])) {
    if (!components.has(assetId) || !record(byBody)) throw new Error(`Asset desconhecido: ${assetId}.`);
    for (const [bodyId, adjustment] of Object.entries(byBody)) {
      const body = bodies.get(bodyId);
      const configuredPoints = (value['anchors'] as Record<string, Record<string, MiniaturePoint>>)[bodyId];
      if (!body || !validAdjustment(adjustment) || adjustment.anchor !== undefined
        && (!components.get(assetId)!.anchors[adjustment.anchor] || !body.anchors[adjustment.anchor] && !configuredPoints?.[adjustment.anchor])) {
        throw new Error(`Ajuste inválido para ${assetId} / ${bodyId}.`);
      }
    }
  }
  for (const [assetId, byBody] of Object.entries((value['masks'] ?? {}) as Record<string, unknown>)) {
    const component = components.get(assetId);
    if (!component || !record(byBody)) throw new Error(`Máscara associada a asset desconhecido: ${assetId}.`);
    for (const [bodyId, masks] of Object.entries(byBody)) {
      if (!bodies.has(bodyId) || !record(masks)
        || masks['bodyOcclusionMask'] !== undefined && masks['bodyOcclusionMask'] !== null
          && (component.category === 'body' || !catalog.availableImagePaths.includes(masks['bodyOcclusionMask'] as string))
        || masks['colorMasks'] !== undefined && (!record(masks['colorMasks']) || Object.entries(masks['colorMasks']).some(([slot, path]) =>
          !component.colorSlots || !Object.hasOwn(component.colorSlots, slot) || path !== null && !catalog.availableImagePaths.includes(path as string)))) {
        throw new Error(`Máscara inválida para ${assetId} / ${bodyId}.`);
      }
    }
  }
  return { ...structuredClone(value), masks: (value['masks'] ?? {}) as MiniatureAssetStudioConfig['masks'] } as unknown as MiniatureAssetStudioConfig;
}

export function applyMiniatureAssetStudioConfig(catalog: MiniatureCatalog, config: MiniatureAssetStudioConfig): MiniatureCatalog {
  const anchorsByBody = new Map(Object.entries(config.anchors));
  const categories = Object.fromEntries(Object.entries(catalog.categories).map(([category, components]) => [category,
    components.map((component) => applyComponent(component, anchorsByBody, config.assets, config.masks ?? {}))])) as MiniatureCatalog['categories'];
  return { ...catalog, categories };
}

function applyComponent(component: MiniatureCatalogComponent, anchorsByBody: Map<string, Record<string, MiniaturePoint>>,
  assets: MiniatureAssetStudioConfig['assets'], masks: MiniatureAssetStudioConfig['masks']): MiniatureCatalogComponent {
  const bodyAnchors = anchorsByBody.get(component.id);
  const assetAdjustments = assets[component.id];
  const maskAdjustments = masks[component.id];
  const anchors = bodyAnchors ? { ...component.anchors, ...bodyAnchors } : component.anchors;
  const studioMasksByBody: NonNullable<MiniatureCatalogComponent['studioMasksByBody']> = { ...component.studioMasksByBody };
  for (const [bodyId, adjustment] of Object.entries(maskAdjustments ?? {})) {
    const colorMasks = { ...(component.studioMasksByBody?.[bodyId]?.colorMasks ?? component.colorMasks) };
    let bodyOcclusionMask = component.studioMasksByBody?.[bodyId]?.bodyOcclusionMask ?? component.bodyOcclusionMask;
    for (const [slot, path] of Object.entries(adjustment.colorMasks ?? {})) {
      if (path === null) delete colorMasks[slot]; else colorMasks[slot] = path;
    }
    if (adjustment.bodyOcclusionMask !== undefined) bodyOcclusionMask = adjustment.bodyOcclusionMask ?? undefined;
    studioMasksByBody[bodyId] = { colorMasks, ...(adjustment.bodyOcclusionMask !== undefined ? { bodyOcclusionMask: adjustment.bodyOcclusionMask } : bodyOcclusionMask ? { bodyOcclusionMask } : {}) };
  }
  return { ...component, anchors, ...(assetAdjustments ? { studioAdjustments: { ...component.studioAdjustments, ...assetAdjustments } } : {}),
    ...(Object.keys(studioMasksByBody).length ? { studioMasksByBody } : {}) };
}

function validAdjustment(value: unknown): value is MiniatureAssetAdjustment {
  return record(value) && finiteRange(value['offsetX'], -.5, .5) && finiteRange(value['offsetY'], -.5, .5)
    && finiteRange(value['scale'], .05, 10) && finiteRange(value['rotation'], -180, 180)
    && finiteRange(value['opacity'], 0, 1) && typeof value['visible'] === 'boolean' && typeof value['compatible'] === 'boolean'
    && Number.isSafeInteger(value['order']) && (value['order'] as number) >= 0;
}

function validPoint(value: unknown): value is MiniaturePoint {
  return record(value) && finiteRange(value['x'], 0, 1) && finiteRange(value['y'], 0, 1);
}
function finiteRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function record(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
