import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SearchButton } from './search-button';
import { SearchField } from './search-field';

/** A page's collapsible field and its toolbar button, as the Calendar and Library have them. */
@Component({
  imports: [SearchField, SearchButton],
  template: `
    <app-search-field
      #search
      [collapsible]="true"
      label="Search your calendar"
      [query]="query()"
      (queryChange)="query.set($event)"
    />
    <app-search-button [field]="search" />
    <p class="elsewhere">A game, or empty space</p>
  `,
})
class Host {
  readonly query = signal('');
}

async function render(query = '') {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.query.set(query);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  document.body.appendChild(el);
  const detect = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return {
    fixture,
    el,
    detect,
    field: () => el.querySelector('app-search-field') as HTMLElement,
    input: () => el.querySelector('input[type=search]') as HTMLInputElement,
    toggle: () => el.querySelector('app-search-button button') as HTMLButtonElement,
    elsewhere: () => el.querySelector('.elsewhere') as HTMLElement,
  };
}

/** A finger down and up on `el`, `moved` px apart (a scroll when far enough). */
function tap(el: HTMLElement, moved = 0): void {
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
  el.dispatchEvent(
    new MouseEvent('pointerup', { bubbles: true, clientX: 10, clientY: 10 + moved }),
  );
}

describe('SearchField, collapsible', () => {
  afterEach(() => document.body.replaceChildren());

  it('starts closed: no space, nothing to reach', async () => {
    const { field, toggle } = await render();
    expect(field().classList).toContain('search-closed');
    expect(field().querySelector('[inert]')).not.toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens from the button with the field focused, in the same tap', async () => {
    const { field, input, toggle, detect } = await render();
    toggle().click();
    // Focus happens inside the tap (iOS raises the keyboard only then), before any re-render.
    expect(document.activeElement).toBe(input());
    await detect();
    expect(field().classList).not.toContain('search-closed');
    expect(field().querySelector('[inert]')).toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().getAttribute('aria-controls')).toBe(input().id);
  });

  it('closes from the button, clearing the search', async () => {
    const { fixture, field, input, toggle, detect } = await render();
    toggle().click();
    await detect();
    input().value = 'zelda';
    input().dispatchEvent(new Event('input'));
    await detect();
    toggle().click();
    await detect();
    expect(fixture.componentInstance.query()).toBe('');
    expect(field().classList).toContain('search-closed');
    expect(document.activeElement).not.toBe(input());
  });

  it('closes when left empty, and stays open with a search in it', async () => {
    const { field, input, toggle, detect } = await render();
    toggle().click();
    await detect();
    input().value = 'zelda';
    input().dispatchEvent(new Event('input'));
    input().blur();
    await detect();
    expect(field().classList).not.toContain('search-closed');
    input().value = '';
    input().dispatchEvent(new Event('input'));
    input().focus();
    input().blur();
    await detect();
    expect(field().classList).toContain('search-closed');
  });

  it('closes from the button when leaving the field closed it first (iOS order)', async () => {
    const { field, input, toggle, detect } = await render();
    toggle().click();
    await detect();
    // iPhone: the field loses focus on the way to the tap, before the button's click.
    toggle().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    input().blur();
    toggle().click();
    await detect();
    expect(field().classList).toContain('search-closed');
    expect(document.activeElement).not.toBe(input());
  });

  it('closes an empty field on a tap anywhere else', async () => {
    const { field, input, toggle, elsewhere, detect } = await render();
    toggle().click();
    await detect();
    tap(elsewhere());
    await detect();
    expect(field().classList).toContain('search-closed');
    expect(document.activeElement).not.toBe(input());
  });

  it('keeps a search on a tap elsewhere, dropping the keyboard', async () => {
    const { field, input, toggle, elsewhere, detect } = await render();
    toggle().click();
    await detect();
    input().value = 'zelda';
    input().dispatchEvent(new Event('input'));
    tap(elsewhere());
    await detect();
    expect(field().classList).not.toContain('search-closed');
    expect(document.activeElement).not.toBe(input());
  });

  it('stays open through a scroll that starts elsewhere', async () => {
    const { field, toggle, elsewhere, detect } = await render();
    toggle().click();
    await detect();
    tap(elsewhere(), 60);
    await detect();
    expect(field().classList).not.toContain('search-closed');
  });

  it('stays open on a tap in the field itself', async () => {
    const { field, input, toggle, detect } = await render();
    toggle().click();
    await detect();
    tap(input());
    await detect();
    expect(field().classList).not.toContain('search-closed');
  });

  it('shows open with a search kept from before', async () => {
    const { field, input, toggle } = await render('mario');
    expect(field().classList).not.toContain('search-closed');
    expect(input().value).toBe('mario');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });
});

describe('SearchField, always open', () => {
  it('has no closed state', async () => {
    @Component({
      imports: [SearchField],
      template: `<app-search-field label="Search your games" />`,
    })
    class Plain {}
    const fixture = TestBed.createComponent(Plain);
    fixture.detectChanges();
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector('app-search-field')!;
    expect(field.classList).not.toContain('search-closed');
    expect(field.querySelector('[inert]')).toBeNull();
  });
});
