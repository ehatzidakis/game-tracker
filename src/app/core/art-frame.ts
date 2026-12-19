import type { ArtFrame } from '../../../api/_lib/models.js';

export const ZOOM_MAX = 3;

/** Clamped to lo–hi; a value that is not a finite number (a bad stored one) is the fallback. */
const clamp = (n: number, lo: number, hi: number, fallback: number): number =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
const unit = (n: number): number => clamp(n, 0, 1, 0.5);
const zoomOf = (n: number): number => clamp(n, 1, ZOOM_MAX, 1);
/** Overflow under half a pixel is none: it is floating-point leftover on an axis that fits. */
const OVERFLOW_MIN = 0.5;

/** The CSS that draws a framing on a cover-fitted image; null (no style at all) without one. */
export function frameStyle(frame: ArtFrame | null): Record<string, string> | null {
  if (!frame) return null;
  const at = `${unit(frame.x) * 100}% ${unit(frame.y) * 100}%`;
  return {
    'object-position': at,
    transform: `scale(${zoomOf(frame.zoom)})`,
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
  // At the zoom it is drawn at, so a stored zoom out of range pans at the rate it shows.
  const zoom = zoomOf(frame.zoom);
  const overX = zoom * image.w * s - box.w;
  const overY = zoom * image.h * s - box.h;
  return {
    ...frame,
    x: overX > OVERFLOW_MIN ? unit(frame.x - dx / overX) : frame.x,
    y: overY > OVERFLOW_MIN ? unit(frame.y - dy / overY) : frame.y,
  };
}

export function zoomFrame(frame: ArtFrame, zoom: number): ArtFrame {
  return { ...frame, zoom: zoomOf(zoom) };
}

export function newFrame(id: string): ArtFrame {
  return { id, x: 0.5, y: 0.5, zoom: 1 };
}

/** A stored framing made safe to edit: x and y clamped to 0–1, zoom to 1–3, bad values reset. */
export function clampFrame(frame: ArtFrame): ArtFrame {
  return { ...frame, x: unit(frame.x), y: unit(frame.y), zoom: zoomOf(frame.zoom) };
}
