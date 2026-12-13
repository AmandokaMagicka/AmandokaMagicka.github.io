import { composeCharacterMiniature } from './miniature-composition';
import { restoreDefaultMiniatureAppearance, selectMiniatureComponent } from './miniature-personalization';
import { validateMiniatureCatalog } from './miniature-catalog';
import { applyMiniatureAssetStudioConfig, emptyMiniatureAssetStudioConfig, validateMiniatureAssetStudioConfig } from './miniature-asset-studio';
import rawCatalog from '../../../public/data/character/miniature-components.json';
import rawSpecies from '../../../public/data/character/species.json';

const catalog = validateMiniatureCatalog(rawCatalog, { speciesIds: new Set(rawSpecies.records.map((species) => species.id)) });
const bodyId = 'miniature.body.humanoid-masculine';
const hairId = 'miniature.hair.short-layered';

describe('miniature asset studio metadata', () => {
  it('applies normalized body anchors and per-body component adjustments to the shared compositor', () => {
    const config = emptyMiniatureAssetStudioConfig(catalog);
    config.anchors[bodyId] = { ...catalog.categories.body.find((item) => item.id === bodyId)!.anchors, eyes: { x: .51, y: .12 } };
    config.assets[hairId] = { [bodyId]: { offsetX: .012, offsetY: -.02, scale: 1.1, rotation: 4, opacity: .6, visible: true, compatible: true, order: 99 } };
    const adjusted = applyMiniatureAssetStudioConfig(catalog, validateMiniatureAssetStudioConfig(config, catalog));
    expect(() => validateMiniatureCatalog(adjusted, { speciesIds: new Set(rawSpecies.records.map((species) => species.id)) })).not.toThrow();
    const appearance = restoreDefaultMiniatureAppearance(adjusted, 'species.human');
    const composition = composeCharacterMiniature(appearance, adjusted, 'species.human', 'humanoid-standard');
    const hair = composition.layers.find((layer) => layer.componentId === hairId)!;
    const withoutOffsetConfig = structuredClone(config);
    withoutOffsetConfig.assets[hairId][bodyId].offsetX = 0;
    const withoutOffsetCatalog = applyMiniatureAssetStudioConfig(catalog, validateMiniatureAssetStudioConfig(withoutOffsetConfig, catalog));
    const withoutOffset = composeCharacterMiniature(appearance, withoutOffsetCatalog, 'species.human', 'humanoid-standard').layers.find((layer) => layer.componentId === hairId)!;
    expect(adjusted.categories.body.find((item) => item.id === bodyId)?.anchors['eyes']).toEqual({ x: .51, y: .12 });
    expect(hair.rotation).toBe(4);
    expect(hair.opacity).toBe(.6);
    expect(hair.order).toBe(99);
    expect(hair.left).toBeCloseTo(withoutOffset.left + .012, 8);
  });

  it('keeps visibility and compatibility separate and scopes edits to the selected base', () => {
    const config = emptyMiniatureAssetStudioConfig(catalog);
    config.assets[hairId] = { [bodyId]: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0, opacity: .2, visible: false, compatible: true, order: 30 } };
    const adjusted = applyMiniatureAssetStudioConfig(catalog, validateMiniatureAssetStudioConfig(config, catalog));
    const appearance = restoreDefaultMiniatureAppearance(adjusted, 'species.human');
    const hidden = composeCharacterMiniature(appearance, adjusted, 'species.human', 'humanoid-standard');
    expect(hidden.layers.some((layer) => layer.componentId === hairId)).toBe(false);
    const feminine = selectMiniatureComponent(appearance, adjusted, 'miniature.body.humanoid-feminine', 'species.human');
    const otherBase = composeCharacterMiniature(feminine, adjusted, 'species.human', 'humanoid-standard');
    expect(otherBase.layers.some((layer) => layer.componentId === hairId)).toBe(true);
    config.assets[hairId] = { [bodyId]: { offsetX: 0, offsetY: 0, scale: 1, rotation: 0, opacity: 1, visible: true, compatible: false, order: 30 } };
    const incompatibleCatalog = applyMiniatureAssetStudioConfig(catalog, validateMiniatureAssetStudioConfig(config, catalog));
    expect(composeCharacterMiniature(appearance, incompatibleCatalog, 'species.human', 'humanoid-standard').layers.some((layer) => layer.componentId === hairId)).toBe(false);
  });

  it('rejects unknown anchors, bases, assets and out-of-range adjustment values', () => {
    const config = emptyMiniatureAssetStudioConfig(catalog);
    config.anchors[bodyId] = { invented: { x: .5, y: .5 } };
    expect(() => validateMiniatureAssetStudioConfig(config, catalog)).toThrow();
    config.anchors = {};
    config.assets[hairId] = { 'body.unknown': { offsetX: 0, offsetY: 0, scale: 1, rotation: 0, opacity: 1, visible: true, compatible: true, order: 1 } };
    expect(() => validateMiniatureAssetStudioConfig(config, catalog)).toThrow();
    config.assets = { unknown: {} };
    expect(() => validateMiniatureAssetStudioConfig(config, catalog)).toThrow();
  });
});
