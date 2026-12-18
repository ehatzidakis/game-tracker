# PS Store Button and Price for DLC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give DLC pages a PlayStation Store button (the add-on's page, else the main game's) and the add-on's Greek price, history and Wishlist alerts.

**Architecture:** A DLC (IGDB `parent_game` + `game_type` 1, 2 or 13) takes an add-on path in `lookUpPrice`: find the main game's concept as games are found, find the add-on via IGDB's `EP…` link or PlayStation's `MobileAddOns` search (concept and name checked), read its price from the Greek product page, and save it as the record's only edition with `addOnId`. The endpoint adds `storeUrl`; the client prefers it.

**Tech Stack:** Angular 22 (zoneless, signals, TanStack Query), Vercel functions (TypeScript), Firestore (firebase-admin), psn-api, Vitest via `ng test`.

**Spec:** docs/superpowers/specs/2026-12-18-ps-store-dlc-design.md (builds on 2026-12-18-ps-store-prices-design.md and 2026-12-18-ps-store-editions-design.md).

## Global Constraints

- Branch `ps-store-prices`; never commit to master; never push.
- Add-on path only for a game with IGDB `parent_game` and `game_type` 1, 2 or 13; every other game keeps today's path unchanged.
- An add-on is accepted only when its product page's concept (and, for search results, the result's `conceptId`) equals the main game's concept, and (for search results) its name matches. IGDB links: `EP…` product ids only; `UP…` ignored.
- Names match when equal after `normaliseStoreName`, or equal after also removing the main game's normalised name from the front of either. The search result's `nameEn` is used when present, else `name`. Several matches: the first in the search's order.
- At most two add-on searches on a DLC's first lookup: the DLC's name, then `"<main game> <DLC name>"` only if the first found nothing and the DLC's normalised name doesn't start with the main game's.
- A PSN search or IGDB that doesn't answer is a failed check (throw: last record kept, `retryAt` an hour on; first lookup saves nothing), never "not found".
- Record: `addOnId: string | null` (written on every new record; `null` for games) and `addOnOf: number | null` (the main game's IGDB id on the add-on path). A stored record without the `addOnId` field is read as missing. A DLC with `addOnOf` set and `addOnId` null is searched again 7 days after `lookedUpAt`.
- `PsPriceView.storeUrl`: `https://store.playstation.com/en-gr/product/<addOnId>`, else `https://store.playstation.com/en-gr/concept/<conceptId>`, else null.
- Client button: `storeUrl` from the price view, else IGDB's link for the game, else (a DLC) the main game's library copy's `psStoreUrl`, else none.
- No new Vercel function file; no extra store requests for games.
- Tests: `npx ng test --watch=false --include <spec>`; full suite `npx ng test --watch=false`; `npx tsc --noEmit -p tsconfig.api.json`; `npx ng build` (an initial-budget warning, 24.84 kB over, predates this plan).
- Prettier `npx prettier --check --end-of-line auto <touched files>`; `iconv -f UTF-8 -t UTF-8 <file> >/dev/null` on touched files; edit with the Edit tool (Windows writes have mis-saved €). TS4111 bracket access in specs. Never read `.env`. No What's new entry; keep PLAN.md's Log; never compact DESIGN.md.

## Review Focus

1. A search result named like the DLC but from another game's concept (Agents of Mayhem's "Lazarus Agent Pack" for Cronos: Lazarus): rejected; no price. (Task 1 match test; Task 2 lookup test.)
2. PSN search failing (expired NPSSO, network): the DLC keeps its last record and retries within the hour, never saved as "not found" for 7 days. (Task 2 test.)
3. A standalone expansion or bundle with a parent game (`game_type` 4 or 3): stays on the game path and keeps the price it gets today. (Task 2 test.)
4. A DLC whose add-on isn't found: no price, the button opens the main game's Greek page, and the next search waits 7 days. (Task 2 and Task 3 tests.)
5. A DLC record saved before this change (no `addOnId`): read as missing and rebuilt; no main-game price shown as the DLC's. (Task 2 test.)

---

### Task 1: Read an add-on's product page and the add-on search

