# Settings in Tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split Settings into four tabs (Alerts · Sync · Personalize · Account), with one Alerts section behind a master switch, and Covers folded into Library.

**Architecture:** One route, one component. A signal holds the tab (remembered in a module variable while the app is open, like the Library's tab); each tab's sections sit in an `@switch` case. Rows under a switch use the search row's grid-rows reveal. A new account setting `releaseAlerts` gates release-day, new-date and cancelled notifications on the server.

**Tech Stack:** Angular 22 (zoneless, signals), Tailwind 4, Vitest via `npx ng test`, Vercel functions in `api/`.

**Spec:** docs/superpowers/specs/2026-12-19-settings-tabs-design.md

## Global Constraints

- Mobile only: no zoom, no sideways scroll; text inputs and selects 16px or more (the page uses 17px).
- Many files are CRLF: use the Edit tool, or normalise `\r\n` before scripted edits and restore it.
- Tests: `npx ng test --watch=false` (one file: `--include <spec>`). API types: `npx tsc --noEmit -p tsconfig.api.json`. Build: `npx ng build` (the existing initial-budget warning is expected). Prettier on touched files: `npx prettier --check --end-of-line auto <files>` (never reformat DESIGN.md or PLAN.md).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; commit by path.
- Never touch `.env`. Never stop port 4200.
- Copy rules (exact):
  - Tabs: `Alerts`, `Sync`, `Personalize`, `Account`.
  - Alerts rows: `Notifications`, `Games with alerts`, `When`, `Wishlist price drops`, `Before events`, `When`.
  - Notifications row line, by push state: unsupported `Open the app from its home-screen icon to turn these on.`; denied `Blocked. Allow them in iPhone Settings → Notifications → Questloggd.`; on `On for this phone.`; off `Off. Turn on to get alerts on this phone.`
  - Alerts footer (shown while notifications are on): `Games with alerts covers games with the bell on, and new dates and cancellations for every game: off, none of those are sent, but dates still update in the app. Archived events stay quiet.`
  - Library footer: `Game names off: dates and other details move onto the covers, on this phone only. Prices for owned games off: PS Store prices show only on Wishlist games and games not in your library.`

## Review Focus

- **Push state other than on/off** (unsupported, denied): the three switches stay hidden and not focusable; only the Notifications row's line shows. Pinned in Task 2.
- **Collapsed rows reachable by VoiceOver or Tab**: hidden reveal rows carry `inert`, as the search row does (bind `[attr.inert]`; jsdom has no `inert` property). Pinned in Task 2.
- **Users with no `releaseAlerts` stored**: treated as on, on the server and in the switch. Pinned in Tasks 1 and 2.
- **Coming back from Theme / Tab order**: lands on Personalize, not Alerts. Pinned in Task 3.
- **Narrow phones (320px)**: the When row with the day picker and time must not wrap or overflow; check at 320px in the dev server after Task 2.

---

### Task 1: Server — `releaseAlerts` gates game notifications; test route gone

**Files:**
- Modify: `api/_lib/models.ts` (UserSettings), `api/_lib/release.ts`, `api/_lib/jobs.ts`, `scripts/dev.ts`
- Delete: `api/push-test.ts`
- Test: `src/app/core/release.spec.ts`

**Interfaces:**
- Produces: `UserSettings.releaseAlerts?: boolean` (doc comment: "Release-day alerts for bell games, and new-date and cancelled notifications for every game. On unless turned off."); `gameAlertsOn(settings: Pick<UserSettings, 'releaseAlerts'>): boolean` exported from `api/_lib/release.ts`.

- [ ] **Step 1: Write the failing test** in `src/app/core/release.spec.ts`:

```ts
describe('gameAlertsOn', () => {
  it('is on unless turned off', () => {
    expect(gameAlertsOn({})).toBe(true);
    expect(gameAlertsOn({ releaseAlerts: true })).toBe(true);
    expect(gameAlertsOn({ releaseAlerts: false })).toBe(false);
  });
});
```

- [ ] **Step 2: Run it** — `npx ng test --watch=false --include src/app/core/release.spec.ts`. Expected: FAIL, `gameAlertsOn` not exported.
- [ ] **Step 3: Implement** `releaseAlerts` on `UserSettings` and `gameAlertsOn` (`settings.releaseAlerts !== false`). In `jobs.ts`: `runNotify` skips the user (`continue`) before reading games when `!gameAlertsOn(settings)`; `runDailyRefresh` still writes every refreshed game but sends the "New date for …" and the cancelled notice only when `gameAlertsOn(settings)`. Update both functions' doc comments to say so.
- [ ] **Step 4: Delete** `api/push-test.ts` and its import and `'/api/push-test'` route in `scripts/dev.ts`.
- [ ] **Step 5: Verify** — the release spec passes; `npx tsc --noEmit -p tsconfig.api.json` is clean; `grep -rn "push-test" api scripts` finds nothing.
- [ ] **Step 6: Commit** — `Alerts: one switch for game notifications, on the server; test notification route gone`.

### Task 2: The Alerts section

**Files:**
- Modify: `src/app/pages/settings/settings.html`, `src/app/pages/settings/settings.ts`, `src/app/core/push.service.ts` (remove `sendTest`), `src/styles.css`
- Create: `src/app/pages/settings/settings.spec.ts`

**Interfaces:**
- Consumes: `UserSettings.releaseAlerts` (Task 1).
- Produces: the spec's render helper `render({ push?: PushState; settings?: Partial<UserSettings> })` returning `{ fixture, el, saved, click(label) }`, used by Task 3. Stub every injected service with `useValue` objects holding just the members the template and class read (signals for state; no-op functions for actions), plus `provideRouter([])`. Settings stub as in `library-tabs.spec.ts`: a signal, and `saveSettings` that records the patch and applies it.
- CSS: the existing `.search-collapsible` rules gain the selectors `.reveal`, `.reveal.reveal-closed`, `.reveal > .reveal-inner` (same rules, same reduced-motion off). The search field is untouched.

Markup: replace the Release alerts and Event alerts sections with one `Alerts` section (bell icon) holding one `.grouped` list:
1. `Notifications` row: the line by push state (Global Constraints copy), and the switch when the state is on or off (`togglePush`, as today).
2. A `.reveal` wrapper, closed unless push is `on`, `[attr.inert]` while closed, holding:
   - `Games with alerts` switch (`aria-checked` = `releaseAlerts !== false`; click saves `{ releaseAlerts: <the opposite> }`), then a `.reveal` closed unless that's on, holding one `When` row: the existing days `<select sheetPicker>` (with its chevrons) and the existing time input side by side, right-aligned, one row.
   - `Wishlist price drops` switch, as today.
   - `Before events` switch (`toggleEventAlerts`, as today), then a `.reveal` closed unless `eventAlertMinutes` is set, holding the `When` row with the minutes picker (when off, the select shows the default choice).
3. The Alerts footer, only while push is `on`.

Remove `sendTest` from the page and from `PushService`.

- [ ] **Step 1: Write the failing tests** in `settings.spec.ts` (names and assertions):
  - `hides the alert switches until notifications are on`: push `off` → the reveal holding `Games with alerts` has `reveal-closed` and an `inert` attribute; push `on` → neither.
  - `keeps them hidden when notifications are blocked or unsupported`: push `denied` and `unsupported` → closed, inert, and no switch on the Notifications row.
  - `treats Games with alerts as on when never set`: settings without `releaseAlerts` → its switch `aria-checked="true"`, its When reveal open.
  - `turns Games with alerts off and on`: click it twice → `saved` is `[{ releaseAlerts: false }, { releaseAlerts: true }]`; while off its When reveal is closed.
  - `puts the day and the time in one When row`: that reveal holds one `.row` containing both a `select` and an `input[type=time]`.
  - `shows the events When row only while Before events is on`: `eventAlertMinutes: null` → closed; click → `saved` has `{ eventAlertMinutes: 60 }` and it opens.
  - `has no test notification`: no element's text includes `Send a test notification`.
  - `says that games off also silences new dates and cancellations`: push `on` → the section's footer text equals the Alerts footer copy.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/settings/settings.spec.ts`. Expected: FAIL (no Alerts section; the old markup).
- [ ] **Step 3: Implement** the markup, CSS selectors and removals above.
- [ ] **Step 4: Verify** — the settings spec passes; the full suite passes; `npx ng build` succeeds. On the dev server (port 4300) at 320px width the When row fits on one line.
- [ ] **Step 5: Commit** — `Settings: one Alerts section behind the Notifications switch`.

### Task 3: Tabs, the Sync tab, Library with Game names, and docs

**Files:**
- Create: `src/app/pages/settings/settings-tabs.ts`
- Modify: `src/app/pages/settings/settings.html`, `src/app/pages/settings/settings.ts`, `src/app/pages/settings/settings.spec.ts`, `DESIGN.md` (the Settings sections entry, around line 293, and the Game names / Reorderable list paths "Settings → Covers →" → "Settings → Personalize → Library →"), `PLAN.md` (a Log line)

**Interfaces:**
- Consumes: Task 2's `render` helper.
- Produces in `settings-tabs.ts`: `type SettingsTab = 'alerts' | 'sync' | 'personalize' | 'account'`; `SETTINGS_TABS: readonly { key: SettingsTab; label: string }[]` in that order with the Global Constraints labels; `rememberSettingsTab(tab: SettingsTab): void`; `rememberedSettingsTab(): SettingsTab` (`'alerts'` until one is remembered); `forgetSettingsTab(): void` (for tests). A module variable, like `pages/library/library-tabs.ts`.

Markup: in `.pinned-top`, under the tab title, `<div class="segmented mt-3" role="tablist" aria-label="Settings">` with one `role="tab"` button per tab (`aria-selected`, `class="px-0! text-[12.5px]!"`), as the Library does. Sections in an `@switch` on the tab:
- alerts: Alerts.
- sync: Calendar subscription, PlayStation.
- personalize: Default platform, Background, Library (rows: Tab order, Game names, Prices for owned games; the Library footer copy). The Covers section is gone.
- account: Friends, What's new, Account.
The first section of each tab gets the top spacing the first section has today (`pt-4`).

- [ ] **Step 1: Write the failing tests** in `settings.spec.ts` (`afterEach` calls `forgetSettingsTab()`):
  - `opens on Alerts with four tabs`: tab texts `['Alerts', 'Sync', 'Personalize', 'Account']`; Alerts `aria-selected="true"`.
  - `shows each tab's sections`: after clicking each tab, the `.section-title` texts are Alerts `['Alerts']`; Sync `['Calendar subscription', 'PlayStation']`; Personalize `['Default platform', 'Background', 'Library']`; Account `['Friends', 'What’s new', 'Account']`.
  - `remembers the tab while the app is open`: click Personalize, destroy the fixture, render again → Personalize selected and its sections shown.
  - `keeps Game names in Library`: on Personalize, the Library section's row labels are `Tab order`, `Game names`, `Prices for owned games`, and no section is titled `Covers`.
- [ ] **Step 2: Run** the settings spec. Expected: the four new tests FAIL; Task 2's pass.
- [ ] **Step 3: Implement** `settings-tabs.ts`, the tab control and the `@switch`.
- [ ] **Step 4: Docs** — DESIGN.md's Settings sections entry describes the four tabs and their sections, the Alerts section (master switch, three switches, When rows revealed, the footer), Library with Game names, no test button; the section icon list drops Event alerts and Covers. PLAN.md's Log gets `2026-12-19: Settings in tabs (Alerts · Sync · Personalize · Account), one Alerts switch, Games with alerts also gates new dates and cancellations; branch settings-tabs.`
- [ ] **Step 5: Verify** — the full suite passes; `npx tsc --noEmit -p tsconfig.api.json` clean; `npx ng build` succeeds; Prettier clean on the touched code files.
- [ ] **Step 6: Commit** — `Settings: four tabs, Sync for Calendar and PlayStation, Game names in Library`.
