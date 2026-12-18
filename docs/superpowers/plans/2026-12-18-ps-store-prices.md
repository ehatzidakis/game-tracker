# PS Store prices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The game page shows the Greek PS Store price beside the store button (sale %, PS Plus-only ✚, greyed for non-members), opening to a price history the app records, and Wishlist games alert when their price drops.

**Architecture:** A pure parser reads the public store page's embedded Apollo cache (`api/_lib/ps-store.ts`). Shared records in `psPrices/{igdbId}` hold the price and its history (`api/_lib/ps-prices.ts`), served by `GET /api/psn?game=` and refreshed when a day old, like OpenCritic scores. A daily-built queue lets the hourly job refresh every PS4/PS5 library game and send drop alerts. PS Plus membership is saved on the PlayStation link.

**Tech Stack:** Angular 22 (zoneless, signals), TanStack Query, Tailwind 4, Vitest via `npx ng test --watch=false`, Vercel functions, Firestore (firebase-admin), psn-api.

**Spec:** docs/superpowers/specs/2026-12-18-ps-store-prices-design.md

## Global Constraints

- Store: Greece only, `https://store.playstation.com/en-gr/concept/{conceptId}`, fetched server-side with a mobile Safari User-Agent and compression; no sign-in.
- Money is kept in cents (`basePriceValue`, `discountedValue`); currency EUR shown as `€59.99`.
- Only PS4 (IGDB platform 48) and PS5 (167) games are looked up.
- PS Plus means `serviceBranding` `PS_PLUS` on an `UPSELL` CTA. Other memberships (`GTA_PLUS`, catalog "Included") are ignored.
- Membership: `true` member, `false` not (Plus prices greyed), missing/unknown (shown as a member, but no Plus-only alerts).
- Alerts: Wishlist games only, never pre-ordered ones, never on first sight of a price, never when a sale ends, one per recorded change; off when `settings.priceAlerts === false`.
- No new Vercel function (12 of 12 used): the endpoint joins `api/psn.ts`.
- `psPrices/` is server-only: Firestore rules already deny anything outside `users/{uid}`.
- No What's new entry unless the owner asks at merge time.
- Mobile-only UI: no sideways scroll, no zoom; Lucide icons; DESIGN.md kept whole (never compacted); PLAN.md Log line when it lands.
- Prettier-clean (`npx prettier --check --end-of-line auto` on touched files).

## Rulings made while planning (spec refinements)

- **Edition:** among the concept's products, the one whose normalised name equals the IGDB game's normalised name; otherwise the store's `defaultProduct`. This gives GTA V's "Grand Theft Auto V (PS4® & PS5®)" (€39.99) instead of the lead GTA Online, and keeps "ELDEN RING PS4 & PS5". Cost if wrong: an odd edition on a few games, named in the panel.
- **Finding the concept:** IGDB `external_games` with source 36 (PlayStation Store; its `uid` is the concept id) comes first, before the website link. Elden Ring has no website link but has 10000333 there.
- **Store button target:** when the price record has a concept id, the existing store button links to the Greek concept page and shows even when IGDB has no website link. Otherwise it is unchanged.
- **Repeat drops:** "never twice for the same price" means never twice for the same recorded change. A sale that ends and returns at the same price alerts again, because it is a new drop.

## Review Focus

- A store page that changed shape (no cache, no `defaultProduct`, a CTA without `price`): no price, no crash, and the stored history is kept rather than wiped.
- Stacked sales (everyone -20%, Plus -35%) for a member, a non-member and an unknown user: the header, the panel's two sale lines and the alert body all use what that person would pay.
- A game page opened before the hourly run reaches a price change: the alert is still sent once, from the next hourly run, and not again.
- A game not sold in Greece, free to play, or catalog-only: nothing beside the button (or "Free"), and no alert.
- The price arriving after the header painted: nothing moves vertically. The row height is fixed by the 36px button, and the panel opens only on tap.

---

### Task 1: Store page parser

**Files:**

- Create: `api/_lib/ps-store.ts`
- Create: `src/app/core/fixtures/ps-store-10000333.json`, `src/app/core/fixtures/ps-store-201930.json`
- Test: `src/app/core/ps-store.spec.ts`