**Files:**
- Modify: `api/_lib/ps-store.ts`
- Create: `src/app/core/fixtures/ps-store-product-lazarus.json` (trimmed from `https://store.playstation.com/en-gr/product/EP4176-PPSA24096_00-TITAN0LAZARUSDLC`: keep the JSON blobs' `cache` entries `Concept:10011556`, `Product:EP4176-PPSA24096_00-TITAN0LAZARUSDLC` and its `GameCTA:*` entries, in the shape the existing `ps-store-10000333.json` fixture uses)
- Existing fixture: `src/app/core/fixtures/psn-addon-search-lazarus.json` (live `MobileAddOns` reply for "Cronos: Lazarus", already trimmed)
- Test: `src/app/core/ps-store.spec.ts`

**Interfaces:**
- Consumes: `StoreEditions`, `StorePrice`, `normaliseStoreName`, the internal `mergedCache`/per-product offer helper in `ps-store.ts`.
- Produces:
  ```ts
  export interface AddOnHit { productId: string; conceptId: string; name: string }
  /** The product's price as a one-edition StoreEditions; conceptId is the page's Concept; null if absent or unpriced. */
  export function parseProductPage(html: string, productId: string): StoreEditions | null;
  /** The MobileAddOns search reply's results, in order; nameEn when present, else name. [] for anything else. */
  export function addOnsFromSearch(reply: unknown): AddOnHit[];
  export function addOnNameMatches(storeName: string, dlcName: string, mainName: string): boolean;
  ```

- [ ] **Step 1: Write the failing tests:**
  ```ts
  describe('parseProductPage', () => {
    it('reads Lazarus: €9.99, its own product as the only edition, under Cronos', () => {
      const r = parseProductPage(page(lazarus), 'EP4176-PPSA24096_00-TITAN0LAZARUSDLC')!;
      expect(r.conceptId).toBe('10011556');
      expect(r.defaultProductId).toBe('EP4176-PPSA24096_00-TITAN0LAZARUSDLC');
      expect(r.editions.map((e) => [e.edition, e.price?.final, e.plusPrice])).toEqual([['Cronos: Lazarus', 999, null]]);
    });
    it('finds nothing for a product the page does not hold', () =>
      expect(parseProductPage(page(lazarus), 'EP0000-XXXX00000_00-NOTHERE000000000')).toBeNull());
    it('finds nothing unless the price is in euros', () => { /* fixture copy with currencyCode 'USD' */ });
  });
  describe('addOnsFromSearch', () => {
    it('lists the hits in order with their concept', () =>
      expect(addOnsFromSearch(lazarusSearch)).toEqual([
        { productId: 'EP4176-PPSA24096_00-TITAN0LAZARUSDLC', conceptId: '10011556', name: 'Cronos: Lazarus' },
        { productId: 'EP4062-CUSA03067_00-AOMAGENTLAZARUS2', conceptId: '211321', name: 'Agents of Mayhem - Lazarus Agent Pack' },
      ]));
    it('gives [] for a reply of another shape', () => expect(addOnsFromSearch({ foo: 1 })).toEqual([]));
  });
  describe('addOnNameMatches', () => {
    it.each([
      ['Cronos: Lazarus', 'Cronos: Lazarus', 'Cronos: The New Dawn', true],
      ['ELDEN RING Tarnished Pack', 'Elden Ring: Tarnished Pack', 'Elden Ring', true],
      ['ELDEN RING Shadow of the Erdtree PS4 & PS5', 'Shadow of the Erdtree', 'Elden Ring', true],
      ['Agents of Mayhem - Lazarus Agent Pack', 'Cronos: Lazarus', 'Cronos: The New Dawn', false],
      ['ELDEN RING Tarnished Pack', 'Elden Ring: Shadow of the Erdtree', 'Elden Ring', false],
      ['GTA Online: Criminal Enterprise Starter Pack', 'Grand Theft Auto Online: Criminal Enterprise Starter Pack', 'Grand Theft Auto V', false],
    ])('%s / %s → %s', (store, dlc, main, ok) => expect(addOnNameMatches(store, dlc, main)).toBe(ok));
  });
  ```
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/ps-store.spec.ts`. Expected: FAIL (not exported).
- [ ] **Step 3: Implement** the three functions; `parseProductPage` reuses the per-product offer logic `parseConceptEditions` uses, and takes the page's concept from the `Concept:` cache entry whose `products`/`defaultProduct` reference the product (else the only `Concept:` entry; none: null).
- [ ] **Step 4: Run** the spec, then the full suite and `npx tsc --noEmit -p tsconfig.api.json`. Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add api/_lib/ps-store.ts src/app/core/ps-store.spec.ts src/app/core/fixtures/ps-store-product-lazarus.json src/app/core/fixtures/psn-addon-search-lazarus.json
  git commit -m "PS Store: read an add-on's product page and the add-on search"
  ```

### Task 2: The add-on path in the lookup, record and endpoint

**Files:**
- Modify: `api/_lib/models.ts`, `api/_lib/ps-price-record.ts`, `api/_lib/ps-prices.ts`, `api/psn.ts`
- Test: `src/app/core/ps-prices.spec.ts`, `src/app/core/ps-prices-refresh.spec.ts` (stub `fetch` by URL as it already does; the PSN search goes through `fetch` to PlayStation's search host — route it to the search fixture)

**Interfaces:**
- Consumes: `parseProductPage`, `addOnsFromSearch`, `addOnNameMatches` (Task 1); `findConcept`, `fetchPage`, `recordPrice`, `isPriceRecord`, `isPriceStale`, `psPriceFor`, `refreshPrice` (on the branch).
- Produces:
  ```ts
  // models.ts — PsPriceRecord gains:
  /** The add-on's product id when this game is a DLC sold under its main game's concept; null otherwise. */
  addOnId: string | null;
  /** The main game's IGDB id when this game took the add-on path; null for games. */
  addOnOf: number | null;
  // PsPriceView gains:
  /** The Greek store page to open: the add-on's product page, else the concept page; null with neither. */
  storeUrl: string | null;
  // ps-prices.ts — PriceLookup gains addOnId and addOnOf; lookUpPrice's knownConcept gains addOnId.
  ```
  `isPriceRecord` also requires the `addOnId` field. `isPriceStale`: `addOnOf !== null && addOnId === null` → stale 7 days after `lookedUpAt` (before the other rules, after `retryAt`). `recordPrice` takes and writes `addOnId`/`addOnOf`.

- [ ] **Step 1: Write the failing tests** (IGDB stubbed per test; Cronos 320137 with `external_games` source 36 uid `10011556`; Lazarus 404917 `game_type` 1, `parent_game` Cronos, platforms `[167]`):
  - "finds a DLC's add-on by search and prices it from its product page": record `addOnId` `'EP4176-PPSA24096_00-TITAN0LAZARUSDLC'`, `addOnOf` 320137, `conceptId` `'10011556'`, the edition at 999; the view's `storeUrl` is the en-gr product URL.
  - "rejects a hit from another game's concept": search reply with only the Agents of Mayhem hit → `addOnId` null, `addOnOf` 320137, no editions, view `storeUrl` = `https://store.playstation.com/en-gr/concept/10011556`.
  - "rejects a product page whose concept isn't the main game's" (search hit claims 10011556, page's Concept is another id) → no add-on.
  - "uses IGDB's EP link without searching, and ignores a UP link" (assert no search request in the first case; a search in the second).
  - "searches '<main> <DLC>' only when the first search finds nothing and the name lacks the main game's".
  - "refreshes a found add-on from its product page with no search".
  - "searches again for a missing add-on only after 7 days" (`isPriceStale` at 6 and 7 days).
  - "keeps the last record when the PSN search fails, and retries in an hour" (search request 500 → stored record unchanged, `retryAt` +1 h; with nothing stored: rejects, nothing saved).
  - "keeps a standalone expansion (game_type 4) on the game path".
  - "reads a record without addOnId as missing" (`isPriceRecord`).
  - Existing game tests: `storeUrl` is the concept URL; `addOnId`/`addOnOf` null.
- [ ] **Step 2: Run** the two specs. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement** the add-on path (IGDB query gains `game_type, parent_game.name, parent_game.platforms, parent_game.websites.url, parent_game.external_games.uid, parent_game.external_games.external_game_source`), the record fields, staleness, refresh, and `storeUrl` in `GET /api/psn` (also on the empty view: null).
- [ ] **Step 4: Run** the specs, the full suite, tsc, build. Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add api/_lib/models.ts api/_lib/ps-price-record.ts api/_lib/ps-prices.ts api/psn.ts src/app/core/ps-prices.spec.ts src/app/core/ps-prices-refresh.spec.ts
  git commit -m "PS Store prices: find a DLC's add-on and price it"
  ```

### Task 3: The store button on DLC pages

**Files:**
- Modify: `src/app/pages/game/game.ts` (`psStoreUrl`), `DESIGN.md` (game-page PS Store passage), `PLAN.md` (Log: "PS Store button and price on DLC pages. No What's new entry.")
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Consumes: `PsPriceView.storeUrl` (Task 2); `mainGame()` and `parent()` in game.ts.
- Produces: `psStoreUrl` = view `storeUrl` ?? IGDB link (`psStoreUrlOf(details)` or the library copy's `psStoreUrl`) ?? (a DLC) `mainGame()?.psStoreUrl` ?? null.

- [ ] **Step 1: Write the failing tests** (`game.spec.ts`):
  - "a DLC page links its store button to the add-on page from the price" (view `storeUrl` product URL).
  - "a DLC whose add-on wasn't found links to the main game's Greek page" (view `storeUrl` concept URL, no price pill).
  - "while the price loads, a DLC page links to its main game's store page from the library" (no IGDB link, `mainGame().psStoreUrl` set, price query pending).
  - "a game's button prefers the price's storeUrl over IGDB's link" (replaces today's concept-link test).
- [ ] **Step 2: Run** the spec. Expected: FAIL.
- [ ] **Step 3: Implement**, update DESIGN.md (in place) and PLAN.md.
- [ ] **Step 4: Run** the spec, full suite, tsc, build, Prettier, iconv. Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/app/pages/game/game.ts src/app/pages/game/game.spec.ts DESIGN.md PLAN.md
  git commit -m "Game page: the PS Store button on DLC pages"
  ```

## Closing checks

- Live check (controller): run `lookUpPrice(404917, null, token)` for Cronos: Lazarus and `lookUpPrice` for Elden Ring: Tarnished Pack. Expected: Lazarus `addOnId` `EP4176-PPSA24096_00-TITAN0LAZARUSDLC` at 999; Tarnished Pack found under concept 10000333.
- Restart `npm start` so the owner's phone gets the new API.
