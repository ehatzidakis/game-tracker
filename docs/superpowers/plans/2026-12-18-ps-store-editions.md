# PS Store Prices for Every Edition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show every edition's PS Store price in the game page's price panel, let each person pick the edition the header price, history and Wishlist price-drop alerts are about.

**Architecture:** The concept page parser returns every priced edition plus a default. `psPrices/{igdbId}` keeps per-edition current price, history and pending alert, with a top-level `alertPending` flag for the alert query. The API returns every edition; the client picks one (your library copy's `psEdition`, else an in-page pick, else the default) and feeds it to the existing `priceTag`/`saleLines`/`historyRows`.

**Tech Stack:** Angular 22 (zoneless, signals, TanStack Query), Vercel functions (TypeScript), Firestore (firebase-admin on the server), Vitest via `ng test`.

**Spec:** docs/superpowers/specs/2026-12-18-ps-store-editions-design.md (builds on docs/superpowers/specs/2026-12-18-ps-store-prices-design.md).

## Global Constraints

- Branch `ps-store-prices`; never commit to master; never push.
- Same one store page fetch per game; no new store requests; no new Vercel function file (the free plan caps them at 12).
- A record without the new shape (no `editions` map) is read as missing everywhere it's read (the old ones exist only from local testing).
- Default edition: named like the game (`normaliseStoreName` equal), else the store's `defaultProduct` if it has a price, else the first priced product in the store's order. No priced product: no price.
- An edition missing from a later check keeps its history and `alertFrom`; its `current` becomes null. A page that can't be read: every edition's `current` null, history kept. A store that doesn't answer: unchanged behaviour (throws, `retryAt` an hour on).
- Edition list shows only when 2 or more editions have a current price; rows in the store's order.
- Shortened names: drop trailing platform tags ("PS4 & PS5", "(PS4™ & PS5™)", "(PlayStation®5)", "PS5", "PS4"); drop a leading game name only at a word boundary and only when what's left starts with an uppercase letter or a digit (after `:`, `-`, `–` and spaces). Two rows reading the same: both show their store names with only the platform tags dropped.
- Alerts compare the user's edition (pick if it has a current price, else the default) only; switching a pick never alerts. Non-default edition alert body: `"<short name>: €79.99 (-20%)"`; default edition body unchanged. Title stays `"<Game> is cheaper"`.
- PS Plus rules unchanged: unknown membership counts as a member for display and as not a member for alerts; non-member Plus prices greyed (`text-faint`).
- Picking on a library game saves `psEdition` (a product id) on `users/{uid}/games/{id}`; outside the library the pick holds for the visit and is saved if the game is added on that visit.
- Mobile-only layout: no sideways scroll; rows wrap, prices never cut.
- Tests: `npx ng test --watch=false --include <spec>`; full suite `npx ng test --watch=false`. API type check `npx tsc --noEmit -p tsconfig.api.json`. Build `npx ng build` (a 24.56 kB initial-budget warning predates this plan).
- Prettier: `npx prettier --check --end-of-line auto <files>` on touched files only.
- Specs are type-checked with TS4111: bracket access for `process.env['X']` and index signatures.
- Windows: edit files with the Edit tool, never Python/PowerShell writes (they have mis-saved the € sign). Check touched files with `iconv -f UTF-8 -t UTF-8 <file> >/dev/null`.
- Never read, print or copy `.env`.
- No What's new entry. Keep PLAN.md's Log updated; never compact DESIGN.md.

## Review Focus

1. A page that lists fewer editions than last time (a glitch or a delisting): the other editions keep their prices and every edition keeps its history; a pick on the missing one shows the default. (Task 2 test: "keeps a missing edition's history and alert, with no current price".)
2. A pick saved on an edition that no longer has a price: header, panel and alerts all use the default, and nothing errors. (Task 2 `chooseEdition` test; Task 3 alert test; Task 4 page test.)
3. A user who changes their pick between a price change and the hourly alert run: the alert follows the current pick, never the old one, and never fires for the switch itself. (Task 3 tests.)
4. A long edition name on a 360px screen with a sale and a greyed Plus price: the row wraps, nothing scrolls sideways or gets cut. (Task 4 class test; the owner checks on the phone.)
5. An old-shape record in Firestore (from local testing) reaching the endpoint, the hourly refresh or the alert step: read as missing, refreshed into the new shape, never a crash. (Task 2 test: "treats an old-shape record as missing".)

---

### Task 1: Parse every edition from the concept page

**Files:**
- Modify: `api/_lib/ps-store.ts`
- Test: `src/app/core/ps-store.spec.ts` (fixtures `src/app/core/fixtures/ps-store-10000333.json`, `ps-store-201930.json` already hold every edition)

**Interfaces:**
- Consumes: the existing `StorePrice`, `StoreOffer`, `normaliseStoreName`, `mergedCache`, `pricesOf`, `offerOf` in `ps-store.ts`.
- Produces:
  ```ts
  export interface StoreEditions {
    conceptId: string;
    /** Named like the game, else the store's default product if priced, else the first priced. */
    defaultProductId: string;
    /** Every product of the concept with a price or free, in the store's order. */
    editions: StorePrice[];
  }
  export function parseConceptEditions(html: string, gameName: string, conceptId: string): StoreEditions | null;
  export function shortEditionName(edition: string, gameName: string): string;
  ```
  `parseConceptPage` is removed (its only caller, `lookUpPrice`, moves to `parseConceptEditions` in Task 2); its existing tests are rewritten against `parseConceptEditions` (each one asserts on the default edition: `editions.find(e => e.productId === result.defaultProductId)`), keeping every rule they pin (CTA rules, EUR, requested concept only, script blobs that aren't JSON).

- [ ] **Step 1: Write the failing tests** in `ps-store.spec.ts`:
  ```ts
  describe('parseConceptEditions', () => {
    it('reads every Elden Ring edition in the store order, the base game as default', () => {
      const result = parseConceptEditions(page(er), 'Elden Ring', '10000333')!;
      expect(result.defaultProductId).toBe('EP0700-PPSA04609_00-ELDENRING0000000');
      expect(result.editions.map((e) => [e.productId, e.price?.final, e.plusPrice?.final ?? null])).toEqual([
        ['EP0700-PPSA04609_00-ELDENRING0000000', 5999, 3899],
        ['EP0700-PPSA04609_00-ELDENRINGSOTEE00', 7999, null],
        ['EP0700-PPSA04609_00-ELDENRINGSOTEPB0', 4999, null],
        ['EP0700-PPSA04609_00-ELDENRINGDX00001', 9999, null],
      ]);
      expect(result.editions[1].edition).toBe('ELDEN RING Shadow of the Erdtree Edition PS4 & PS5');
    });
    it('defaults to the edition named like the game, not the store default (GTA V)', () => {
      const result = parseConceptEditions(page(gta), 'Grand Theft Auto V', '201930')!;
      expect(result.defaultProductId).toBe('EP1004-PPSA01721_00-GTAVCROSSGENBUND');
      expect(result.editions.map((e) => e.price?.final)).toEqual([3999, 1999, 4999]);
      expect(result.editions[2].plusPrice?.final).toBe(2499);
    });
    it("defaults to the store's default product when no name matches", () => {
      expect(parseConceptEditions(page(gta), 'Something Else', '201930')!.defaultProductId)
        .toBe('EP1004-PPSA01721_00-GTAOSTANDALONE01');
    });
    it('defaults to the first priced edition when the default product has no price', () => {
      // copy of the GTA fixture with GTAOSTANDALONE01's CTAs removed
      expect(parseConceptEditions(page(withoutDefaultCtas), 'Something Else', '201930')!.defaultProductId)
        .toBe('EP1004-PPSA01721_00-GTAVCROSSGENBUND');
    });
    it('leaves out an edition with no price', () => {
      expect(parseConceptEditions(page(withoutDefaultCtas), 'Something Else', '201930')!.editions).toHaveLength(2);
    });
  });
  describe('shortEditionName', () => {
    it.each([
      ['ELDEN RING Shadow of the Erdtree Edition PS4 & PS5', 'Elden Ring', 'Shadow of the Erdtree Edition'],
      ['ELDEN RING PS4 & PS5', 'Elden Ring', 'ELDEN RING'],
      ['Grand Theft Auto V (PS4™ & PS5™)', 'Grand Theft Auto V', 'Grand Theft Auto V'],
      ['Grand Theft Auto Online (PlayStation®5)', 'Grand Theft Auto V', 'Grand Theft Auto Online'],
      ['Grand Theft Auto VI: Ultimate Edition', 'Grand Theft Auto VI', 'Ultimate Edition'],
      ['Grand Theft Auto V and Great White Shark Card Bundle', 'Grand Theft Auto V', 'Grand Theft Auto V and Great White Shark Card Bundle'],
      ['Grand Theft Auto VI: Ultimate Edition', 'Grand Theft Auto V', 'Grand Theft Auto VI: Ultimate Edition'],
    ])('%s → %s', (edition, game, short) => expect(shortEditionName(edition, game)).toBe(short));
  });
  ```
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/ps-store.spec.ts`. Expected: FAIL (functions not exported).
- [ ] **Step 3: Implement** `parseConceptEditions` (factor today's per-product offer selection into a helper and run it for `concept.products`, adding `defaultProduct` if it isn't listed; each edition's `launch`/`lowest30` from its own blocks) and `shortEditionName` per the Global Constraints rule. Rewrite the old `parseConceptPage` tests against `parseConceptEditions` and delete `parseConceptPage`.
- [ ] **Step 4: Run** the spec again. Expected: PASS. Then `npx tsc --noEmit -p tsconfig.api.json` fails only where `ps-prices.ts` still imports `parseConceptPage` (fixed in Task 2; leave it).
- [ ] **Step 5: Commit**
  ```bash
  git add api/_lib/ps-store.ts src/app/core/ps-store.spec.ts
  git commit -m "PS Store: read every edition's price from the concept page"
  ```
  (The API type check goes green again at the end of Task 2; the commit message of Task 2 says so.)

### Task 2: Per-edition records, refresh and endpoint

**Files:**
- Modify: `api/_lib/models.ts`, `api/_lib/ps-price-record.ts`, `api/_lib/ps-prices.ts` (lookup, refresh, `psPriceFor`, queue read), `api/psn.ts` (GET view)
- Test: `src/app/core/ps-prices.spec.ts`, `src/app/core/ps-prices-refresh.spec.ts`, `src/app/core/ps-prices-queue.spec.ts`

**Interfaces:**
- Consumes: `StoreEditions`, `parseConceptEditions` (Task 1).
- Produces (in `models.ts`):
  ```ts
  export interface EditionRecord {
    productId: string;
    current: StorePrice | null;
    /** Newest first. */
    history: PricePoint[];
    /** The price before this edition's changes not yet alerted; null: nothing pending. */
    alertFrom: PricePoint | null;
  }
  export interface PsPriceRecord {
    igdbId: number;
    conceptId: string | null;
    foundBy: 'igdb' | 'website' | 'product' | 'search' | null;
    lookedUpAt: number;
    defaultProductId: string | null;
    /** Product ids in the store's order; editions gone from the page stay, after the rest. */
    order: string[];
    editions: Record<string, EditionRecord>;
    /** Some edition has alertFrom set: what the alert step queries. */
    alertPending: boolean;
    checkedAt: number;
    retryAt?: number;
  }
  export type EditionView = Pick<EditionRecord, 'productId' | 'current' | 'history'>;
  export interface PsPriceView {
    conceptId: string | null;
    defaultProductId: string | null;
    /** In `order`. */
    editions: EditionView[];
  }
  ```
  In `ps-price-record.ts`:
  ```ts
  export function recordPrice(record: PsPriceRecord | null, igdbId: number, found: StoreEditions | null,
    conceptId: string | null, foundBy: PsPriceRecord['foundBy'], now: number): PsPriceRecord;
  export function isPriceStale(record: PsPriceRecord, now: number): boolean; // "has a price" = some edition's current
  export function isPriceRecord(data: unknown): data is PsPriceRecord; // has an `editions` object and an `order` array
  /** The pick if it has a current price, else the default if it has one, else the first in order with one; null if none. */
  export function chooseEdition<T extends { productId: string; current: unknown }>(
    editions: T[], defaultProductId: string | null, pick: string | null | undefined): T | null;
  ```
  `PriceLookup.price` becomes `editions: StoreEditions | null`. `psPriceFor` and `runPsPriceRefresh` treat a stored document that fails `isPriceRecord` as missing.

- [ ] **Step 1: Write the failing tests** (rewrite the existing `recordPrice`/`isPriceStale` tests for the new shape, keeping every behaviour they pin, and add):
  - `ps-prices.spec.ts`:
    - "records every edition, in the store's order, with its first history point" — from an `editions(...)` helper building a `StoreEditions` of two editions A (5999) and B (7999): `order` `['A','B']`, `editions['B'].history` `[{at: now, final: 7999, plusFinal: null}]`, `alertPending` false.
    - "sets alertFrom only on the edition whose price changed" — A 5999→4999, B unchanged: `editions['A'].alertFrom` is the 5999 point, `editions['B'].alertFrom` null, `alertPending` true.
    - "keeps a missing edition's history and alert, with no current price" — stored A and B (B with a pending `alertFrom`), next check has only A: `editions['B'].current` null, `editions['B'].history` and `alertFrom` unchanged, `order` `['A','B']`.
    - "drops every current price when the page can't be read, keeping histories" — `found` null.
    - `chooseEdition`: pick with a price → pick; pick without a current price → default; unknown pick → default; default without a price → first with one; none → null.
    - `isPriceStale`: 2 hours when no edition has a current price; 20 hours otherwise (keep the `retryAt` tests).
    - "treats an old-shape record as missing" — `isPriceRecord({ current: null, history: [] })` false.
  - `ps-prices-refresh.spec.ts`: keep its five tests on the new shape (the stored fixture record becomes one edition `P`), and add "rebuilds an old-shape stored record in the new shape" (stored doc `{ igdbId, current: …, history: […] }`, store page with no price → saved doc passes `isPriceRecord`).
  - `ps-prices-queue.spec.ts`: existing tests compile and pass on the new shape.
- [ ] **Step 2: Run** the three specs. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement** the types, `recordPrice` per edition (same change/`alertFrom` rules as today, applied to each edition by product id; `alertPending` = any edition's `alertFrom`; `defaultProductId` from `found`, kept when `found` is null), `isPriceStale`, `isPriceRecord`, `chooseEdition`; `lookUpPrice` → `parseConceptEditions`; `psPriceFor`/`runPsPriceRefresh` guards; `GET /api/psn` returns `{ conceptId, defaultProductId, editions: order.map(id => ({ productId, current, history })) }` (and `{ conceptId: null, defaultProductId: null, editions: [] }` with no record). `runPriceAlerts` only needs to compile here (Task 3 rewrites it): read the default edition so its existing tests still pass.
- [ ] **Step 4: Run** the three specs, `npx tsc --noEmit -p tsconfig.api.json`. Expected: PASS, no type errors (client files that read `PsPriceView` may fail the full Angular build until Task 4; run the full suite and list any such failures in your report as expected).
- [ ] **Step 5: Commit**
  ```bash
  git add api/_lib/models.ts api/_lib/ps-price-record.ts api/_lib/ps-prices.ts api/psn.ts src/app/core/ps-prices*.spec.ts
  git commit -m "PS Store prices: keep every edition's price and history"
  ```

### Task 3: Alerts follow each person's edition

**Files:**
- Modify: `api/_lib/ps-prices.ts` (`runPriceAlerts`, `priceDropNotice`), `api/_lib/models.ts` (`TrackedGame.psEdition`)
- Test: `src/app/core/ps-prices.spec.ts`

**Interfaces:**
- Consumes: `PsPriceRecord`, `chooseEdition` (Task 2), `shortEditionName` (Task 1).
- Produces:
  ```ts
  // models.ts, TrackedGame, under "Yours":
  /** The PS Store edition (a product id) whose price, history and alerts you see; missing: the default. */
  psEdition?: string | null;
  // ps-prices.ts
  export function priceDropNotice(game: Pick<TrackedGame, 'igdbId' | 'name' | 'coverId'>, current: StorePrice,
    plus: boolean | undefined, editionName?: string | null): PushPayload | null;
  ```
  `runPriceAlerts` queries `where('alertPending', '==', true)`, clears every edition's `alertFrom` and `alertPending` in one update with the `lastUpdateTime` precondition (as today), and per Wishlist user compares only `chooseEdition(record editions in order, defaultProductId, game.psEdition)`'s `alertFrom` against its `history[0]`. The notice names the edition (`shortEditionName(current.edition, game.name)`) only when it isn't the default.

- [ ] **Step 1: Write the failing tests** (`ps-prices.spec.ts`, using the existing fake db and `send` stub):
  - "alerts a user about the edition they picked" — A unchanged, B 7999→5999; user with `psEdition: 'B'` gets one notice with body `'Deluxe Edition: €59.99'` when B's store name is `'ELDEN RING Deluxe Edition PS4 & PS5'` and the game is `'Elden Ring'`; a user with no pick gets none.
  - "alerts a user without a pick about the default edition, with today's body" — A 5999→4999: body `'€49.99'`.
  - "uses the default for a pick that has no price now" — pick `'C'` (in the record, `current` null); A dropped → alert.
  - "never alerts for a switch of pick" — no `alertFrom` anywhere, user picked the cheaper B → no notice, `alertPending` untouched (the query doesn't return it).
  - "clears every edition's alertFrom and alertPending before sending" — after a run where the send throws, the doc has no edition `alertFrom` and `alertPending` false.
  - Keep the encoding guard: `notice.body.charCodeAt(…)` of the `€` is `0x20ac` in the named-edition case.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/ps-prices.spec.ts`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** the spec and `npx tsc --noEmit -p tsconfig.api.json`. Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add api/_lib/ps-prices.ts api/_lib/models.ts src/app/core/ps-prices.spec.ts
  git commit -m "PS Store prices: alerts follow each person's edition"
  ```

### Task 4: The edition list on the game page

**Files:**
- Modify: `src/app/core/ps-price.ts`, `src/app/core/library.service.ts` (`GameEdits` gains `'psEdition'`; `add` gains a last optional `extras: Pick<TrackedGame, 'psEdition'> = {}` spread into the new game), `src/app/pages/game/game.ts`, `src/app/pages/game/game.html`, `DESIGN.md` (the game-page price passage), `PLAN.md` (Log line, "No What's new entry")
- Test: `src/app/core/ps-price.spec.ts`, `src/app/pages/game/game.spec.ts`, `src/app/core/library.service.spec.ts` (the `extras` spread)

**Interfaces:**
- Consumes: `PsPriceView`, `EditionView`, `chooseEdition` (Task 2), `shortEditionName` (Task 1), `TrackedGame.psEdition` (Task 3).
- Produces (in `ps-price.ts`):
  ```ts
  /** `priceTag`, `saleLines` and `historyRows` now take the chosen edition (an EditionView), not the whole view. */
  export interface EditionRow {
    productId: string;
    /** shortEditionName, or the store name minus platform tags when two rows would read the same. */
    name: string;
    /** "€59.99", or "Free". */
    price: string;
    discount: string | null;
    /** The PS Plus price when lower, e.g. "€38.99". */
    plusPrice: string | null;
    picked: boolean;
  }
  /** One row per edition with a current price, in order; [] when fewer than two. */
  export function editionRows(view: PsPriceView | null | undefined, pickedId: string | null, gameName: string): EditionRow[];
  ```
  In `game.ts`: `pagePick = signal<string | null>(null)` (reset with the rest when the id changes); the chosen edition = `chooseEdition(view.editions, view.defaultProductId, tracked()?.psEdition ?? pagePick())`; `pickEdition(id)` saves `library.edit(t, { psEdition: id })` for a library game, else sets `pagePick`; the add at `game.ts` ~line 1063 passes `{ psEdition: pagePick() }` when set.

- [ ] **Step 1: Write the failing tests**:
  - `ps-price.spec.ts`: `editionRows` for an Elden Ring view (A base 5999 with Plus 3899, B "ELDEN RING Shadow of the Erdtree Edition PS4 & PS5" 7999, C with `current` null) picked `'B'` → two rows: `{ name: 'ELDEN RING', price: '€59.99', plusPrice: '€38.99', picked: false }`, `{ name: 'Shadow of the Erdtree Edition', price: '€79.99', plusPrice: null, picked: true }`; one priced edition → `[]`; duplicate short names fall back to store names minus platform tags. Update existing `priceTag`/`saleLines`/`historyRows` tests to pass an `EditionView`.
  - `game.spec.ts`:
    - "shows the editions in the price panel and marks yours" — panel open, `role="radio"` rows, the picked one `aria-checked="true"`.
    - "tapping an edition on a library game saves it and switches the header price" — `library.edit` called with `{ psEdition: 'B' }`; header shows `€79.99`.
    - "tapping an edition on a game outside the library switches the price without saving" — no `edit` call; header switches.
    - "saves the page's pick when the game is added on that visit" — `add` called with extras `{ psEdition: 'B' }`.
    - "shows the default for a saved pick that has no price now".
    - "shows no edition list with one edition, and keeps the edition name line" (today's panel).
    - "greys a non-member's Plus price in the edition rows" — `text-faint` on the ✚ price when `psn.plus === false`.
    - "lets a long edition row wrap" — the row has `flex-wrap` and `min-w-0`, no `truncate`/`whitespace-nowrap`.
  - `library.service.spec.ts`: `add(…, null, { psEdition: 'B' })` writes `psEdition: 'B'`.
- [ ] **Step 2: Run** the three specs. Expected: FAIL.
- [ ] **Step 3: Implement.** The list sits at the top of the panel under a small "Editions" heading, inside a `role="radiogroup"` labelled "Edition"; each row a `<button role="radio" [attr.aria-checked]>` with the name on the left and the prices on the right (sale % in accent, ✚ price greyed for non-members as in the history rows); the picked row marked with a filled dot (an unfilled one for the others); a divider (`divide-y divide-sep`) between the list and the rest. With 2+ rows the panel's first line (the edition name) goes. Follow DESIGN.md for list styles and tap feedback. Update DESIGN.md's price-panel passage and add the PLAN.md Log line ("PS Store prices per edition: pick an edition in the price panel; alerts follow it. No What's new entry.").
- [ ] **Step 4: Run** the three specs, then the full suite `npx ng test --watch=false`, `npx tsc --noEmit -p tsconfig.api.json`, `npx ng build`, Prettier on touched files, `iconv` on touched files. Expected: all pass (budget warning unchanged).
- [ ] **Step 5: Commit**
  ```bash
  git add src/app/core/ps-price.ts src/app/core/ps-price.spec.ts src/app/core/library.service.ts src/app/core/library.service.spec.ts src/app/pages/game/game.ts src/app/pages/game/game.html src/app/pages/game/game.spec.ts DESIGN.md PLAN.md
  git commit -m "Game page: pick a PS Store edition in the price panel"
  ```

## Closing checks

- Live check (no `.env` needed): a one-off script outside `src/` fetching `https://store.playstation.com/en-gr/concept/10000333` and `/201930` and printing `parseConceptEditions(...)` product ids, finals and the default. Expected: Elden Ring 4 editions, default the base game; GTA V 3 editions, default `GTAVCROSSGENBUND`. Delete the script after.
- Restart `npm start` (the dev API doesn't reload `api/` changes) so the owner's phone gets the new API.
