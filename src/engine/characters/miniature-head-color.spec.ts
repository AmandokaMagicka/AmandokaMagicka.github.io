import { describe, expect, it } from 'vitest';
import { recolorHeadWithMasks } from './miniature-head-color';

describe('recolorHeadWithMasks', () => {
  it('recolore somente as regiões registradas, preservando transparência e variação de luz', () => {
    const pixels = new Uint8ClampedArray([200, 200, 200, 255, 100, 100, 100, 128, 40, 50, 60, 255, 5, 6, 7, 0]);
    const result = recolorHeadWithMasks(pixels, [{ alpha: new Uint8ClampedArray([255, 255, 0, 255]), color: '#ff0000' }]);
    expect([...result]).toEqual([200, 0, 0, 255, 100, 0, 0, 128, 40, 50, 60, 255, 5, 6, 7, 0]);
    expect(pixels[1]).toBe(200);
  });

  it('permite cores distintas para máscaras de cada olho e rejeita máscaras inválidas', () => {
    const pixels = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
    expect([...recolorHeadWithMasks(pixels, [
      { alpha: new Uint8ClampedArray([255, 0]), color: '#ff0000' },
      { alpha: new Uint8ClampedArray([0, 255]), color: '#0000ff' },
    ])]).toEqual([255, 0, 0, 255, 0, 0, 255, 255]);
    expect(() => recolorHeadWithMasks(pixels, [{ alpha: new Uint8ClampedArray([255]), color: '#ffffff' }])).toThrow();
    expect(() => recolorHeadWithMasks(pixels, [
      { alpha: new Uint8ClampedArray([255, 0]), color: '#ffffff' },
      { alpha: new Uint8ClampedArray([1, 0]), color: '#ffffff' },
    ])).toThrow();
  });

  it('preserves the artwork light ratio relative to each registered source color', () => {
    const pixels = new Uint8ClampedArray([128, 64, 0, 93, 12, 20, 30, 0]);
    const recolored = recolorHeadWithMasks(pixels, [{ alpha: new Uint8ClampedArray([255, 255]), color: '#0080ff', sourceColor: '#ff8000' }]);
    expect([...recolored]).toEqual([0, 64, 128, 93, 12, 20, 30, 0]);
    expect(pixels[0]).toBe(128);
  });
});
