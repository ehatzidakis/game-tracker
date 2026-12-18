import { TestBed } from '@angular/core/testing';
import { PsPlusIcon } from './ps-plus-icon';

function render(greyed: boolean): SVGElement {
  const fixture = TestBed.createComponent(PsPlusIcon);
  fixture.componentRef.setInput('greyed', greyed);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('svg')!;
}

const fillOf = (svg: SVGElement, part: string) =>
  svg.querySelector(`[data-part=${part}]`)!.getAttribute('fill');

describe('PsPlusIcon', () => {
  it('draws the gold PS Plus cross with a darker edge', () => {
    const svg = render(false);
    expect(fillOf(svg, 'face')).toBe('#fdb913');
    expect(fillOf(svg, 'edge')).toBe('#b97806');
  });

  it('draws it in the text colour when greyed (no PS Plus)', () => {
    const svg = render(true);
    expect(fillOf(svg, 'face')).toBe('currentColor');
    expect(fillOf(svg, 'edge')).toBe('currentColor');
  });
});
