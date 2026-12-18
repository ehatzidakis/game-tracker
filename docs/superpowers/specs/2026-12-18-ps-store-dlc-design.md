# PS Store button and price for DLC

Date: 2026-12-18. Status: agreed in conversation; written design awaiting the owner's review.
Builds on [PS Store prices](2026-12-18-ps-store-prices-design.md) and
[every edition](2026-12-18-ps-store-editions-design.md) (same branch, `ps-store-prices`, not merged).

## Why

A DLC's page (Cronos: Lazarus, Elden Ring: Tarnished Pack…) has no PlayStation Store button and no
price, though the store sells it (Lazarus: €9.99 on the Greek store). The owner wants the button on
DLC pages, linking to the main game's store page when nothing better is known, and the DLC's price
like a game's.

Why it's missing today: IGDB rarely links a DLC to the PlayStation Store (Lazarus has no link; the
few it has point at the US store, whose product ids don't work on the Greek one). The app's concept
search covers games only, and a main game's store page doesn't list its add-ons.

What works (checked live on 2026-12-18): PlayStation's add-on search (`makeUniversalSearch(…,
'MobileAddOns')`, same account and token as the game search) returns add-on products with their
product id, name (`nameEn`, `name`) and the concept id of the game they belong to:

```
"Cronos: Lazarus"            → 10011556:EP4176-PPSA24096_00-TITAN0LAZARUSDLC "Cronos: Lazarus"
"Elden Ring: Tarnished Pack" → 10000333:…  "ELDEN RING Tarnished Pack"
"Elden Ring: Shadow of the Erdtree" → 10000333:… "ELDEN RING Shadow of the Erdtree PS4 & PS5"
"Grand Theft Auto Online: Criminal Enterprise Starter Pack" → 201930:… "GTA Online: Criminal Enterprise Starter Pack" (no match)
```

The add-on's Greek product page (`/en-gr/product/{id}`) carries its price in the same `GameCTA`
blocks the app already reads (Lazarus: €9.99, `ADD_ON`).

## What the person sees

On a DLC's page (a game with a main game, on PS4 or PS5):

- **The store button** sits under the name as on games. It opens the DLC's own Greek store page when
  the DLC was found; otherwise the main game's Greek store page; otherwise IGDB's link for the DLC;
  otherwise there's no button.
- **The price** sits beside it exactly as on games: sale, %, ✚ PS Plus price and its greying, Free;
  tapping it opens the same history panel. No Editions list: an add-on is one product.
- **Alerts:** a DLC on the Wishlist alerts when it gets cheaper, under the same rules as a game.
- Nothing found: no price; the button falls back as above. No guesses.

Games' behaviour is unchanged.

## Goals, non-goals, anti-goals

- Goals: the button on every PlayStation DLC page whose main game is on the store; the DLC's price,
  history and alerts when the add-on is found.
- Non-goals: listing a game's add-ons on the game's page; DLC the store names differently from IGDB
  (they stay without a price); bundles of add-ons; other countries.
- Anti-goals: another add-on's price shown as this DLC's; more than two add-on searches on a DLC's
  first lookup; a DLC lookup that fails often enough to slow the hourly job.

## Finding a DLC's add-on

1. The main game's concept, found the way games are found today (IGDB link, websites, search).
   No concept for the main game: no price; the button uses IGDB's DLC link if any.
2. The add-on: IGDB's own PlayStation link for the DLC if it is an EU product id (`EP…`); else the
   add-on search for the DLC's name. A result is accepted only when (a) its concept id is the main
   game's concept and (b) its name matches. If the DLC's name doesn't already start with the main
   game's name, a second search for "<main game> <DLC name>" is allowed when the first finds nothing.
3. **Names match** _(my call)_ when they're equal after `normaliseStoreName` (case, punctuation,
   ™®©, PS4/PS5 tags), or equal after also removing the main game's normalised name from the front of
   either (IGDB "Shadow of the Erdtree" vs store "ELDEN RING Shadow of the Erdtree"). The search
   result's `nameEn` is used when present (the account's search can return German names).
4. The price is read from the add-on's Greek product page with the same offer rules as games (EUR
   only, APPLICABLE everyone price, PS Plus UPSELL price only when lower, Free).

## Storage and refresh

- Same `psPrices/{igdbId}` record, keyed by the DLC's own IGDB id. A found add-on is saved as the
  record's only edition (its product id is the default), with `conceptId` = the main game's concept,
  and a new `addOnId` (the product id) marking it as an add-on.
- Refresh: a record with `addOnId` re-reads the add-on's product page directly (no searches). A DLC
  whose add-on wasn't found (concept known, no `addOnId`) is searched again after 7 days, like a game
  whose concept wasn't found _(my call)_; the button meanwhile links to the main game's page.
- Store-doesn't-answer, 2-hour/20-hour rechecks, alerts, the hourly queue: unchanged.
- `GET /api/psn?game=` adds `storeUrl`: the add-on's product page, else the concept page, else null.
  The client prefers it over IGDB's link (today it builds the concept link itself).

## Constraints

- No new Vercel function file; no new store requests for games; per DLC: at most two add-on searches
  on its first lookup (then saved), one product page fetch per check.
- PSN search runs on the shared spare account's token (`psnAccessToken`), as the game search does.
- Mobile-only layout rules; the button and pill reuse the game page's existing markup.

## Approaches considered

1. **Add-on search, checked against the main game's concept** (chosen): one search per DLC, exact
   ownership check, price from a page the app already knows how to read.
2. Link to the main game's page only, no DLC price: simplest, but the owner asked for prices.
3. The store's web GraphQL (persisted-query hashes) to list a concept's add-ons: complete lists, but
   undocumented hashes that change without notice.

## Left to the builder

Field names beyond `addOnId` and `storeUrl`, the IGDB query's nested fields for the main game, how
the matching helper is split, and fixture trimming.

## Refined after the builder check (my calls)

- **Which games take the add-on path:** a game with IGDB `parent_game` set and `game_type` 1 (DLC/add-on),
  2 (expansion) or 13 (pack). Everything else (standalone expansions, bundles, remasters…) keeps the game
  path, so nothing that has a price today loses it. The main game's concept is found from the main game's
  IGDB fields (nested in the same IGDB query), the way games are found; the main game's own `psPrices`
  record is not read.
- **Records written before this change** (all from local testing on this unmerged branch): a stored record
  without the `addOnId` field (new records always write it, `null` for games) is read as missing and
  rebuilt, so no DLC keeps a price it got by the game path.
- **The add-on search reply** (confirmed live, fixture `src/app/core/fixtures/psn-addon-search-lazarus.json`):
  `domainResponses[0].results[i] = { id: "<conceptId>:<productId>", type: "conceptProduct",
  conceptProductMetadata: { id: <productId>, conceptId: <number>, name, nameEn } }`. Read it by that path,
  not the game search's generic walk.
- **Ownership is checked on the product page too:** the add-on's Greek product page holds `Concept:<id>`;
  its concept must be the main game's, whether the product came from IGDB's `EP…` link or the search. No
  extra fetch: that page is fetched for the price anyway. IGDB `UP…` (US) links are ignored.
- **Several matches** in one search (e.g. separate PS4 and PS5 add-ons of the same DLC): the first in the
  search's order (it ranks best first); they're the same DLC.
- **While the price loads or if it fails**, the button uses today's sources: IGDB's DLC link, else the main
  game's library copy's `psStoreUrl`, else none; once the price arrives its `storeUrl` wins. The row is
  already reserved while the price loads, so changing the link moves nothing.
