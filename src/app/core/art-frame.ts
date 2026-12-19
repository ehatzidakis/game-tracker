import type { ArtFrame } from '../../../api/_lib/models.js';

export const ZOOM_MAX = 3;

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const unit = (n: number): number => clamp(n, 0, 1);

/** The CSS that draws a framing on a cover-fitted image; null (no style at all) without one. */
export function frameStyle(frame: ArtFrame | null): Record<string, string> | null {
  if (!frame) return null;
  const at = `${unit(frame.x) * 100}% ${unit(frame.y) * 100}%`;
  return {
    'object-position': at,
    transform: `scale(${clamp(frame.zoom, 1, ZOOM_MAX)})`,
    'transform-origin': at,
  };
}

/**
 * Drag the image by dx, dy pixels: x and y move by the drag over the overflow of the cover-fitted,
 * zoomed image past the box. An axis with no overflow, or an image not loaded yet, stays put.
 */
export function panFrame(
  frame: ArtFrame,
  dx: number,
  dy: number,
  box: { w: number; h: number },
  image: { w: number; h: number } | null,
): ArtFrame {
  if (!image || image.w <= 0 || image.h <= 0) return frame;
  const s = Math.max(box.w / image.w, box.h / image.h);
  const overX = frame.zoom * image.w * s - box.w;
  const overY = frame.zoom * image.h * s - box.h;
  return {
    ...frame,
    x: overX > 0 ? unit(frame.x - dx / overX) : frame.x,
    y: overY > 0 ? unit(frame.y - dy / overY) : frame.y,
  };
}

export function zoomFrame(frame: ArtFrame, zoom: number): ArtFrame {
  return { ...frame, zoom: clamp(zoom, 1, ZOOM_MAX) };
}

export function newFrame(id: string): ArtFrame {
  return { id, x: 0.5, y: 0.5, zoom: 1 };
}
