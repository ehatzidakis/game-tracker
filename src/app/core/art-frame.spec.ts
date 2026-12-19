import { cardArt, frameFor, type ArtFrame } from '../../../api/_lib/models.js';
import { frameStyle, newFrame, panFrame, zoomFrame } from './art-frame';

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
});

describe('zoomFrame and newFrame', () => {
  it('clamps zoom to 1–3 and starts centred', () => {
    expect(zoomFrame(f(), 2.5).zoom).toBe(2.5);
    expect(zoomFrame(f(), 0.4).zoom).toBe(1);
    expect(zoomFrame(f(), 7).zoom).toBe(3);
    expect(newFrame('s1')).toEqual({ id: 's1', x: 0.5, y: 0.5, zoom: 1 });
  });
});
