# Settings in tabs, with one Alerts section

## Why

The Settings page is one long scroll of eleven sections. The owner wants it shorter to find
things in: alerts in one place with one switch, related sections merged, and the page split into
tabs.

## What changes

**Tabs.** A segmented control under the pinned title: **Alerts · Sync · Personalize · Account**.

| Tab         | Sections, in order                                     |
| ----------- | ------------------------------------------------------ |
| Alerts      | Alerts                                                 |
| Sync        | Calendar subscription, PlayStation                     |
| Personalize | Default platform, Background, Library                  |
| Account     | Friends, What's new, Account                           |

The page opens on Alerts on a fresh launch, and on the last tab you picked while the app stays
open (like the Library's tab), so coming back from Theme, Wallpaper, Game art or Tab order lands
on Personalize. Tabs swap instantly.

**Alerts** replaces Release alerts and Event alerts:

1. **Notifications**: this phone's push switch, as today (with today's line under it for
   unsupported, blocked, on and off). While it isn't on, the rows below are hidden.
2. **Games with alerts**: new account setting `releaseAlerts`, on unless turned off. Under it,
   while on, one **When** row: the days-before picker and the time side by side.
3. **Wishlist price drops**: `priceAlerts`, as today.
4. **Before events**: `eventAlertMinutes`, as today (on = 1 hour until changed). Under it, while
   on, one **When** row with the minutes-before picker. Events have no time of day.

Rows under a switch open and close with the same grid-rows animation the search row uses, off
under reduced motion. Send a test notification is gone.

**Library** (Personalize) takes in Covers: Tab order, Game names, Prices for owned games, with one
footer covering both switches.

Friends, What's new and Account are unchanged apart from moving to the Account tab.

## Server

- `releaseAlerts === false` stops release-day alerts for bell games (`runNotify`) and, the owner
  having raised no objection to it, the "New date for …" and "… was cancelled" notifications
  (`runDailyRefresh`). The dates themselves still refresh. The owner wants this told: the Alerts
  footer says that with Games with alerts off, new dates and cancellations don't notify either.
- `api/push-test.ts` and its `scripts/dev.ts` route go, with `PushService.sendTest` (my call:
  nothing else uses them, and it frees a Vercel function).

## Approaches

- **Tabs in the page** (picked): one route, a signal for the tab, sections wrapped in `@if`. Small
  change, keeps every section's code where it is.
- **A route per tab** (`/settings/alerts` …): deep links and back-button history per tab, but four
  components or a router outlet for one page, and the tab bar's Settings link would need to
  pick one. Not worth it for a page this size.
- **Collapsible sections instead of tabs**: keeps one scroll but doesn't make it shorter to look at.

## Left to the builder

Footer wording for the new Alerts and Library sections, in the page's existing voice. DESIGN.md
and PLAN.md's Log get the change. No What's new entry unless the owner asks at merge.
