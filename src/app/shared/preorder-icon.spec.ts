import { TestBed } from '@angular/core/testing';
import { PreorderIcon } from './preorder-icon';

function render(bell: boolean): SVGElement {
  const fixture = TestBed.createComponent(PreorderIcon);
  fixture.componentRef.setInput('bell', bell);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('svg')!;
}

describe('PreorderIcon', () => {
  it('draws a box with a clock for a pre-order', () => {
    const svg = render(false);
    expect(svg.querySelector('circle')).not.toBeNull();
    expect(svg.querySelector('[data-part=bell]')).toBeNull();
  });

  it('draws the box with a bell when the release alert is on too', () => {
    const svg = render(true);
    expect(svg.querySelector('circle')).toBeNull();
    expect(svg.querySelector('[data-part=bell]')).not.toBeNull();
  });
});
