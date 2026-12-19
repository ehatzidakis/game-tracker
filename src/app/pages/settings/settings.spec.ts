import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type UserSettings } from '../../../../api/_lib/models.js';
import { AuthService } from '../../core/auth.service';
import { BackdropService } from '../../core/backdrop';
import { GroundService } from '../../core/ground';
import { LibraryService } from '../../core/library.service';
import { NamesService } from '../../core/names';
import { PsnAddAll } from '../../core/psn-add-all.service';
import { PsnService } from '../../core/psn.service';
import { PushService, type PushState } from '../../core/push.service';
import { ToastService } from '../../core/toast.service';
import { WallpaperService } from '../../core/wallpaper';
import { WhatsNew } from '../../core/whats-new';
import { SettingsPage } from './settings';

const ALERTS_FOOTER =
  'Games with alerts covers games with the bell on, and new dates and cancellations for every game: off, none of those are sent, but dates still update in the app. Archived events stay quiet.';

/** Renders the Settings page over stubbed services. `click(label)` taps the switch or button with that label. */
export function render({
  push = 'on',
  settings: patch = {},
}: { push?: PushState; settings?: Partial<UserSettings> } = {}) {
  const settings = signal<UserSettings>({ ...DEFAULT_SETTINGS, ...patch });
  const saved: Partial<UserSettings>[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: signal(null) } },
      {
        provide: LibraryService,
        useValue: {
          settings,
          loaded: signal(true),
          games: signal([]),
          saveSettings: (p: Partial<UserSettings>) => {
            saved.push(p);
            settings.update((s) => ({ ...s, ...p }));
          },
        },
      },
      {
        provide: PushService,
        useValue: { state: signal(push), busy: signal(false), enabledHere: () => push === 'on' },
      },
      { provide: GroundService, useValue: { current: signal('black') } },
      { provide: NamesService, useValue: { shown: signal(true), set: () => undefined } },
      { provide: BackdropService, useValue: { url: signal(null), current: signal(null) } },
      { provide: WallpaperService, useValue: { option: signal(null) } },
      { provide: WhatsNew, useValue: { unseen: signal(false), seen: () => undefined } },
      { provide: ToastService, useValue: { show: () => undefined, error: () => undefined } },
      { provide: PsnService, useValue: { link: signal(null), linked: signal(false) } },
      { provide: PsnAddAll, useValue: { busy: signal(false) } },
    ],
  });
  // jsdom has no ResizeObserver (the pinned top uses one).
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const fixture = TestBed.createComponent(SettingsPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (label: string) => {
    const button = el.querySelector<HTMLElement>(
      `[role="switch"][aria-labelledby="${labelId(el, label)}"]`,
    )!;
    button.click();
    fixture.detectChanges();
  };
  return { fixture, el, saved, click };
}

function labelId(el: HTMLElement, text: string): string {
  const p = [...el.querySelectorAll<HTMLElement>('p[id]')].find(
    (n) => n.textContent!.trim() === text,
  )!;
  return p.id;
}

/** The nearest reveal around the row labelled `text`. */
const revealOf = (el: HTMLElement, text: string) =>
  el.querySelector(`#${labelId(el, text)}`)!.closest<HTMLElement>('.reveal')!;
/** The reveal that follows the row labelled `text`. */
const revealAfter = (el: HTMLElement, text: string) =>
  el.querySelector(`#${labelId(el, text)}`)!.closest('.row')!.nextElementSibling as HTMLElement;

describe('SettingsPage alerts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('hides the alert switches until notifications are on', () => {
    const off = render({ push: 'off' });
    let reveal = revealOf(off.el, 'Games with alerts');
    expect(reveal.classList).toContain('reveal-closed');
    expect(reveal.hasAttribute('inert')).toBe(true);
    TestBed.resetTestingModule();
    const on = render({ push: 'on' });
    reveal = revealOf(on.el, 'Games with alerts');
    expect(reveal.classList).not.toContain('reveal-closed');
    expect(reveal.hasAttribute('inert')).toBe(false);
  });

  it('keeps them hidden when notifications are blocked or unsupported', () => {
    for (const push of ['denied', 'unsupported'] as const) {
      const { el } = render({ push });
      const reveal = revealOf(el, 'Games with alerts');
      expect(reveal.classList).toContain('reveal-closed');
      expect(reveal.hasAttribute('inert')).toBe(true);
      expect(el.querySelector('[aria-labelledby="push-label"]')).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('treats Games with alerts as on when never set', () => {
    const { el } = render({ settings: { releaseAlerts: undefined } });
    const sw = el.querySelector(`[aria-labelledby="${labelId(el, 'Games with alerts')}"]`)!;
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(revealAfter(el, 'Games with alerts').classList).not.toContain('reveal-closed');
  });

  it('turns Games with alerts off and on', () => {
    const { fixture, el, saved, click } = render();
    click('Games with alerts');
    expect(saved).toEqual([{ releaseAlerts: false }]);
    expect(revealAfter(el, 'Games with alerts').classList).toContain('reveal-closed');
    click('Games with alerts');
    expect(saved).toEqual([{ releaseAlerts: false }, { releaseAlerts: true }]);
    fixture.detectChanges();
    expect(revealAfter(el, 'Games with alerts').classList).not.toContain('reveal-closed');
  });

  it('puts the day and the time in one When row', () => {
    const { el } = render();
    const rows = revealAfter(el, 'Games with alerts').querySelectorAll('.row');
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector('select')).not.toBeNull();
    expect(rows[0].querySelector('input[type=time]')).not.toBeNull();
  });

  it('shows the events When row only while Before events is on', () => {
    const { el, saved, click } = render({ settings: { eventAlertMinutes: null } });
    expect(revealAfter(el, 'Before events').classList).toContain('reveal-closed');
    click('Before events');
    expect(saved).toEqual([{ eventAlertMinutes: 60 }]);
    expect(revealAfter(el, 'Before events').classList).not.toContain('reveal-closed');
  });

  it('words the Notifications row for each push state', () => {
    const lines = {
      unsupported: 'Open the app from its home-screen icon to turn these on.',
      denied: 'Blocked. Allow them in iPhone Settings \u2192 Notifications \u2192 Questloggd.',
      on: 'On for this phone.',
      off: 'Off. Turn on to get alerts on this phone.',
    } as const;
    for (const [push, line] of Object.entries(lines) as [PushState, string][]) {
      const { el } = render({ push });
      const text = el.querySelector('#push-label')!.nextElementSibling!.textContent!;
      expect(text.replace(/\s+/g, ' ').trim(), push).toBe(line);
      TestBed.resetTestingModule();
    }
  });

  it('has no test notification', () => {
    const { el } = render();
    expect(el.textContent).not.toContain('Send a test notification');
  });

  it('says that games off also silences new dates and cancellations', () => {
    const { el } = render({ push: 'on' });
    const footer = el
      .querySelector('#alerts-title')!
      .closest('section')!
      .querySelector('.group-footer')!;
    expect(footer.textContent!.replace(/\s+/g, ' ').trim()).toBe(ALERTS_FOOTER);
  });
});
