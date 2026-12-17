import { inject, Injectable } from '@angular/core';
import { CharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { MiniatureComposition, composeCharacterMiniature } from '../../../engine/characters/miniature-composition';
import { drawMiniatureCompositionLayer, orderedMiniatureCompositionLayers } from '../../../engine/characters/miniature-raster';
import { MiniatureImageProcessorService } from './miniature-image-processor.service';

@Injectable({ providedIn: 'root' })
export class MiniatureCompositionExportService {
  private readonly imageProcessor = inject(MiniatureImageProcessorService);

  async exportAppearance(appearance: CharacterMiniatureAppearance, catalog: MiniatureCatalog, speciesId: string,
    bodyTypeId: string, withFrame = false): Promise<Blob> {
    const composition = composeCharacterMiniature(appearance, catalog, speciesId, bodyTypeId);
    if (!composition.layers.length) throw new Error('A miniatura não possui camadas de arte disponíveis para exportação.');
    return this.exportComposition(composition, withFrame);
  }

  async exportComposition(composition: MiniatureComposition, withFrame = false): Promise<Blob> {
    if (!composition.layers.length) throw new Error('A miniatura não possui camadas de arte disponíveis para exportação.');
    const canvas = document.createElement('canvas');
    canvas.width = composition.width;
    canvas.height = composition.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar a imagem PNG.');
    for (const layer of orderedMiniatureCompositionLayers(composition)) {
      const source = await this.imageProcessor.colorize(layer.source, layer.sourceColors, layer.colors, layer.colorSlotModes,
        layer.colorMasks, layer.occlusionMasks ?? layer.occlusionMask);
      const image = await loadMiniatureImage(source);
      if (image.naturalWidth !== layer.sourceWidth || image.naturalHeight !== layer.sourceHeight) {
        throw new Error(`As dimensões da arte ${layer.componentId} não correspondem ao catálogo.`);
      }
      drawMiniatureCompositionLayer(context, image, layer, composition.width, composition.height);
    }
    if (withFrame) drawMiniatureFrame(context, canvas.width, canvas.height);
    return canvasBlob(canvas);
  }
}

function loadMiniatureImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Uma camada da miniatura não pôde ser carregada.'));
    image.src = source;
    if (image.complete && image.naturalWidth > 0) resolve(image);
  });
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob)
    : reject(new Error('Não foi possível gerar o arquivo PNG.')), 'image/png'));
}

function drawMiniatureFrame(context: CanvasRenderingContext2D, width: number, height: number): void {
  const inset = Math.min(width, height) * .035;
  context.save(); context.strokeStyle = '#c6a56a'; context.lineWidth = Math.max(3, Math.min(width, height) * .008);
  context.shadowColor = '#2b193d'; context.shadowBlur = Math.min(width, height) * .012;
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  const corner = Math.min(width, height) * .035;
  for (const x of [inset, width - inset]) for (const y of [inset, height - inset]) {
    context.beginPath(); context.moveTo(x, y + (y === inset ? corner : -corner));
    context.lineTo(x, y); context.lineTo(x + (x === inset ? corner : -corner), y); context.stroke();
  }
  context.restore();
}
