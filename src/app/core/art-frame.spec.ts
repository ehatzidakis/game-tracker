import { cardArt, frameFor, type ArtFrame } from '../../../api/_lib/models.js';
import { clampFrame, frameStyle, newFrame, panFrame, zoomFrame } from './art-frame';

const f = (over: Partial<ArtFrame> = {}): ArtFrame => ({
  id: 'a1',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  ...over,
});
const card = { w: 300, h: 400 };
const wide = { w: 1920, h: 1080 };

describe('frameFor', () => {
  it('applies a framing only to its own image', () => {
    expect(frameFor(f(), 'a1')).toEqual(f());
    expect(frameFor(f(), 'a2')).toBeNull();
    expect(frameFor(null, 'a1')).toBeNull();
    expect(frameFor(f(), null)).toBeNull();
  });
});

describe('cardArt', () => {
  it('carries the framing of the art shown, and drops one for another image', () => {
    const game = { coverId: 'c1', artworkId: 'a1', artworkFrame: f({ zoom: 2 }) };
    expect(cardArt(game)).toEqual({ id: 'a1', artwork: true, frame: f({ zoom: 2 }) });
    expect(cardArt({ ...game, artworkId: 'a2' }).frame).toBeNull();
    expect(
      cardArt({ coverId: 'c1', artworkId: null, artworkFrame: f({ id: 'c1' }) }).frame,
    ).toEqual(f({ id: 'c1' }));
  });
});

describe('frameStyle', () => {
  it('positions and zooms about the same point', () => {
    expect(frameStyle(f({ x: 0.3, y: 0.5, zoom: 1.5 }))).toEqual({
      'object-position': '30% 50%',
      transform: 'scale(1.5)',
      'transform-origin': '30% 50%',
    });
  });
  it('is nothing without a framing', () => {
    expect(frameStyle(null)).toBeNull();
  });
  it('clamps values out of range', () => {
    expect(frameStyle(f({ x: -1, y: 2, zoom: 9 }))).toEqual({
      'object-position': '0% 100%',
      transform: 'scale(3)',
      'transform-origin': '0% 100%',
    });
  });
  it('draws a value that is not a number at its default', () => {
    const style = frameStyle({ id: 'a1', x: NaN, y: 0.5, zoom: NaN })!;
    expect(style['object-position']).toBe('50% 50%');
    expect(style['transform']).toBe('scale(1)');
  });
});

describe('panFrame', () => {
  it('moves a wide image sideways by the drag over its overflow', () => {
    // Cover-fitted, 1920×1080 in 300×400 is 711.1 wide: 411.1px over at zoom 1.
    const moved = panFrame(f(), -41.111, 50, card, wide);
    expect(moved.x).toBeCloseTo(0.6, 3);
    expect(moved.y).toBe(0.5); // no vertical overflow at zoom 1
  });
  it('moves both ways once zoomed', () => {
    // At zoom 2: 1422.2 wide (1122.2 over), 800 tall (400 over).
    const moved = panFrame(f({ zoom: 2 }), 0, -40, card, wide);
    expect(moved.y).toBeCloseTo(0.6, 3);
  });
  it('stops at the edges', () => {
    expect(panFrame(f(), 10_000, 0, card, wide).x).toBe(0);
    expect(panFrame(f(), -10_000, 0, card, wide).x).toBe(1);
  });
  it('does nothing before the image has loaded, or along an axis with no overflow', () => {
    expect(panFrame(f(), -40, -40, card, null)).toEqual(f());
    expect(panFrame(f(), -40, 0, card, { w: 300, h: 400 })).toEqual(f());
  });
  it('treats a floating-point leftover on an axis that fits exactly as no overflow', () => {
    // 264×352 is exactly 3:4, like the 150×200 box: zoom·h·s − box.h comes out at about 3e-14.
    const moved = panFrame(f(), -3, 1, { w: 150, h: 200 }, { w: 264, h: 352 });
    expect(moved.y).toBe(0.5);
    expect(moved.x).toBe(0.5);
  });
  it('pans a stored out-of-range zoom at the rate it is drawn (3×)', () => {
    // Drawn at 3×: 3 × 711.1 − 300 = 1833.3px over, so 18.333px moves x by 0.01.
    expect(panFrame(f({ zoom: 9 }), -18.3333, 0, card, wide).x).toBeCloseTo(0.51, 4);
  });
});

describe('zoomFrame and newFrame', () => {
  it('clamps zoom to 1–3 and starts centred', () => {
    expect(zoomFrame(f(), 2.5).zoom).toBe(2.5);
    expect(zoomFrame(f(), 0.4).zoom).toBe(1);
    expect(zoomFrame(f(), 7).zoom).toBe(3);
    expect(newFrame('s1')).toEqual({ id: 's1', x: 0.5, y: 0.5, zoom: 1 });
  });
  it('takes a zoom that is not a number as 1', () => {
    expect(zoomFrame(f(), NaN).zoom).toBe(1);
  });
});

describe('clampFrame', () => {
  it('clamps x, y and zoom, and puts values that are not numbers at their defaults', () => {
    expect(clampFrame(f({ x: -1, y: 2, zoom: 9 }))).toEqual(f({ x: 0, y: 1, zoom: 3 }));
    expect(clampFrame(f({ x: NaN, y: 0.2, zoom: NaN }))).toEqual(f({ y: 0.2 }));
  });
});
