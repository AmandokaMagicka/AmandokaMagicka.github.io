import { clearConnectedColor, selectConnectedColor, solveArtRegistration, transformArtPoint } from './miniature-art-normalizer';

describe('facial art normalization', () => {
  it('maps two imported anchors to the corresponding normalized body anchors using uniform scale and rotation', () => {
    const transform = solveArtRegistration({
      sourceA: { x: 20, y: 30 }, sourceB: { x: 120, y: 30 },
      targetA: { x: .5, y: .1 }, targetB: { x: .5, y: .2 },
    });
    expect(transform.scale).toBeCloseTo(1.024);
    expect(transform.rotation).toBeCloseTo(Math.PI / 2);
    expect(transformArtPoint({ x: 20, y: 30 }, transform).x).toBeCloseTo(512);
    expect(transformArtPoint({ x: 20, y: 30 }, transform).y).toBeCloseTo(102.4);
    expect(transformArtPoint({ x: 120, y: 30 }, transform).x).toBeCloseTo(512);
    expect(transformArtPoint({ x: 120, y: 30 }, transform).y).toBeCloseTo(204.8);
  });

  it('keeps source-to-target mapping uniform while allowing a proportional manual scale', () => {
    const transform = solveArtRegistration({
      sourceA: { x: 0, y: 0 }, sourceB: { x: 100, y: 0 },
      targetA: { x: .25, y: .25 }, targetB: { x: .35, y: .25 }, scaleMultiplier: 1.1,
      rotationOffsetDegrees: 5, offsetX: 3, offsetY: -2,
    });
    expect(transform.scale).toBeCloseTo(1.1264);
    expect(transform.rotation).toBeCloseTo(5 * Math.PI / 180);
    expect(transformArtPoint({ x: 0, y: 0 }, transform)).toEqual({ x: 259, y: 254 });
  });

  it('clears or selects only a seed-connected color region', () => {
    const pixels = new Uint8ClampedArray([
      220, 120, 100, 255, 220, 120, 100, 255, 0, 0, 0, 255,
      220, 120, 100, 255, 10, 10, 10, 255, 0, 0, 0, 255,
    ]);
    const mask = selectConnectedColor(pixels, 3, 2, 0, 0, 0);
    expect(mask[3]).toBe(255); expect(mask[7]).toBe(255); expect(mask[11]).toBe(0); expect(mask[15]).toBe(255);
    expect(clearConnectedColor(pixels, 3, 2, 0, 0, 0)).toBe(3);
    expect(pixels[3]).toBe(0); expect(pixels[7]).toBe(0); expect(pixels[11]).toBe(255); expect(pixels[15]).toBe(0);
  });

  it('rejects coincident source or target anchors instead of inventing a transform', () => {
    expect(() => solveArtRegistration({ sourceA: { x: 1, y: 2 }, sourceB: { x: 1, y: 2 }, targetA: { x: .5, y: .1 }, targetB: { x: .5, y: .2 } })).toThrow();
  });
});