**Interfaces:**

- Produces (in `api/_lib/ps-store.ts`):

```ts
export interface StoreOffer {
  base: number;
  final: number;
  discount: string | null;
  endsAt: number | null;
}
export interface StorePrice {
  conceptId: string;
  productId: string;
  edition: string; // the product's name, as the store writes it
  free: boolean;
  price: StoreOffer | null; // what everyone pays (ADD_TO_CART, APPLICABLE)
  plusPrice: StoreOffer | null; // PS Plus price, only when lower than price.final
  launch: { price: number; at: number } | null; // from history.launchPrice
  lowest30: number | null; // from history.lowestRecentPrice, cents
}
export function normaliseStoreName(name: string): string;
export function moneyToCents(text: string): number | null; // "€69.99" → 6999, "Lowest price in last 30 days: €59.99" → 5999
export function storeIdsOf(url: string): { conceptId: string } | { productId: string } | null;
export function parseConceptPage(html: string, gameName: string): StorePrice | null;
```

- [ ] **Step 1: Save the fixtures.** Fetch `https://store.playstation.com/en-gr/concept/10000333` and `/201930` (mobile Safari UA, `--compressed`). From every `<script … type="application/json">` blob, merge the `cache` objects. Keep only the `Concept:{id}`, `Product:*` and `GameCTA:*` entries, and save each as `{ "cache": {…} }`. If either game's sale has changed since 2026-12-18, also hand-edit one CTA so that ER's fixture keeps a PS Plus `UPSELL` CTA (-35%, €38.99, `endTime`) and the `history` block.
- [ ] **Step 2: Write the failing tests** (`ps-store.spec.ts`; wrap a fixture as `<script id="env:a" type="application/json">${JSON.stringify(fixture)}</script>`):
  - `parseConceptPage(er, 'Elden Ring')` → edition `'ELDEN RING PS4 & PS5'`, `price` `{ base: 5999, final: 5999, discount: null }`, `plusPrice` `{ final: 3899, discount: '-35%' }` with a numeric `endsAt`, `launch.price` 6999, `lowest30` 5999.
  - `parseConceptPage(gta, 'Grand Theft Auto V')` → productId ends `GTAVCROSSGENBUND`, `price.final` 3999, `plusPrice` null (the GTA_PLUS "Included" CTA is ignored).
  - `parseConceptPage(gta, 'Something Else')` → falls back to the default product, `GTAOSTANDALONE01`.
  - `parseConceptPage('<html></html>', 'x')` and a cache whose CTAs have no `price` → `null`.
  - `normaliseStoreName('Grand Theft Auto V (PS4® & PS5®)')` and `normaliseStoreName('ELDEN RING PS4 & PS5')` → `'grand theft auto v'` and `'elden ring'`; ™ is dropped too.
  - `moneyToCents('€1,234.56')` → 123456; `moneyToCents('Included')` → null.
  - `storeIdsOf('https://store.playstation.com/en-us/concept/201930')` → `{ conceptId: '201930' }`; for a `/product/UP4133-PPSA07248_00-W40KBOLTGUNBNDL0` URL → `{ productId: … }`; for a non-store URL → null.
- [ ] **Step 3: Run** `npx ng test --watch=false --include src/app/core/ps-store.spec.ts`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement `api/_lib/ps-store.ts`.** Parse every JSON script and merge the caches. The concept is the single `Concept:*` entry with `defaultProduct`. Candidate products are `Concept.products` refs, or failing that the `defaultProduct`. Choose the one whose `normaliseStoreName(name)` equals `normaliseStoreName(gameName)`, else the default. Its `webctas` refs give the CTAs. `free` comes from the price's `isFree`.
- [ ] **Step 5: Run the test.** Expected: PASS.
- [ ] **Step 6: Commit:** `git add api/_lib/ps-store.ts src/app/core/ps-store.spec.ts src/app/core/fixtures && git commit -m "PS Store: read a game's price from the store page"`

### Task 2: Price records, lookup and the endpoint

**Files:**

- Create: `api/_lib/ps-prices.ts`
- Modify: `api/_lib/models.ts` (types), `api/psn.ts` (GET), `api/_lib/psn.ts` (export `psnAccessToken` if not already)
- Test: `src/app/core/ps-prices.spec.ts`

