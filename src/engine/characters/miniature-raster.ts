import { MiniatureComposition, MiniatureCompositionLayer } from './miniature-composition';

/** Returns the same back-to-front stacking order used by CSS z-index in the DOM compositor. */
export function orderedMiniatureCompositionLayers(composition: MiniatureComposition): MiniatureCompositionLayer[] {
  return composition.layers.map((layer, index) => ({ layer, index }))
    .sort((first, second) => first.layer.order - second.layer.order || first.index - second.index)
    .map(({ layer }) => layer);
}

/** Paints one prepared image with the shared geometry, opacity, and rotation used by the DOM compositor. */
export function drawMiniatureCompositionLayer(context: CanvasRenderingContext2D, image: CanvasImageSource, layer: MiniatureCompositionLayer,
  canvasWidth: number, canvasHeight: number): void {
  const left = layer.left / 100 * canvasWidth;
  const top = layer.top / 100 * canvasHeight;
  const width = layer.width / 100 * canvasWidth;
  const height = layer.height / 100 * canvasHeight;
  context.save();
  context.globalAlpha = layer.opacity;
  context.translate(left + width / 2, top + height / 2);
  context.rotate(layer.rotation * Math.PI / 180);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.restore();
}
