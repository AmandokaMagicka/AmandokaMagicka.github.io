/** Replaces reserved flat RGB slots while leaving every pixel's alpha unchanged. */
export function recolorMiniaturePixels(
  pixels: Uint8ClampedArray,
  sourceSlots: Readonly<Record<string, string>>,
  targetColors: Readonly<Record<string, string>>,
  colorSlotModes: Readonly<Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>> = {},
): Uint8ClampedArray {
  if (pixels.length % 4 !== 0) throw new Error('Dados de pixels RGBA inválidos.');
  const replacements = new Map<string, readonly [number, number, number]>();
  for (const [slot, target] of Object.entries(targetColors)) {
    const source = sourceSlots[slot];
    const sourceRgb = parseHexColor(source);
    const targetRgb = parseHexColor(target);
    if (!sourceRgb || !targetRgb) continue;
    replacements.set(source.toLowerCase(), targetRgb);
  }

  const result = new Uint8ClampedArray(pixels);
  for (let index = 0; index < result.length; index += 4) {
    if (result[index + 3] === 0) continue;
    const key = `#${toHex(result[index])}${toHex(result[index + 1])}${toHex(result[index + 2])}`;
    const replacement = replacements.get(key);
    if (replacement) {
      result[index] = replacement[0];
      result[index + 1] = replacement[1];
      result[index + 2] = replacement[2];
      continue;
    }
    const [red, green, blue] = [result[index], result[index + 1], result[index + 2]];
    const max = Math.max(red, green, blue), min = Math.min(red, green, blue);
    const hue = getHue(red, green, blue, max, min);
    for (const [slot, mode] of Object.entries(colorSlotModes)) {
      const target = parseHexColor(targetColors[slot]);
      const source = parseHexColor(sourceSlots[slot]);
      if (!target || !source || !matchesShadedColor(mode, red, green, blue, max, min, hue)) continue;
      const sourceLuma = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      const baseLuma = source[0] * 0.2126 + source[1] * 0.7152 + source[2] * 0.0722;
      const shade = Math.min(1.45, Math.max(0.3, sourceLuma / Math.max(1, baseLuma)));
      result[index] = Math.min(255, target[0] * shade);
      result[index + 1] = Math.min(255, target[1] * shade);
      result[index + 2] = Math.min(255, target[2] * shade);
      break;
    }
  }
  return result;
}

function parseHexColor(value: string | undefined): readonly [number, number, number] | null {
  if (!value || !/^#[\da-fA-F]{6}$/.test(value)) return null;
  return [Number.parseInt(value.slice(1, 3), 16), Number.parseInt(value.slice(3, 5), 16), Number.parseInt(value.slice(5, 7), 16)];
}

function toHex(value: number): string { return value.toString(16).padStart(2, '0'); }
function getHue(red: number, green: number, blue: number, max: number, min: number): number {
  const delta = max - min;
  if (delta === 0) return 0;
  const hue = max === red ? ((green - blue) / delta) % 6 : max === green
    ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return (hue * 60 + 360) % 360;
}
function matchesShadedColor(
  mode: 'exact' | 'shaded-skin' | 'shaded-iris', red: number, green: number, blue: number,
  max: number, min: number, hue: number,
): boolean {
  if (mode === 'shaded-skin') return red > green && green > blue && hue >= 14 && hue <= 48 && max > 52 && max - min > 24;
  if (mode === 'shaded-iris') return red > green && green > blue && hue >= 14 && hue <= 52 && max > 60 && (max - min) / max > 0.22;
  return false;
}