**Interfaces:**

- Consumes: Task 1's `StorePrice`, `parseConceptPage`, `storeIdsOf`, `normaliseStoreName`.
- Produces (types in `api/_lib/models.ts`):

```ts
export interface PricePoint {
  at: number;
  final: number | null;
  plusFinal: number | null;
} // final null: not for sale
export interface PsPriceRecord {
  igdbId: number;
  conceptId: string | null;
  foundBy: 'igdb' | 'website' | 'product' | 'search' | null;
  lookedUpAt: number; // when the concept was last looked for
  current: StorePrice | null;
  history: PricePoint[]; // newest first
  checkedAt: number;
  alertFrom: PricePoint | null; // the price before changes not yet alerted; null: nothing pending
}
export type PsPriceView = Pick<PsPriceRecord, 'conceptId' | 'current' | 'history'>;
```

- Produces (in `api/_lib/ps-prices.ts`): `recordPrice(record: PsPriceRecord | null, igdbId: number, price: StorePrice | null, conceptId, foundBy, now): PsPriceRecord` (pure); `isPriceStale(record, now): boolean` (checked 20 h ago or more; with no concept, looked up 7 days ago or more); `psPriceFor(db, igdbId, now = Date.now()): Promise<PsPriceRecord | null>`; `refreshPrice(db, igdbId, stored, now): Promise<PsPriceRecord>`.

