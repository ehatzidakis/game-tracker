import { TestBed } from '@angular/core/testing';
import type { ArtFrame } from '../../../api/_lib/models.js';
import { ArtAdjust } from './art-adjust';

/** The editor on a 1920×1080 screenshot, loaded (unless told not to), in a 300×400 frame. */
function render(frame: ArtFrame | null = null, load = true) {
  const fixture = TestBed.createComponent(ArtAdjust);
  fixture.componentRef.setInput('src', 'https://images.igdb.com/a1.jpg');
  fixture.componentRef.setInput('imageId', 'a1');
  fixture.componentRef.setInput('aspect', 3 / 4);
  fixture.componentRef.setInput('frame', frame);
  const emits: (ArtFrame | null)[] = [];
  fixture.componentInstance.frameChange.subscribe((f) => emits.push(f));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const img = el.querySelector('img')!;
  Object.defineProperty(img, 'naturalWidth', { value: 1920 });
  Object.defineProperty(img, 'naturalHeight', { value: 1080 });
  if (load) img.dispatchEvent(new Event('load'));
  const box = img.parentElement!;
  box.getBoundingClientRect = () => ({ width: 300, height: 400 }) as DOMRect;
  const pointer = (type: string, pointerId: number, clientX: number, clientY: number) => {
    box.dispatchEvent(
      new PointerEvent(type, { pointerId, clientX, clientY, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
  };
  return { el, box, emits, pointer, last: () => emits[emits.length - 1] };
}

describe('ArtAdjust', () => {
  it('drags the image sideways', () => {
    const { pointer, last } = render();
    pointer('pointerdown', 1, 100, 100);
    pointer('pointermove', 1, 58.889, 100);
    expect(last()!.x).toBeCloseTo(0.6, 3);
    expect(last()!.y).toBe(0.5);
  });

  it('pinches to zoom, up to 3×', () => {
    const { pointer, last } = render();
    pointer('pointerdown', 1, 100, 100);
    pointer('pointerdown', 2, 200, 100);
    pointer('pointermove', 2, 300, 100);
    expect(last()!.zoom).toBe(2);
    pointer('pointermove', 2, 1100, 100);
    expect(last()!.zoom).toBe(3);
  });

  it('goes on dragging from the finger left after a pinch, without a jump', () => {
    const { pointer, last } = render();
    pointer('pointerdown', 1, 100, 100);
    pointer('pointerdown', 2, 200, 100);
    pointer('pointermove', 2, 300, 100);
    pointer('pointerup', 2, 300, 100);
    // At 2× the image overflows the 300px frame by 2 × 711.1 − 300 = 1122.2px.
    pointer('pointermove', 1, 58.889, 100);
    expect(last()!.zoom).toBe(2);
    expect(last()!.x).toBeCloseTo(0.5 + 41.111 / 1122.222, 3);
  });

  it('zooms with the slider, and Reset emits null', () => {
    const { el, last } = render();
    const range = el.querySelector('input[aria-label="Zoom"]') as HTMLInputElement;
    range.value = '2';
    range.dispatchEvent(new Event('input'));
    expect(last()!.zoom).toBe(2);
    const reset = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Reset');
    reset!.click();
    expect(last()).toBeNull();
  });

  it('moves nothing before the image has loaded', () => {
    const { pointer, emits } = render(null, false);
    pointer('pointerdown', 1, 100, 100);
    pointer('pointermove', 1, 50, 50);
    expect(emits).toEqual([]);
  });

  it('forgets a cancelled finger: the one left drags, no pinch', () => {
    const { pointer, last } = render();
    pointer('pointerdown', 1, 100, 100);
    pointer('pointerdown', 2, 200, 100);
    pointer('pointercancel', 2, 200, 100);
    pointer('pointermove', 1, 58.889, 100);
    expect(last()!.zoom).toBe(1);
    expect(last()!.x).toBeCloseTo(0.6, 3);
  });

  it('clamps a stored framing out of range as it takes it in', () => {
    const { el, last } = render({ id: 'a1', x: -1, y: 2, zoom: 9 });
    const range = el.querySelector('input[aria-label="Zoom"]') as HTMLInputElement;
    range.value = '2';
    range.dispatchEvent(new Event('input'));
    expect(last()).toEqual({ id: 'a1', x: 0, y: 1, zoom: 2 });
  });

  it('takes the whole gesture inside its frame', () => {
    const { box } = render();
    expect(box.style.touchAction).toBe('none');
  });
});
