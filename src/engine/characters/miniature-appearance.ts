/** Visual-only character miniature configuration. It has no mechanical effects. */
export const CHARACTER_MINIATURE_FORMAT_VERSION = 1 as const;

export const MINIATURE_COMPONENT_TYPES = [
  'body', 'skin-tone', 'face', 'eyes', 'eyebrows', 'nose', 'mouth', 'hair', 'beard', 'species-trait',
  'clothing', 'armor', 'weapon', 'shield', 'accessory', 'makeup',
] as const;

export type MiniatureComponentType = typeof MINIATURE_COMPONENT_TYPES[number];

/** A relative URL to a future static PNG asset with an alpha channel. */
export interface MiniaturePngAsset {
  id: string;
  path: string;
  format: 'png';
  transparency: 'alpha';
}

/** One independently replaceable image layer in a full-body composition. */
export interface CharacterMiniatureLayer {
  id: string;
  component: MiniatureComponentType;
  asset: MiniaturePngAsset;
  /** Explicit back-to-front order; lower values are painted first. */
  order: number;
  /** Stable color-slot IDs mapped to CSS hex colors, where the asset supports tinting. */
  colors?: Record<string, string>;
}

export interface CharacterMiniatureAppearance {
  formatVersion: typeof CHARACTER_MINIATURE_FORMAT_VERSION;
  /** Optional to preserve v1 appearance configurations created before body type selection. */
  bodyTypeId?: string;
  layers: CharacterMiniatureLayer[];
}

export function createCharacterMiniatureAppearance(): CharacterMiniatureAppearance {
  return { formatVersion: CHARACTER_MINIATURE_FORMAT_VERSION, layers: [] };
}

/** Validates untrusted persisted/imported visual data without interpreting it as game rules. */
export function validateCharacterMiniatureAppearance(value: unknown): CharacterMiniatureAppearance {
  if (!isRecord(value) || value['formatVersion'] !== CHARACTER_MINIATURE_FORMAT_VERSION || !Array.isArray(value['layers'])
    || value['bodyTypeId'] !== undefined && !validStableId(value['bodyTypeId'])) {
    throw new Error('Formato de miniatura inválido.');
  }
  const layerIds = new Set<string>();
  const orders = new Set<number>();
  for (const layer of value['layers']) {
    if (!isRecord(layer) || !validStableId(layer['id']) || layerIds.has(layer['id'])
      || typeof layer['component'] !== 'string' || !MINIATURE_COMPONENT_TYPES.includes(layer['component'] as MiniatureComponentType)
      || !Number.isSafeInteger(layer['order']) || (layer['order'] as number) < 0 || orders.has(layer['order'] as number)
      || !isRecord(layer['asset']) || !validStableId(layer['asset']['id'])
      || !validAssetPath(layer['asset']['path']) || layer['asset']['format'] !== 'png' || layer['asset']['transparency'] !== 'alpha'
      || layer['colors'] !== undefined && !validColors(layer['colors'])) {
      throw new Error('Camada de miniatura inválida.');
    }
    layerIds.add(layer['id']);
    orders.add(layer['order'] as number);
  }
  return value as unknown as CharacterMiniatureAppearance;
}

function validColors(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.entries(value).every(([slot, color]) => validStableId(slot)
    && typeof color === 'string' && /^#[\da-fA-F]{6}$/.test(color));
}

function validAssetPath(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('assets/miniatures/') && value.endsWith('.png')
    && !value.includes('..') && !/[\\?#]/.test(value);
}

function validStableId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9._:-]{0,127}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
