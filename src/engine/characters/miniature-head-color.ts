/** Applies registered per-pixel masks to a complete head without moving its features. */
export function recolorHeadWithMasks(
  pixels: Uint8ClampedArray,
  masks: readonly { alpha: Uint8ClampedArray; color: string; sourceColor?: string }[],
): Uint8ClampedArray {
  if (pixels.length % 4 !== 0) throw new Error('Dados de pixels RGBA inválidos.');
  const count = pixels.length / 4;
  const prepared = masks.map(({ alpha, color, sourceColor }) => {
    if (alpha.length !== count || !/^#[\da-fA-F]{6}$/.test(color)) {
      throw new Error('Máscara ou cor de cabeça inválida.');
    }
    const source = sourceColor && /^#[\da-fA-F]{6}$/.test(sourceColor)
      ? [1, 3, 5].map((offset) => Number.parseInt(sourceColor.slice(offset, offset + 2), 16))
      : undefined;
    return { alpha, rgb: [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16)), source };
  });
  const result = new Uint8ClampedArray(pixels);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    if (!pixels[p + 3]) continue;
    let coverage = 0;
    for (const mask of prepared) coverage += mask.alpha[i];
    if (coverage > 255) throw new Error('Máscaras de cabeça sobrepostas excedem a cobertura do pixel.');
    if (!coverage) continue;
      const pixelLuma = pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722;
    for (let channel = 0; channel < 3; channel++) {
      let value = pixels[p + channel] * (1 - coverage / 255);
      for (const mask of prepared) {
        const baseLuma = mask.source
          ? mask.source[0] * 0.2126 + mask.source[1] * 0.7152 + mask.source[2] * 0.0722
          : 255;
        const shade = Math.min(1.45, Math.max(0.3, pixelLuma / Math.max(1, baseLuma)));
        value += mask.rgb[channel] * shade * mask.alpha[i] / 255;
      }
      result[p + channel] = value;
    }
  }
  return result;
}
