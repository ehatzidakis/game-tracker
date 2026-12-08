import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
