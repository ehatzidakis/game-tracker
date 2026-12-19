import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SearchField } from './search-field';

/** A page's toolbar button and its collapsible field, wired as the Calendar and Library do. */
@Component({
  imports: [SearchField],
  template: `
    <app-search-field
      #search
      [collapsible]="true"
      label="Search your calendar"
      [query]="query()"
      (queryChange)="query.set($event)"
    />
    <button
      type="button"
      class="toggle"
      aria-label="Search"
      [attr.aria-expanded]="search.shown()"
      [attr.aria-controls]="search.fieldId"
      (pointerdown)="$event.preventDefault()"
      (click)="search.toggle()"
    ></button>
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
    toggle: () => el.querySelector('button.toggle') as HTMLButtonElement,
  };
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
