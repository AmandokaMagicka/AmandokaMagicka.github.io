/** Applies registered per-pixel masks to a complete head without moving its features. */
export function recolorHeadWithMasks(
  pixels: Uint8ClampedArray,
  masks: readonly { alpha: Uint8ClampedArray; color: string }[],
): Uint8ClampedArray {
  if (pixels.length % 4 !== 0) throw new Error('Dados de pixels RGBA inválidos.');
  const count = pixels.length / 4;
  const prepared = masks.map(({ alpha, color }) => {
    if (alpha.length !== count || !/^#[\da-fA-F]{6}$/.test(color)) {
      throw new Error('Máscara ou cor de cabeça inválida.');
    }
    return { alpha, rgb: [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16)) };
  });
  const result = new Uint8ClampedArray(pixels);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    if (!pixels[p + 3]) continue;
    let coverage = 0;
    for (const mask of prepared) coverage += mask.alpha[i];
    if (coverage > 255) throw new Error('Máscaras de cabeça sobrepostas excedem a cobertura do pixel.');
    if (!coverage) continue;
    const light = (pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722) / 255;
    for (let channel = 0; channel < 3; channel++) {
      let value = pixels[p + channel] * (1 - coverage / 255);
      for (const mask of prepared) value += mask.rgb[channel] * light * mask.alpha[i] / 255;
      result[p + channel] = value;
    }
  }
  return result;
}
