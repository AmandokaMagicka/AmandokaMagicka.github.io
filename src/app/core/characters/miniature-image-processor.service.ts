import { Injectable } from '@angular/core';
import { recolorMiniaturePixels } from '../../../engine/characters/miniature-color';

@Injectable({ providedIn: 'root' })
export class MiniatureImageProcessorService {
  private readonly colorizedSources = new Map<string, Promise<string>>();

  colorize(
    imagePath: string,
    sourceSlots: Readonly<Record<string, string>>,
    colors: Readonly<Record<string, string>>,
    colorSlotModes: Readonly<Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>> = {},
  ): Promise<string> {
    if (!Object.keys(colors).length) return Promise.resolve(imagePath);
    const key = JSON.stringify([imagePath, stableColors(sourceSlots), stableColors(colors), colorSlotModes]);
    const cached = this.colorizedSources.get(key);
    if (cached) return cached;
    const processing = this.createColorizedSource(imagePath, sourceSlots, colors, colorSlotModes);
    this.colorizedSources.set(key, processing);
    if (this.colorizedSources.size > 256) this.colorizedSources.delete(this.colorizedSources.keys().next().value!);
    void processing.catch(() => { if (this.colorizedSources.get(key) === processing) this.colorizedSources.delete(key); });
    return processing;
  }

  private async createColorizedSource(
    imagePath: string,
    sourceSlots: Readonly<Record<string, string>>,
    colors: Readonly<Record<string, string>>,
    colorSlotModes: Readonly<Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>>,
  ): Promise<string> {
    const image = await loadImage(imagePath);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível processar a imagem da miniatura.');
    context.drawImage(image, 0, 0);
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = recolorMiniaturePixels(imageData.data, sourceSlots, colors, colorSlotModes);
    imageData.data.set(pixels);
    context.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  }
}

function stableColors(colors: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(colors).sort(([first], [second]) => first.localeCompare(second)));
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`A imagem da miniatura não pôde ser carregada: ${path}.`));
    image.src = path;
    if (image.complete && image.naturalWidth > 0) resolve(image);
  });
}
