# PS Store prices on the game page

Date: 2026-12-18. Status: agreed in conversation (Greek store, public store page, PS Plus greying, a price-drop switch); written design awaiting the owner's review.

## Why

The owner buys on the Greek PlayStation Store and keeps a Wishlist in the app. Today a game page has
a PlayStation Store button and nothing else about the store. They want to see what a game costs
right now, whether it's on sale and by how much, whether that sale is for PS Plus members only, how
the price has moved over time, and to be told when a Wishlist game gets cheaper.

## What the person sees

**Header.** Right of the PlayStation Store button under the game's name, on the same row, the price:

```
[PS]  €59.99                         no sale
[PS]  €38.99  €59.99  -35%           sale for everyone (old price struck through)
[PS]  €38.99  €59.99  -35% ✚         PS Plus only, and you have PS Plus
[PS]  €59.99  €38.99 ✚               PS Plus only, you don't have PS Plus: the Plus price greyed
[PS]  Free                           free to play
```

**A sale for everyone and a deeper one for PS Plus** (e.g. -20% for all, -35% with Plus; common on
the store) _(my call)_: the header leads with what _you_ would pay. A member sees the Plus price with
the full price struck through, the Plus % and ✚. A non-member sees the everyone sale price with the
full price struck through and its %, then the Plus price greyed with ✚. Unknown membership: as a
member. The panel gives each sale its own line with its own end date.

**In the PS Plus Extra/Premium catalog** ("Included" on the store) _(my call)_: ignored. The profile
doesn't say which tier someone has, so the page always shows the purchase price; a page whose only
offer is the catalog one shows no price.

No price (not sold on the Greek store, not on PlayStation, nothing found, the store unreachable):
nothing beside the button, as today. A price that arrives late must not move anything vertically.

**History.** The price is a button; tapping it opens a panel in place under the header row (tap again
to close; folded on every visit). Sketch:

```
ELDEN RING PS4 & PS5                      the edition these prices are for
-35% with PS Plus · ends 31 Dec           only during a sale
Lowest in 30 days          €59.99         only when the store gives it (during a sale)
18 Dec 2026                €38.99 ✚       each recorded change, newest first
2 Dec 2026                 €59.99
Launch · Feb 2022          €69.99         the store's launch price, last
```

Recorded rows start the day the app first saw the price; before that there's only the store's
launch price and its 30-day lowest.

**Alert.** A Wishlist game whose price drops sends one push: title "Elden Ring is cheaper", body
"€38.99 (-35%) with PS Plus" (or without "with PS Plus" for a sale everyone gets), opening its game
page, using the existing alert sending (`sendToUser`, cover icon like the cancelled alert). Only on a
drop of what that person would pay; never on the first sighting of a price, never when a sale ends,
never twice for the same price.

## PS Plus membership

- PlayStation's profile says whether a player has PS Plus (`getProfileFromUserName` returns
  `plus: 1`; `getProfileFromAccountId` returns `isPlus: true`). Checked on Tatius94 2026-12-18.
- Save it on the user's PlayStation link as `plus: boolean` when they link their account, and refresh
  it on every PlayStation sync (every 8 hours) with one more profile request.
- **Member:** Plus prices shown normally; Plus-only drops alert.
- **Not a member:** Plus prices greyed (as above); only drops everyone gets alert.
- **No PlayStation account linked (unknown):** Plus prices shown normally (not greyed); Plus-only
  drops don't alert.

## Where prices come from (chosen approach)

The public Greek store page, `https://store.playstation.com/en-gr/concept/{conceptId}`, fetched
server-side with no sign-in. It embeds the store's own data as JSON (an Apollo cache in
`<script type="application/json">` tags). Per edition ("product") it holds `GameCTA` entries with a
`price`:

- `ADD_TO_CART`, `applicability: "APPLICABLE"`: the price everyone pays: `basePriceValue`,
  `discountedValue` (cents), `displayDiscountText` ("-35%" or null), `endTime` (ms, string),
  `currencyCode`, `isFree`.
- `UPSELL_PS_PLUS_DISCOUNT`, `serviceBranding: ["PS_PLUS"]`, `applicability: "UPSELL"`: the PS Plus
  price, same fields, plus `history: { launchPrice: { price, startDate }, lowestRecentPrice:
"Lowest price in last 30 days: €59.99" }`.
- Other memberships (`GTA_PLUS` "Included", etc.) are ignored.

