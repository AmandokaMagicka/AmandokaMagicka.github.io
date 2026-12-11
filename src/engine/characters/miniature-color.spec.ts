import { MINIATURE_BODY_FIXTURE_PIXELS, MINIATURE_BODY_PNG_FIXTURE, MINIATURE_OVERLAY_FIXTURE_PIXELS,
  MINIATURE_OVERLAY_PNG_FIXTURE } from './miniature-png-fixtures';
import { recolorMiniaturePixels } from './miniature-color';

function readFixtureHeader(dataUrl: string) {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const read32 = (offset: number) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);
  return { width: read32(16), height: read32(20), bitDepth: bytes[24], colorType: bytes[25] };
}

describe('miniature PNG color processing', () => {
  it('uses small RGBA PNG fixtures with known dimensions and alpha channels', () => {
    expect(readFixtureHeader(MINIATURE_BODY_PNG_FIXTURE)).toEqual({ width: 2, height: 2, bitDepth: 8, colorType: 6 });
    expect(readFixtureHeader(MINIATURE_OVERLAY_PNG_FIXTURE)).toEqual({ width: 2, height: 2, bitDepth: 8, colorType: 6 });
    expect([...MINIATURE_BODY_FIXTURE_PIXELS].filter((_value, index) => index % 4 === 3)).toEqual([255, 0, 128, 255]);
    expect([...MINIATURE_OVERLAY_FIXTURE_PIXELS].filter((_value, index) => index % 4 === 3)).toEqual([255, 0, 180, 255]);
  });

  it('recolors only declared slots while preserving every alpha value and source buffer', () => {
    const result = recolorMiniaturePixels(MINIATURE_BODY_FIXTURE_PIXELS, { skin: '#ff00ff' }, { skin: '#e8c9a8' });
    expect([...result]).toEqual([
      232, 201, 168, 255, 0, 0, 0, 0,
      232, 201, 168, 128, 255, 255, 255, 255,
    ]);
    expect([...MINIATURE_BODY_FIXTURE_PIXELS]).toEqual([255, 0, 255, 255, 0, 0, 0, 0, 255, 0, 255, 128, 255, 255, 255, 255]);
  });

  it('applies several independent color slots and ignores unsupported names safely', () => {
    const result = recolorMiniaturePixels(MINIATURE_OVERLAY_FIXTURE_PIXELS,
      { iris: '#00ff00', hair: '#00ffff' }, { iris: '#68442c', hair: '#c5c3cc', trim: '#ffffff' });
    expect([...result]).toEqual([
      104, 68, 44, 255, 0, 0, 0, 0,
      197, 195, 204, 180, 255, 255, 255, 255,
    ]);
  });

  it('recolors shaded skin while preserving light and shadow contrast and alpha', () => {
    const input = new Uint8ClampedArray([255, 180, 110, 255, 150, 85, 48, 128, 25, 20, 18, 255]);
    const result = recolorMiniaturePixels(input, { skin: '#ffb46f' }, { skin: '#3388aa' }, { skin: 'shaded-skin' });
    expect([...result.slice(0, 4)]).toEqual([51, 136, 170, 255]);
    expect(result[4]).toBeLessThan(51);
    expect(result[5]).toBeLessThan(136);
    expect(result[6]).toBeLessThan(170);
    expect(result[7]).toBe(128);
    expect([...result.slice(8)]).toEqual([25, 20, 18, 255]);
  });

  it('maps a light source skin tone to the selected natural color while retaining its shadows', () => {
    const input = new Uint8ClampedArray([255, 180, 110, 255, 150, 85, 48, 255]);
    const result = recolorMiniaturePixels(input, { skin: '#ffb46f' }, { skin: '#f8e5d1' }, { skin: 'shaded-skin' });
    expect(result[0]).toBeGreaterThan(240);
    expect(result[1]).toBeGreaterThan(220);
    expect(result[2]).toBeGreaterThan(200);
    expect(result[4]).toBeLessThan(result[0]);
  });

  it('recolors shaded amber irises while leaving highlights and alpha intact', () => {
    const input = new Uint8ClampedArray([218, 149, 52, 255, 170, 102, 37, 180, 255, 255, 255, 255]);
    const result = recolorMiniaturePixels(input, { iris: '#d99534' }, { iris: '#4b9bd3' }, { iris: 'shaded-iris' });
    expect([...result.slice(0, 3)]).not.toEqual([218, 149, 52]);
    expect([...result.slice(4, 7)]).not.toEqual([170, 102, 37]);
    expect(result[3]).toBe(255);
    expect(result[7]).toBe(180);
    expect([...result.slice(8)]).toEqual([255, 255, 255, 255]);
  });
});
