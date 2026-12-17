import { Injectable } from '@angular/core';
import { recolorMiniaturePixels } from '../../../engine/characters/miniature-color';
import { recolorHeadWithMasks } from '../../../engine/characters/miniature-head-color';

@Injectable({ providedIn: 'root' })
export class MiniatureImageProcessorService {
  private static readonly MAX_COLORIZED_CACHE_ENTRIES = 32;
  private readonly colorizedSources = new Map<string, Promise<string>>();

  colorize(
    imagePath: string,
    sourceSlots: Readonly<Record<string, string>>,
    colors: Readonly<Record<string, string>>,
    colorSlotModes: Readonly<Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>> = {},
    colorMasks: Readonly<Record<string, string>> = {},
    occlusionMask?: string | readonly string[],
  ): Promise<string> {
    if (!Object.keys(colors).length && !occlusionMask) return Promise.resolve(imagePath);
    const key = JSON.stringify([imagePath, stableColors(sourceSlots), stableColors(colors), colorSlotModes, stableColors(colorMasks), occlusionMask]);
    const cached = this.colorizedSources.get(key);
    if (cached) return cached;
    const processing = this.createColorizedSource(imagePath, sourceSlots, colors, colorSlotModes, colorMasks, occlusionMask);
    this.colorizedSources.set(key, processing);
    if (this.colorizedSources.size > MiniatureImageProcessorService.MAX_COLORIZED_CACHE_ENTRIES) {
      this.colorizedSources.delete(this.colorizedSources.keys().next().value!);
    }
    void processing.catch(() => { if (this.colorizedSources.get(key) === processing) this.colorizedSources.delete(key); });
    return processing;
  }

  private async createColorizedSource(
    imagePath: string,
    sourceSlots: Readonly<Record<string, string>>,
    colors: Readonly<Record<string, string>>,
    colorSlotModes: Readonly<Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>>,
    colorMasks: Readonly<Record<string, string>>,
    occlusionMask?: string | readonly string[],
  ): Promise<string> {
    const image = await loadImage(imagePath);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível processar a imagem da miniatura.');
    context.drawImage(image, 0, 0);
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const maskedSlots = Object.keys(colorMasks).filter((slot) => colors[slot]);
    const unmaskedColors = Object.fromEntries(Object.entries(colors).filter(([slot]) => !colorMasks[slot]));
    let pixels = recolorMiniaturePixels(imageData.data, sourceSlots, unmaskedColors, colorSlotModes);
    const masks = await Promise.all(maskedSlots.map(async (slot) => {
      const mask = await loadImage(colorMasks[slot]);
      if (mask.naturalWidth !== canvas.width || mask.naturalHeight !== canvas.height) {
        throw new Error('As dimensões da máscara não correspondem à arte.');
      }
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = canvas.width; maskCanvas.height = canvas.height;
      const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
      if (!maskContext) throw new Error('Não foi possível processar a máscara da miniatura.');
      maskContext.drawImage(mask, 0, 0);
      const rgba = maskContext.getImageData(0, 0, canvas.width, canvas.height).data;
      const alpha = new Uint8ClampedArray(canvas.width * canvas.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
      return { alpha, color: colors[slot], sourceColor: sourceSlots[slot] };
    }));
    if (masks.length) pixels = recolorHeadWithMasks(pixels, masks);
    const occlusionPaths = typeof occlusionMask === 'string' ? [occlusionMask] : [...(occlusionMask ?? [])];
    if (occlusionPaths.length) {
      const masks = await Promise.all(occlusionPaths.map(async (path) => {
        const mask = await loadImage(path);
        if (mask.naturalWidth !== canvas.width || mask.naturalHeight !== canvas.height) throw new Error('As dimensões da máscara corporal não correspondem à base.');
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = canvas.width; maskCanvas.height = canvas.height;
        const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });
        if (!maskContext) throw new Error('Não foi possível processar a máscara corporal.');
        maskContext.drawImage(mask, 0, 0);
        return maskContext.getImageData(0, 0, canvas.width, canvas.height).data;
      }));
      for (let index = 3; index < pixels.length; index += 4) {
        let remainingAlpha = pixels[index];
        for (const mask of masks) remainingAlpha = Math.round(remainingAlpha * (255 - mask[index]) / 255);
        pixels[index] = remainingAlpha;
      }
    }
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
