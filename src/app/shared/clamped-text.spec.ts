import { TestBed } from '@angular/core/testing';
import { ClampedText } from './clamped-text';

/** jsdom lays nothing out: make a clamped paragraph report the text's height against its box. */
function layout(textHeight: number, boxHeight: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(textHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(boxHeight);
}

async function render(text: string) {
  const fixture = TestBed.createComponent(ClampedText);
  fixture.componentRef.setInput('text', text);
  await fixture.whenStable();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { el, fixture, more: () => el.querySelector('button') };
}

describe('ClampedText', () => {
  afterEach(() => vi.restoreAllMocks());

  it('offers More when the text runs past its lines, however few characters it has', async () => {
    layout(100, 60);
    const { el, fixture, more } = await render('Short, but with\n\nparagraph breaks.');
    expect(more()?.textContent?.trim()).toBe('More');
    more()!.click();
    await fixture.whenStable();
    expect(el.querySelector('p')!.classList).not.toContain('line-clamp-3');
    expect(more()).toBeNull();
  });

  it('offers nothing when the text fits, however long it is', async () => {
    layout(60, 60);
    const { more } = await render('x'.repeat(170));
    expect(more()).toBeNull();
  });
});
