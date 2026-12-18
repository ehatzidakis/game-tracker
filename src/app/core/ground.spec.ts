import { applyGround, GROUNDS, themeColour } from './ground';

describe('the theme', () => {
  const root = document.documentElement;
  const metaColour = () =>
    document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

  beforeEach(() => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#000000';
    document.head.append(meta);
  });
  afterEach(() => {
    document.querySelector('meta[name="theme-color"]')?.remove();
    delete root.dataset['ground'];
    delete root.dataset['gradient'];
  });

  it('offers the two plain themes first, then the gradients', () => {
    expect(GROUNDS.filter((g) => !g.peak).map((g) => g.key)).toEqual(['black', 'slate']);
    expect(GROUNDS.map((g) => g.key)).toEqual([
      'black',
      'slate',
      'arcade',
      'synthwave',
      'plasma',
      'frost',
      'toxic',
      'inferno',
      'treasure',
      'rgb',
    ]);
  });

  it('sets a plain theme and the theme colour to match', () => {
    applyGround('slate');
    expect(root.dataset['ground']).toBe('slate');
    expect(root.dataset['gradient']).toBeUndefined();
    expect(metaColour()).toBe('#16181c');
  });

  it('turns the gradient on, with the status bar in the page colour like the gradient’s top', () => {
    applyGround('frost');
    expect(root.dataset['ground']).toBe('frost');
    expect(root.dataset['gradient']).toBeDefined();
    expect(metaColour()).toBe('#06111c');
    for (const g of GROUNDS.filter((o) => o.peak)) expect(themeColour(g)).toBe(g.ground);
  });

  it('goes back to the tokens’ own values for Black', () => {
    applyGround('arcade');
    applyGround('black');
    expect(root.dataset['ground']).toBeUndefined();
    expect(root.dataset['gradient']).toBeUndefined();
    expect(metaColour()).toBe('#000000');
  });
});
