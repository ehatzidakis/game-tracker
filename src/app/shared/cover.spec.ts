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

describe('Cover', () => {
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
