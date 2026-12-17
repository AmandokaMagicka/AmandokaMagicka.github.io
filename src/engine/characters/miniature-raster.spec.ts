import { MiniatureComposition } from './miniature-composition';
import { drawMiniatureCompositionLayer, orderedMiniatureCompositionLayers } from './miniature-raster';

function layer(layerId: string, order: number, opacity = 1, rotation = 0) {
  return { layerId, componentId: layerId, component: 'body' as const, source: `${layerId}.png`, sourceWidth: 1024, sourceHeight: 1024,
    order, left: 10, top: 20, width: 40, height: 60, rotation, opacity, sourceColors: {}, colorSlotModes: {}, colors: {} };
}

describe('miniature raster renderer geometry', () => {
  it('uses the shared layer order and centers rotation with the same opacity as the DOM compositor', () => {
    const composition: MiniatureComposition = { width: 1024, height: 1024,
      layers: [layer('front', 30, 0.4, -12), layer('back', 10)], issues: [] };
    const images = new Map<string, CanvasImageSource>([['front', {} as CanvasImageSource], ['back', {} as CanvasImageSource]]);
    const calls: unknown[][] = [];
    const context = {
      globalAlpha: 1,
      save: () => calls.push(['save']),
      restore: () => calls.push(['restore']),
      translate: (...args: number[]) => calls.push(['translate', ...args]),
      rotate: (angle: number) => calls.push(['rotate', angle]),
      drawImage: (...args: unknown[]) => calls.push(['drawImage', ...args]),
    } as unknown as CanvasRenderingContext2D;

    expect(orderedMiniatureCompositionLayers(composition).map((item) => item.layerId)).toEqual(['back', 'front']);
    for (const item of orderedMiniatureCompositionLayers(composition)) {
      drawMiniatureCompositionLayer(context, images.get(item.layerId)!, item, composition.width, composition.height);
    }

    expect(calls.filter(([name]) => name === 'drawImage')).toHaveLength(2);
    expect(calls.slice(0, 6).map(([name]) => name)).toEqual(['save', 'translate', 'rotate', 'drawImage', 'restore', 'save']);
    expect(calls[1][1]).toBeCloseTo(307.2, 10);
    expect(calls[1][2]).toBe(512);
    expect(context.globalAlpha).toBe(0.4);
    expect(calls).toContainEqual(['rotate', -12 * Math.PI / 180]);
    expect(calls).toContainEqual(['drawImage', images.get('front'), -204.8, -307.2, 409.6, 614.4]);
  });
});