Which edition: the one the store page leads with (the concept's default product). Usually the base
game; for GTA V it's GTA Online. The panel names the edition so this is visible.

### Approaches considered

1. **Public store page (chosen).** Greek prices, every field asked for, no sign-in. Not an official
   API: if Sony changes the page, prices quietly stop until the parser is fixed.
2. psn-api's `makeUniversalSearch`: a real API, but prices from the spare account's German store,
   only the lead edition, no sale end or launch price, and it stops with the spare account's sign-in.
3. The store's GraphQL service behind the page: same data, cleaner, any region, but needs a
   persisted-query hash Sony rotates; more fragile to set up than (1) for no gain in reliability.

## Finding a game's store page (concept id)

Only for games on PS4 or PS5 (IGDB platforms 48, 167), in this order:

1. IGDB's PlayStation website link (already synced as `psStoreUrl`): `/concept/{id}` gives it
   directly.
2. A `/product/{id}` link: product ids are regional (IGDB's are US, `UP…`; Greece is `EP…`), so read
   the US product page once for its concept id.
3. No link (Elden Ring has none): search the store by the game's name with psn-api's universal
   search through the spare account (`PSN_NPSSO`, as the trophy sync uses); accept only an exact name
   match after normalising case, ™/®, and platform suffixes like "PS4 & PS5". No match: none,
   looked up again after a week (like the PlayStation-to-IGDB lookup in psn-igdb.ts).

## Storage and refresh

Mirrors OpenCritic scores (api/_lib/opencritic.ts):

- Shared, not per user: `psPrices/{igdbId}`, written and read only by the API (Firestore rules keep
  clients out, as for `opencritic/`). Holds the concept id and how it was found (or that none was,
  and when), the edition's name, the current everyone and Plus prices (cents, discount text, end
  time), the launch price and date, the 30-day lowest, `checkedAt`, and the history: a list of
  `{ at, price, plusPrice? }`, appended only when the everyone price or the Plus price changes.
- The game page asks the API for it (signed in); it's refreshed first when older than a day,
  otherwise served as stored. Games not in any library still get a current price this way; they
  only build history while someone keeps visiting.
- A daily queue (like `meta/opencriticQueue`) refreshes every PS4/PS5 game in anyone's library,
  whatever its status, once a day, worked through by the hourly runs so no single run gets long.
- Price-drop alerts _(my call on how)_: every refresh, whichever started it (the game page or the
  queue), records changes through one function, and a recorded change marks the record as having
  alerts to send. The next hourly run sends them, so a game page that refreshed first never swallows
  an alert. For each user with the game on their Wishlist, compare what they'd pay before and after
  the change (member: the lower of the two prices; otherwise the everyone price); the alert body
  names that price. The record keeps which change was last alerted, so nothing goes out twice.
- Which Wishlist games _(my call)_: pre-ordered ones don't alert: they're already bought.
- **A switch (owner's decision):** Settings → Release alerts gets a "Wishlist price drops" switch
  row, styled like "Tell me about updates" (a `role="switch"` row), saved as `priceAlerts?: boolean`
  in the user's settings, **on unless turned off** (like `updateAlerts`). The group's footer adds a
  sentence saying price drops are for Wishlist games on the PlayStation Store. Off: no price alerts
  for that user; the prices and history still show.
- The API: Vercel's free plan allows 12 functions and the app has 12 (10 in api/, 2 in api/cron),
  so the price request joins an existing function rather than adding one.

## Goals

- Current Greek price, sale %, PS Plus-only marker and sale end on the game page.
- A price history that grows from now on, plus the store's launch and 30-day lowest prices.
- Wishlist price-drop alerts that respect the person's PS Plus membership.

## Non-goals

- Other regions or currencies, or a per-user store setting: Greece for everyone.
- Prices for every edition, or DLC prices.
- Prices outside the game page (Library cards, Wishlist list, sorting by price).
- Price targets ("tell me under €20").

## Anti-goals

- A wrong price shown confidently: when the page can't be read, show nothing rather than a guess.
- An alert storm: one alert per real drop, none on first sight or when a sale ends.
- Slowing the game page: the price loads on its own and never holds up the rest.

## What's left to the builder

- Exactly how to find the lead product and its CTAs in the cache; the parser's tests should use
  trimmed real page JSON (Elden Ring 10000333, GTA V 201930) saved as fixtures.
- Request headers for the store (a normal mobile browser User-Agent works; `--compressed`).
- The ✚ mark's exact look, within DESIGN.md (Lucide icons).
- How the queue batches requests per hourly run, within Vercel's function time.

## Refined while planning

- **Edition:** the concept's product whose name matches the game's (case, ™/® and platform
  suffixes ignored), else the store's lead (`defaultProduct`). GTA V gets its own €39.99 edition, not
  the lead GTA Online.
- **Finding the store page:** IGDB's `external_games` for the PlayStation Store (source 36, its uid
  is the concept id) comes first; Elden Ring has no website link but is there (10000333).
- **Store button:** when a price record has a concept id, the button opens the Greek store page and
  shows even when IGDB has no website link.
- **Repeat drops:** one alert per recorded change; a sale that ends and comes back alerts again.
