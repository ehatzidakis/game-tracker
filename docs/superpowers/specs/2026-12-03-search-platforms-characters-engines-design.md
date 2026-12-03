# Search: Platforms, Characters and Engines, each with a page

2026-12-03. Step 3 of 4 of the search filters (step 1: 2026-12-03-search-kinds-design.md, step 2:
2026-12-03-search-franchises-series-design.md). The user moved Platforms up from step 4 into this
step; step 4 is now Genres, Themes and Keywords. Everything stays on branch `search-kinds`; nothing
is merged or pushed until all four steps are done.

## Why

- **Platforms:** to see what a console **cost in Europe and how its price changed over time**, when
  it came out in Europe (other regions a tap away), and its versions. Not its list of games ("kinda
  unnecessary for now").
- **Characters and Engines:** finish the list of IGDB kinds Search can find, each opening a page
  shaped like the series page, so you can see which of their games you haven't played.

## Approaches (for the prices)

IGDB's API has no prices (platform versions have no price field; the introduction prices on IGDB's
website aren't exposed). Options considered:

- **A. A price table kept in the app (picked).** Official euro launch price and each official
  change, with dates and a source link, researched from Sony, Microsoft and Nintendo announcements
  and press coverage. Free and reliable; covers only the consoles we add; updated by hand.
- B. Keepa (Amazon price history): about €19 a month, Amazon only, mostly second-hand for older
  consoles.
- C. PriceCharting: paid, second-hand values, mostly in US dollars.

## What it does

### Search

- **More** (the ••• button right of the search field; the kinds' segments sit above the field) lists, in this order: Series, **Platforms**, **Characters**,
  **Engines**. Picked, the button's pill shows the kind's icon and name as it does for Series
  (Lucide `Gamepad2` for Platforms, `UserRound` for Characters, `Cog` for Engines). Placeholders:
  "Platforms", "Characters", "Engines". Before typing, one muted line each ("Search consoles and
  other platforms by name.", "Search characters by name.", "Search game engines by name.").
- More kinds are searched only when picked; All doesn't change (still 3 requests per pause).
- **Platforms** match the name, abbreviation or alternative name ("ps5", "switch", "xsx"). Row: the
  platform's IGDB logo in a 40px tile (contained, not cropped), its name, and "Console ·
  PlayStation" (type · family, whichever IGDB has).
- **Characters** match the name. Row: IGDB's mug shot (40px, cropped), the name, "N games".
- **Engines** match the name. Row: logo tile, the name, its companies ("Epic Games").
- Each lists 30 at a time with Show 30 more, like Companies (one request for up to 500 matches,
  ranked by name as the others are). Rows open the kind's page.

### Platform page (platform/:id)

```
‹
[logo]  PlayStation 5
        Console · 9th generation · PlayStation
        Out in Europe 19 Nov 2020 · Other regions ›

PRICE IN EUROPE
 ┌ step chart: one line per model, launch → today ┐
 Standard          €499.99 → €549.99
 Digital Edition   €399.99 → €499.99
 Pro               €799.99
 ─ 19 Nov 2020  Launch       …            Source ›
 ─ 25 Aug 2022  Price rise   …            Source ›

VERSIONS
 [pic] Initial version   19 Nov 2020   2-line description…
 [pic] PlayStation 5 Pro 7 Nov 2024    …
```

- **Header:** IGDB logo (contained in an 80px tile like the series icon tile), name as the 24px
  title, then type · generation · family. Then the earliest European release of any version ("Out
  in Europe 19 Nov 2020"; IGDB's "europe" region, else "worldwide"); **Other regions ›** opens a
  sheet with each version's release dates by region (Europe first, then IGDB's region order).
  Neither known: the line is left out.
- **Price in Europe** (only for consoles in the price table):
  - A step chart, one line per model, from its launch to today (or to its discontinuation when the
    table has one); euros on the y-axis, years on the x-axis. Built with the dataviz skill's rules.
  - A row per model: name, launch price → current price (just one price if it never changed).
  - The changes, newest first: date, what happened ("Launch", "Price rise", "Price cut", "New
    model"), each model's new price, and a Source › link (opens in a new tab).
  - A muted footnote: official recommended prices in the eurozone; shops often sell for less.
- **Versions:** IGDB's platform versions, in IGDB's order: picture (contained), name, its European
  (or worldwide) date, description clamped to 2 lines. Tapping a version expands it: the full
  description and IGDB's hardware lines (CPU, graphics, memory, storage, media, connectivity, OS),
  each only when IGDB has it. No versions: the section is left out.
- **No list of games.**
- Unknown or invalid id: "There's no such platform." (as the series page).

### The price table

- Lives in the code (`api/_lib/console-prices.ts` or a similar shared file): per console, keyed by
  IGDB platform id, its **models** (key, name, optional discontinued date) and its **changes**
  (date, kind, each affected model's new price in euros, a note, a source URL).
- **A model is a buyable tier** (the user's choice): one line per thing you could buy side by side
  at the same time (PS5: disc, Digital Edition, Pro). A redesign that replaced a tier at its price
  continues that tier's line, marked "New model" in the changes (the PS5 Slim continues disc and
  Digital; the PS4 Slim continues the PS4; the Xbox 360 S and E continue Arcade/Core, Pro/Premium
  and Elite). Storage sizes are separate lines only where they were the tiers on sale together
  (PS3 at launch; Wii U Basic and Premium). Fewer, readable lines on a phone.
- Models are ours, not IGDB's versions: IGDB misses some (it knows only the PS5's initial version
  and the Pro; no Slim or Digital Edition).
- **Consoles covered** (generation 7 and later home consoles from the three makers):
  - PlayStation 3 (9), PlayStation 4 (48, with PS4 Pro as a model), PlayStation 5 (167: disc, Digital
    Edition and PS5 Pro; the Slim continues disc and Digital)
  - Xbox 360 (12), Xbox One (49, with One S and One X), Xbox Series X|S (169, Series X, Series S and
    their later models)
  - Wii (5), Wii U (41), Nintendo Switch (130, with Lite and OLED), Nintendo Switch 2 (508)
  - My call: Wii and Wii U are included as Nintendo's consoles from those generations; handhelds
    (PSP, Vita, 3DS) are left out unless the user asks.
- Prices are the official **eurozone** recommended prices. Where they differed between eurozone
  countries, Germany's (my call). Bundles are left out unless a bundle was the only way to buy a
  model at launch (Switch 2 sold standalone, so only standalone prices).
- Every change carries a source link; a price we can't source is left out rather than guessed.
- **A gap in the history** (my call, from the builder check): when research shows a change happened
  but its price can't be sourced, the model's line on the chart **stops** at that date and the list
  says what happened without a price ("Price cut, price not found"). The table marks it as a change
  with no price for that model. A console ships in the table only with a sourced launch price for
  each model it lists.
- Researched while building; the plan's first task. Adding a console later is adding its entry.

### Character page (character/:id)

- IGDB's mug shot (80px, rounded like the icon tile), the name as the title, "Character · 3 games ·
  1 played", IGDB's description (clamped, More to expand) when it has one.
- Its games as the series page's grid: the same game rule (main games, remakes, remasters,
  expanded games, ports, expansions; no editions), newest first with the order pill, Not played and
  the other filters. IGDB's character data is thin (Cloud Strife lists 3 games), and that's shown as
  it is.

### Engine page (engine/:id)

- Logo tile, name, "Engine · Epic Games" (its companies), IGDB's description (clamped, More to
  expand).
- Its games (games where game_engines has it, by the same rule) as the series page's grid, newest
  first with the order pill and the filters.
- **Up to 500 games** (one request): exactly like the series page, "Engine · 17 games · 3 played".
- **More than 500** (my call, from the builder check; Unity, Unreal Engine 4): the games come from
  IGDB **100 at a time** (the user: smaller batches, so the app isn't weighed down), sorted by IGDB in the order picked (switching order fetches again from the
  other end; undated and cancelled games go wherever IGDB's sort puts them). The grid's Show more
  fetches the next 100 when the loaded ones run out. The summary says "Engine · 4,213 games" from
  IGDB's count, with no "played" (it can't be known without every page), and the filters apply to
  the games loaded so far.
- On a game's page, the Details section's **Engine** line links each engine to its page.

## Non-goals

- A platform's list of games; second-hand or shop prices; prices outside the eurozone; price alerts.
- Handhelds' prices (unless asked); prices for PC.
- Changing All (it stays Games, Events, Companies, Franchises).

## Anti-goals

- A price that isn't sourced, or one that's a guess presented as official.
- A row count that disagrees with the page it opens.

## Left to the builder

- Whether the character and engine pages reuse the collection page (a third and fourth kind) or
  get their own components; the order pill and filters must behave the same.
- The chart's exact drawing (SVG in the app's style, mobile width, no sideways scroll at 360px).
- IGDB field lists and the multiquery use, within IGDB's ~4 requests a second.
- DESIGN.md, the PLAN.md log and a What's new line (added to the existing `2026-12-03-search-kinds`
  entry, not pushed).
