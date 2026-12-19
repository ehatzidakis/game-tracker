import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ArtFrame } from '../../../api/_lib/models.js';
import type { ImageSize } from '../core/igdb';
import { Cover } from './cover';

@Component({
  imports: [Cover],
  template: `
    <app-cover coverId="abc" name="Mudang" [dim]="true"><p class="foot">Cancelled</p></app-cover>
    <app-cover name="No art" [dim]="true" />
  `,
})
class Host {}

@Component({
  imports: [Cover],
  template: `
    <app-cover coverId="a9" [artwork]="true" />
    <app-cover coverId="a9" [artwork]="true" size="cover_small" />
    <app-cover coverId="c1" />
  `,
})
class ArtHost {}

@Component({
  imports: [Cover],
  template: `<app-cover
    [coverId]="id()"
    [artwork]="artwork()"
    [frame]="frame()"
    [size]="size()"
  />`,
})
class FrameHost {
  readonly id = signal('a1');
  readonly size = signal<ImageSize>('cover_big');
  readonly artwork = signal(true);
  readonly frame = signal<ArtFrame | null>(null);
}

describe('Cover framing', () => {
  function render(
    id: string,
    artwork: boolean,
    frame: ArtFrame | null,
    size: ImageSize = 'cover_big',
  ): HTMLImageElement {
    const fixture = TestBed.createComponent(FrameHost);
    fixture.componentInstance.id.set(id);
    fixture.componentInstance.size.set(size);
    fixture.componentInstance.artwork.set(artwork);
    fixture.componentInstance.frame.set(frame);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('img');
  }

  it('draws its own framing', () => {
    const img = render('a1', true, { id: 'a1', x: 0.3, y: 0.5, zoom: 2 });
    expect(img.style.transform).toBe('scale(2)');
    expect(img.style.objectPosition).toBe('30% 50%');
    expect(img.style.transformOrigin).toBe('30% 50%');
    // One size up within the screenshot family: same 16:9 crop as the editor's preview.
    expect(img.getAttribute('src')).toContain('t_screenshot_huge');
  });

  it('ignores a framing for another image', () => {
    const img = render('a1', true, { id: 'a2', x: 0.3, y: 0.5, zoom: 2 });
    expect(img.style.transform).toBe('');
    expect(img.getAttribute('src')).toContain('t_screenshot_big');
  });

  it('loads a zoomed IGDB cover at 720p', () => {
    const img = render('c1', false, { id: 'c1', x: 0.5, y: 0.5, zoom: 1.6 });
    expect(img.getAttribute('src')).toContain('t_720p');
  });

  it('loads a zoomed small size only one step up', () => {
    const zoomed = { x: 0.5, y: 0.5, zoom: 2 };
    expect(
      render('a1', true, { id: 'a1', ...zoomed }, 'cover_small').getAttribute('src'),
    ).toContain('t_screenshot_big/a1.jpg');
    expect(
      render('c1', false, { id: 'c1', ...zoomed }, 'cover_small').getAttribute('src'),
    ).toContain('t_cover_big/c1.jpg');
  });
});

describe('Cover', () => {
  it('loads an artwork big enough to crop to the card, a cover at its own size', () => {
    const fixture = TestBed.createComponent(ArtHost);
    fixture.detectChanges();
    const srcs = [...fixture.nativeElement.querySelectorAll('img')].map((img: HTMLImageElement) =>
      img.getAttribute('src'),
    );
    expect(srcs[0]).toContain('t_screenshot_big/a9.jpg');
    expect(srcs[1]).toContain('t_screenshot_med/a9.jpg');
    expect(srcs[2]).toContain('t_cover_big/c1.jpg');
  });

  it('greys out and fades only the art when dimmed, never what sits on it', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const [withArt, noArt] = fixture.nativeElement.querySelectorAll('app-cover') as HTMLElement[];

    const img = withArt.querySelector('img')!;
    expect(img.classList).toContain('grayscale');
    expect(img.classList).toContain('opacity-45');
    expect(withArt.classList).not.toContain('opacity-45');
    const foot = withArt.querySelector('.foot')!;
    for (let el: Element | null = foot; el && el !== withArt; el = el.parentElement) {
      expect(el.classList).not.toContain('opacity-45');
    }
    // No art: the name on the plain tile fades the same way.
    expect(noArt.querySelector('span')!.classList).toContain('opacity-45');
  });
});