- [ ] **Step 1: Write the failing tests** for `recordPrice` and `isPriceStale`:
  - With no record, the first price gives `history` `[{ at: now, final: 5999, plusFinal: 3899 }]` and `alertFrom` null.
  - The same price again leaves `history` unchanged and updates `checkedAt`.
  - A changed price is prepended, and `alertFrom` becomes the previous point.
  - A second change before alerts were sent keeps the older `alertFrom`.
  - `price` null (the page couldn't be read) keeps `current` and `history` as they were and only bumps `checkedAt`.
  - Staleness: 19 h old is not stale, 20 h is. With no concept, 6 days is not stale and 7 days is.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/ps-prices.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `refreshPrice` makes one IGDB query for the game (`name, platforms, websites.url, websites.type.type, external_games.uid, external_games.external_game_source`). If it's not on 48/167, the record has no concept. Otherwise it finds the concept in order:
  1. `external_games` source 36;
  2. a website concept URL;
  3. a website product URL, by fetching `en-us/product/{id}` and reading `conceptId` from a CTA `ActionParam`;
  4. `makeUniversalSearch(auth, name, 'MobileGames')` through `psnAccessToken`, keeping an exact `normaliseStoreName` match.

  A stored concept is reused without looking again. It then fetches the en-gr page, runs `parseConceptPage`, then `recordPrice`, and saves `psPrices/{igdbId}`. `psPriceFor` returns the stored record when it's not stale; otherwise it refreshes, and on any error logs it and returns the stored one.

- [ ] **Step 4: Add `GET /api/psn?game=<igdbId>`** to `api/psn.ts`. It checks `verifyUser` and a positive integer id (otherwise 400), then answers `PsPriceView | { conceptId: null, current: null, history: [] }`, or 502 on error. Update the file's top comment.
- [ ] **Step 5: Run the test.** Expected: PASS. Run `npx ng build`. Expected: success.
- [ ] **Step 6: Manual check.** With `npm start` restarted (the API doesn't reload), request `GET /api/psn?game=119133` with a signed-in token, from the app's console or the explore file. Expected: Elden Ring with its concept 10000333 and prices.
- [ ] **Step 7: Commit:** `"PS Store: keep each game's price and its changes, served to the game page"`

### Task 3: PS Plus membership on the PlayStation link

**Files:**

- Modify: `api/_lib/models.ts` (`PsnLink.plus?: boolean`), `api/_lib/psn.ts`
- Test: `src/app/core/psn-sync.spec.ts`

**Interfaces:**

- Produces: `PsnLink.plus?: boolean`; `withPlus(link: PsnLink, isPlus: boolean): PsnLink | null` (null when unchanged), exported from `api/_lib/psn.ts` or a pure sibling.

- [ ] **Step 1: Write the failing tests.** `withPlus(link, true)` on a link without `plus` → `{ …link, plus: true }`. On a link already `plus: true` → null. `true`→`false` → `{ …, plus: false }`.
- [ ] **Step 2: Run** the spec. Expected: FAIL.
- [ ] **Step 3: Implement.** `checkPsnAccount` sets `plus: profile.plus === 1`. `syncPsnUser`, on a successful sync, calls `getProfileFromAccountId(auth, link.accountId)`. When `withPlus` returns a link, it saves `{ psn: link }` with merge. A failed profile call only logs and never fails the sync.
- [ ] **Step 4: Run** the spec. Expected: PASS.
- [ ] **Step 5: Commit:** `"PlayStation: remember whether the account has PS Plus"`

### Task 4: Daily queue, hourly refresh and price-drop alerts

**Files:**

- Modify: `api/_lib/ps-prices.ts`, `api/_lib/models.ts` (`UserSettings.priceAlerts?: boolean`), `api/cron/daily.ts`, `api/cron/notify.ts`
- Test: `src/app/core/ps-prices.spec.ts`, `src/app/core/ps-prices-queue.spec.ts` (fake Firestore like `opencritic-queue.spec.ts`)

**Interfaces:**

- Consumes: Task 2's `refreshPrice`, `isPriceStale`, `PsPriceRecord`; Task 3's `PsnLink.plus`; `sendToUser` and `coverIcon` from `api/_lib/jobs.ts` (export `coverIcon`).
- Produces:
  - `payable(point: PricePoint, plus: boolean | undefined): number | null`: for `true`/`undefined` the lower of `final` and `plusFinal`; for `false` only `final`.
  - `priceDropNotice(game: Pick<TrackedGame,'igdbId'|'name'|'coverId'>, current: StorePrice, plus: boolean | undefined): PushPayload | null`. Title `` `${name} is cheaper` ``. Body like `€38.99 (-35%) with PS Plus`, or `€38.99 (-20%)`. `url` `/game/{id}`, `tag` `price-{id}`, icon the cover.
  - `runPsPriceRefresh(db, now, maxFetches = 40, { rebuild = false })`: the queue `meta/psPriceQueue` = `{ builtAt, ids }`. Every PS4/PS5 game in any library, built daily or when missing. The hourly run refreshes stale ones up to `maxFetches` and drops done ids.
  - `runPriceAlerts(db, now)`: for records with `alertFrom` (query `where('alertFrom', '!=', null)`), for each user, read `games/{igdbId}`. It skips games not on the Wishlist, pre-ordered games, and users with `priceAlerts === false`. It alerts when `payable(history[0], plus) < payable(alertFrom, plus)`, where `plus` is from `users/{uid}.psn?.plus`, then clears `alertFrom`.

- [ ] **Step 1: Write the failing tests:**
  - `payable` covers all three memberships and stacked sales: everyone 4799, Plus 3899 → member 3899, non-member 4799, unknown 3899.
  - `priceDropNotice` body text for a Plus-only sale and for an everyone sale.
  - `runPriceAlerts` with a fake db: alerts once for a member's Wishlist drop. No alert for: a non-member's Plus-only drop; an unknown user's Plus-only drop; a pre-ordered game; `priceAlerts: false`; a price rise. After the run, `alertFrom` is null, so a second run sends nothing.
  - `runPsPriceRefresh` fetches at most `maxFetches` and only stale records. With `rebuild`, the queue holds only PS4/PS5 games (stub `refreshPrice` through an injectable fetcher argument, as the OpenCritic queue test does).
- [ ] **Step 2: Run** both specs. Expected: FAIL.
- [ ] **Step 3: Implement.** Wire them in:
  - **`api/cron/daily.ts`:** `runPsPriceRefresh(db, Date.now(), 40, { rebuild: true })`, caught on its own like OpenCritic.
  - **`api/cron/notify.ts`, hourly:** `runPsPriceRefresh(db, Date.now(), HOURLY_PRICE_FETCHES)`, then `runPriceAlerts(db)`, each caught on its own, with `HOURLY_PRICE_FETCHES = 40`. Update both files' top comments.
- [ ] **Step 4: Run** both specs, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit:** `"PS Store: check library prices daily and alert Wishlist price drops"`

### Task 5: Price beside the store button, and its history

**Files:**

- Create: `src/app/core/ps-price.ts` (service and pure display helpers)
- Modify: `src/app/pages/game/game.ts`, `src/app/pages/game/game.html`
- Test: `src/app/core/ps-price.spec.ts`, `src/app/pages/game/game.spec.ts`

**Interfaces:**

- Consumes: `PsPriceView` (Task 2), `library.settings().psn?.plus` (Task 3).
- Produces:
  - `PsPriceService.price(igdbId): Promise<PsPriceView>`, calling `GET /api/psn?game=` with the ID token.
  - `priceTag(view, plus): { now: string; was: string | null; discount: string | null; plus: 'on' | 'greyed' | null; plusPrice: string | null } | null`:
    - a member or unknown user leads with the Plus price when it's lower;
    - a non-member gets the everyone price, then the Plus price with `plus: 'greyed'`;
    - free gives `{ now: 'Free', … }`;
    - no `current.price` gives null.
  - `historyRows(view)`, newest first: the dated points, then `Launch · Feb 2022`.

- [ ] **Step 1: Write the failing tests** (`ps-price.spec.ts`), pinning every header row in the spec's sketch:
  - `€59.99` with nothing else;
  - an everyone sale: now `€38.99`, was `€59.99`, `-35%`;
  - Plus only for a member: `plus: 'on'`;
  - Plus only for a non-member: now `€59.99`, plusPrice `€38.99`, `plus: 'greyed'`;
  - stacked sales for all three memberships;
  - `Free`;
  - null.

  Also `historyRows` order, with the launch row last.

- [ ] **Step 2: Write the failing component tests** (`game.spec.ts`, mock `PsPriceService` in `render()` like `editionsOf`):
  - the price shows beside the store button;
  - it's a button with `aria-expanded="false"`, and tapping it shows the panel with the edition name and history rows;
  - a non-member (`settings.psn.plus = false`) sees the greyed Plus price;
  - no price leaves nothing beside the button;
  - a record with a concept id makes the store button link to `https://store.playstation.com/en-gr/concept/{id}`, even with no IGDB website.
- [ ] **Step 3: Run** both specs. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - **Query:** key `['ps-price', id]`, staleTime 1 h, `retry: false`, enabled only for a PS4/PS5 game (details platforms, or the tracked copy's while details load).
  - **Header:** the store button and the price sit in one `flex items-center gap-2` row, keeping the button's `mt-2.5` and 36px height. The price is a glass pill button.
  - **Panel:** directly after `</header>`, folded on every visit, and reset with the other open state when the game id changes. Contents: the edition, one line per sale with its end date, "Lowest in 30 days", the history rows, the launch row last. Greyed means the `text-faint` colour and a `PS Plus only` label for screen readers.
  - **✚:** Lucide `plus` in a small circle; pick its colour within DESIGN.md.
- [ ] **Step 5: Run** both specs and the full suite. Expected: PASS. `npx ng build`. Expected: success.
- [ ] **Step 6: Commit:** `"Game page: the PS Store price beside its button, opening to its history"`

### Task 6: The Settings switch, and the docs

**Files:**

- Modify: `src/app/pages/settings/settings.html`, `DESIGN.md`, `PLAN.md`

- [ ] **Step 1: Add the switch.** In Settings → Release alerts, add a "Wishlist price drops" `role="switch"` row, copying "Tell me about updates". `aria-checked` is `s.priceAlerts !== false`, and a tap does `saveSettings({ priceAlerts: s.priceAlerts === false })`. The group footer gains a sentence: price drops are for Wishlist games on the PlayStation Store. Its server behaviour is covered by Task 4's `priceAlerts: false` test.
- [ ] **Step 2: Update DESIGN.md.** Header price, panel, greyed Plus, ✚, the switch. Add to the existing game-page bullets; don't compact.
- [ ] **Step 3: Update PLAN.md.** Add a Log line under 2026-12-18.
- [ ] **Step 4: Check.** Run the full suite and `npx ng build`, and run Prettier on touched files. Expected: all green.
- [ ] **Step 5: Commit:** `"Settings: a switch for Wishlist price drops; design and plan notes"`
