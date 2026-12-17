import { recolorHeadWithMasks } from './miniature-head-color';

describe('masked facial recoloring', () => {
  it('changes only opaque artwork pixels selected by the associated mask', () => {
    const source = new Uint8ClampedArray([
      35, 0, 0, 255,
      35, 0, 0, 255,
      35, 0, 0, 0,
    ]);
    const result = recolorHeadWithMasks(source, [{ alpha: new Uint8ClampedArray([255, 0, 255]), color: '#c92843', sourceColor: '#230000' }]);
    expect([...result]).toEqual([
      201, 40, 67, 255,
      35, 0, 0, 255,
      35, 0, 0, 0,
    ]);
    expect([...source]).toEqual([35, 0, 0, 255, 35, 0, 0, 255, 35, 0, 0, 0]);
  });
});
