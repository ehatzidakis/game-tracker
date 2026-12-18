---
name: Questloggd
description: A native-feeling iOS dark app for one player's release calendar and game library.
colors:
  ground: "#000000"
  group: "#1c1c1e"
  raised: "#2c2c2e"
  pressed: "#3a3a3c"
  segment-thumb: "#2462e8"
  tab-bar: "rgb(36 36 38 / 0.74)"
  separator: "rgb(84 84 88 / 0.65)"
  fill: "rgb(118 118 128 / 0.24)"
  label: "#ffffff"
  muted: "#98989f"
  faint: "#48484a"
  accent: "#4c86ff"
  accent-raised: "#6a9bff"
  accent-fill: "#2462e8"
  danger: "#ff453a"
typography:
  large-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: "41px"
    letterSpacing: "0.011em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: "29px"
    letterSpacing: "0.005em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "24px"
  nav-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
    letterSpacing: "-0.02em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "22px"
    letterSpacing: "-0.02em"
  subhead:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "-0.02em"
  footnote:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
    letterSpacing: "-0.005em"
  segment:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
    letterSpacing: "-0.01em"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    letterSpacing: "0em"
  tab-label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif"
    fontSize: "10.5px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0em"
rounded:
  cover-sm: "5px"
  cover: "6px"
  segment: "7px"
  field: "8px"
  track: "9px"
  group: "10px"
  button: "12px"
  sheet: "14px"
  pill: "999px"
spacing:
  hairline: "0.5px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  group-gap: "22px"
  row-min: "44px"
  cover-row-inset: "68px"
components:
  button-primary:
    backgroundColor: "{colors.accent-fill}"
    textColor: "{colors.label}"
    typography: "{typography.nav-title}"
    rounded: "{rounded.button}"
    height: "50px"
    width: "100%"
  grouped-list:
    backgroundColor: "{colors.group}"
    rounded: "{rounded.group}"
  row:
    backgroundColor: "{colors.group}"
    textColor: "{colors.label}"
    typography: "{typography.body}"
    padding: "11px 16px"
    height: "44px"
  row-pressed:
    backgroundColor: "{colors.pressed}"
  group-header:
    textColor: "{colors.muted}"
    typography: "{typography.footnote}"
    padding: "22px 16px 7px"
  segmented:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.track}"
    padding: "2px"
  segmented-selected:
    backgroundColor: "{colors.segment-thumb}"
    textColor: "{colors.label}"
    typography: "{typography.segment}"
    rounded: "{rounded.segment}"
    height: "28px"
  switch:
    backgroundColor: "rgb(120 120 128 / 0.32)"
    rounded: "{rounded.pill}"
    width: "51px"
    height: "31px"
  switch-on:
    backgroundColor: "{colors.accent-fill}"
  search-field:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.label}"
    typography: "{typography.body}"
    rounded: "{rounded.group}"
    height: "36px"
  inline-field:
    backgroundColor: "{colors.raised}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "4px 10px"
  cover:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.cover}"
  action-sheet:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.accent-raised}"
    rounded: "{rounded.sheet}"
    height: "57px"
  toast:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.label}"
    typography: "{typography.subhead}"
    rounded: "{rounded.pill}"
    padding: "10px 16px 10px 12px"
  tab-bar:
    backgroundColor: "{colors.tab-bar}"
    textColor: "{colors.muted}"
    typography: "{typography.tab-label}"
    rounded: "{rounded.pill}"
    height: "62px"
  tab-bar-active:
    textColor: "{colors.accent}"
---

# Design System: Questloggd

## Overview

**Creative North Star: "The Native Shelf"**

Questloggd is the category standard on purpose: it behaves and looks like a well-made iOS app in dark mode, so the owner's hands already know it. Large titles that hand off to a small centred title, inset grouped lists, segmented controls, switches, action sheets and a four-tab bar are used as iOS uses them, finished to the polish of Letterboxd and Things 3. Nothing is invented for its own sake.

The interface is quiet and the game art is loud. Covers lead every list row and fill the Library grid; the Game screen opens on a full-bleed screenshot that fades into the black page under a see-through top bar. Everything else is true black, iOS dark greys, white labels and one blue accent, used sparingly enough that the next release's countdown is the thing your eye lands on.

Density is phone-native: 17px body, 44px minimum rows, a 16px page gutter, and a single scrolling column that never scrolls sideways. By default it refuses gamer styling, neon or RGB glow (the opt-in themes may use colour that way), and it always refuses anything that imitates the PS5 interface or Sony's branding.

**Key Characteristics:**
- True black ground with stepped iOS grey surfaces; depth by tone, not shadow.
- One blue accent, with three values chosen by contrast against what sits behind it.
- System font (SF Pro via -apple-system) and tabular figures for every date, count and hour.
- Covers 3:4 with a small radius and a hairline edge; game art is the only imagery.
- Native controls (segmented, switch, action sheet, tab bar) rather than custom ones.

## Colors

A near-monochrome dark palette in Apple's grey ladder, cut by one cool, PlayStation-like blue that is not Sony's brand value.

### Primary
- **Tint Blue** (accent): links, the active tab, the next release's countdown (in the Calendar every game and event on the nearest day, in the Library the next game; the only blue in a Calendar row, where the release-alert bell is a grey outline), text actions, focus rings and the caret. Text and icons on black and grouped surfaces only (5:1 on the group grey).
- **Sheet Blue** (accent-raised): the same tint, lifted so it still reads on raised surfaces: action-sheet choices, "Suggested", Cancel (5:1 on the raised grey).
- **Fill Blue** (accent-fill): the blue that carries white text or a white knob: the primary button, the "on" switch track, the confirm button in the pre-order sheet (5.2:1 under white).

### Neutral
- **True Black** (ground): the page, the frame behind the tab bar, the status-bar theme colour. Covers sit directly on it.
- **Themes** (Settings → Background → Theme, kept on this device; core/ground.ts, `[data-ground]` in styles.css, pages/theme): Black is the default and **Slate** #16181c, a cool blue-grey (lists #22252b, sheets #2d3037, pressed #3a3d45; blue and red text on its lists at 4.51:1), is as plain; both keep the blue accent. The other eight (2026-11-30, at the user's request, opt-in exceptions to the no-gamer-styling rule) are **gradients that fill the whole screen, from the very top to the bottom edge**: soft radial pools of deep colour over a dark base, in `--theme-image`. **Arcade** (grape and pink; pink accent, flat before this), **Synthwave** (night sky over a magenta and orange sunset; cyan), **Plasma** (electric blue and violet; violet), **Frost** (navy and ice; ice blue), **Toxic** (black and acid green; green), **Inferno** (crimson and embers; orange), **Treasure** (bronze and gold; gold), **RGB** (red, violet, blue, teal and green down the screen; pale blue). They start in the theme's page colour at the top edge and the theme's colour grows over the first 14%, because the iPhone home-screen app paints its status bar in the page colour (`<html>`'s background), so the top runs on from it with no seam; the browser theme colour (Android's status bar) is the page colour too, set by index.html before the app draws. Until 2026-12-18 they started black, which showed as a darker band under the status bar. On a game's page, while the artwork is under the top bar, the iPhone strip is the plain page colour (a wallpaper's top would otherwise show as a bar between the status bar and the artwork). Drawn like a wallpaper (`.wall-img`, below): behind the page, with lined-up copies for the tab screens' top, the band while it's away, the back screens' top fade and the iPhone strip; `body::before` draws it outside the app frame (opening, sign-in, first-time setup). Each theme has its own page, list, sheet, pressed, separator, muted, accent, red, tab-bar glass and pill tokens. Every text colour is 4.5:1 or more on lists, sheets, fills and straight on the gradient's brightest pixel (measured in Chrome), and white on the accent fill 5.2:1 or more. Lists get a 0.5px inner white hairline (10%) so they keep an edge where the gradient comes near their colour. Colour only: no glowing outlines, no motion, nothing from a console's interface. On a game's page the theme fills the page and the artwork fades out into it (a mask, `.hero-art`). A wallpaper covers the gradient but keeps the theme's colours, and the Theme screen says so with a Remove wallpaper button; game art shows over it, dimmed against the gradient's brightest colour (`peak`). The Theme screen: tall 9:16 tiles three a row, each a small screen drawn with that theme's own tokens (`data-ground` on the tile), the chosen one ringed in its accent with a check; a tap applies at once. Charcoal and Midnight were removed (2026-11-30; phones that had them open as Black), Graphite became Slate (2026-11-23). index.html sets the choice before the app draws, so it never flashes black first. Text selection follows the accent. Fades into the page use the ground token, never literal black.
- **Game art** (Settings → Background → Game art, kept on this device; core/backdrop.ts, `.game-backdrop` in styles.css, pages/art): optionally, one IGDB screenshot or artwork from a game in your library glows behind the page. It sits behind everything in the app frame and stays still while the page scrolls, saturated 1.6×, as soft and as bright as two sliders on the Game art screen set (kept on this device). **Blur** 0–48px (default 12, "Off" at 0). **Brightness** 50–200% (default 100%) of the readable strength: the app reads the picture's IGDB thumbnail (90×90, the middle of the picture), averages it into patches about as wide as the blur spreads (every pixel with Blur off), and finds the strongest strength (at most 50%) at which grey secondary text keeps 4.7:1 over the brightest patch; Brightness multiplies that (capped at 90%). Up to 100% the footer says grey text stays easy to read; above it, that grey text can be hard to read where the picture is bright, and the value turns white. A small mark under the Brightness track shows where 100% is. The sliders are native range inputs drawn like the rating bar (`.look-slider`: Fill Blue up to a white 28px handle). The glow shows only once the picture has been read, so it never flashes too bright. It uses IGDB's 1080p size, crisp with Blur off. It fades in from below a tab screen's solid top (`--pinned-h`), and from the very top on back screens; the game screen, which has its own artwork, hides it. Lists, sheets and the tab bar stay opaque over it. Picked on its own screen: the current picture with Remove game art, then your games (Playing first, then A–Z, with a search); tapping a game opens its pictures in a two-column grid under it, and tapping one uses it at once (a blue ring and check). The Settings row shows the picture as its icon and the game's name.
- **Wallpaper** (Settings → Background → Wallpaper, kept on this device; core/wallpaper.ts, `.wall-img` in styles.css, pages/wallpaper): a full picture behind the whole app, **from the very top** (behind the logo, the tab titles, the search field and toolbar), unlike game art, which starts under a tab screen's top. Two for now: **Pink planet** (pixel art, 1080×1920 PNG, scaled without smoothing so its blocks stay sharp) and **Galaxy** (2160×3840 JPG), in public/wallpapers. It covers the app frame (object-fit cover, so a 9:16 picture fills a taller phone by its height, its sides trimmed) and stays still while the page scrolls. Every place that would paint the page colour at the top draws a copy of the same picture instead, lined up from the frame's top-left so there's no seam: a tab screen's top (`.pinned-wall`, added by shared/pinned-top.ts, counter-moving as the top slides away so the picture never moves), its 16px fade once scrolled, the band while the top is away, the back screens' top fade (in place of its blur) and the iPhone strip. So the top looks see-through while the list still disappears under it. Readability: the page colour is laid over the picture row by row (64 rows, judged in 36 × 64 text-sized patches), each row as strong as it can be with grey text at 4.5:1 over all of it, taking its neighbours' limit so the gradient between rows is never brighter: the dark skies show almost as they are, the bright planet and the galaxy's core are toned well down. Brightness (50–200%) scales it, as on Game art; above 100% grey text can be hard to read over bright parts. The game screen hides it (its own artwork). One picture at a time: choosing a wallpaper turns game art off and the other way round. The Wallpaper screen: None and the two pictures as tall 9:16 tiles three a row (the chosen one ringed in Tint Blue with a check), Brightness under them.
- **Group Grey** (group): inset grouped lists, notes field, cover placeholders.
- **Raised Grey** (raised): sheets, toasts, cover placeholders, inline date and time fields on group surfaces.
- **Pressed Grey** (pressed): a tapped row, and inline fields that sit on an already-raised sheet.
- **Segment Blue** (segment-thumb): the selected segment, Fill Blue under white text, matching the rating slider (blue at the user's request, 2026-11-08; it was grey before).
- **Tab Glass** (tab-bar): the floating tab bar, rgb(36 36 38 / 0.74) with a 24px blur and 180% saturation, on its own compositing layer so its look stays constant while pages change underneath.
- **Hairline** (separator): 0.5px inset separators, the floating tab bar's outline and the top bar's glass back button.
- **Control Fill** (fill): segmented-control track and the search field.
- **Label White** (label): primary text.
- **Secondary Grey** (muted): secondary text, group headers and footers, placeholders, row values (5.9:1 on group, 7.3:1 on black).
- **Decoration Grey** (faint): disclosure chevrons and empty decoration only. Never text.
- **System Red** (danger): destructive rows (Remove, Sign Out, Make a new link), errors, the error toast icon.

### Named Rules
**The Contrast-Picks-the-Blue Rule.** The accent has three values and the surface decides which one: Tint Blue on black and group grey, Sheet Blue on raised sheets, Fill Blue whenever white sits on top. Never put Tint Blue text on a raised surface.

**The Rare Blue Rule.** Blue marks what you can act on and the one thing that is next. Selected segments (status, completion, platforms, Library tabs), switches and the rating slider share the one blue fill, so every choice reads the same way (the owner's call, 2026-11-08). Beyond those, if a screen looks blue, something is wrong.

**The Faint-Is-Not-Text Rule.** Decoration Grey fails as text and is reserved for chevrons and empty marks.

## Typography

**Display Font:** SF Pro via -apple-system (with BlinkMacSystemFont, system-ui, Segoe UI, Roboto)
**Body Font:** the same system stack
**Label/Mono Font:** none; figures switch to tabular numerals instead

**Character:** One family, Apple's own, at Apple's own sizes and tracking. Hierarchy comes from size and weight steps, never from a second face.

### Hierarchy
- **Large Title** (700, 34px/41px, +0.011em): the first line of every tab screen, starting just under the status bar like a native app's; it slides away and back with the rest of the screen's top (tab screens have no top bar; you already know which tab you're on).
- **Title** (700, 24px/29px, +0.005em, balanced wrapping): the game's name on the Game screen, next to its cover.
- **Headline** (600, 20px/24px): empty-state headings.
- **Nav Title** (700, 17px): the game's name, centred in the top bar once you scroll. Primary buttons and Cancel use 600.
- **Body** (400, 17px/22px, -0.02em): row labels, inputs, text actions. All text inputs are 17px so iOS never zooms on focus.
- **Subhead** (400, 15px/20px): row subtitles (date · countdown · status), developer line, counts, toasts, inline errors.
- **Footnote** (400, 13px/18px, -0.005em): group headers (uppercase), group footers, sheet headings, row hints, platform lists.
- **Segment** (500, 13px/18px; 600 when selected): segmented-control labels; five-segment controls step down to 12.5px to fit a 390px phone.
- **Caption** (400, 12–13px/16px, normal tracking): names and meta under Library grid covers; 11px semibold for the badge on a cover.
- **Tab Label** (600, 10.5px): tab bar labels under 24px icons.

### Named Rules
**The Tabular Figures Rule.** Every date, countdown, count, rating and hour uses tabular numerals so columns of figures don't shimmer.

**The Countdown Holds Together Rule.** Countdowns are only ever in days ("in 194 days", never weeks or months), and each countdown never breaks across lines.

## Layout

A single phone-width column (max 28rem, centred on a desktop browser) inside a fixed app frame. The frame never scrolls; only the middle area does, vertically, and nothing may make the page wider than the screen. Sideways movement exists only inside the screenshot strip, which snaps per image and hides its scrollbar.

The page gutter is 16px. Grouped lists sit inside that gutter; rows are at least 44px tall with 11px by 16px padding and 12px gaps. Separators are inset 16px for text rows, 68px for rows that start with a 40px cover (the Calendar's too: compact so a screenful shows about seven), 52px for rows that start with a 22px icon. Group headers sit 22px above their list; footers follow 7px below. The Library grid is three columns with 12px gutters and 20px between rows.

Only screens with a back button (the Game screen, an event or company, Settings' own screens) have a top bar: 56px plus the safe-area inset, laid over the content. The back button is a 44px round frosted-glass button (the tab bar's glass, white chevron), the same over the art and after scrolling. Once you scroll, the page fades and blurs into the top of the screen behind it, with no hard edge or line (like iOS 26), and the bold title appears in the middle. Tab screens have no bar: their top (the title row, then the search field, status filter and toolbar row where the screen has them) starts 4px under the status bar on iPhone (`--tab-top`; the large title's letters stay clear of the 12px iOS 27 strip) and 12px under it elsewhere (Android), where there's no strip: the strip and the 4px are iPhone only (`.ios-strip` and `@supports (-webkit-touch-callout: none)` in styles.css), since Android's font sits higher in its line and the strip cut off the title and logo and is pinned (`.pinned-top` in styles.css, fixed over <main> at the frame's width, on the page's black; shared/pinned-top.ts gives <main> its height so the list starts below it), and the rest scrolls under it; once scrolled, the content fades out into its lower edge over 16px, with no line. Like YouTube's, it slides up out of sight as you scroll down (once 60px down, after 8px in one direction) and slides back as soon as you scroll up (300ms); while it's away the page fades out under the status bar over 16px. It never slides away at the very top, while you type in its search field, or when the list bounces at its foot. The scrolling area rubber-bands at both ends, but because the top is fixed over it rather than part of it, pulling down at the top moves only the list, sliding under the title, never the whole screen. One-time actions (subscribing to the calendar) live in Settings, not on the tab screens. The tab bar floats: a capsule inset 16px from the sides, just above the home indicator (bottom: the safe-area inset minus 14px, at least 12px), over the content, which scrolls underneath it. It is positioned inside the app frame, never pinned to the screen with `position: fixed; bottom: 0` (iOS 26 misplaces those in home-screen apps). Pages leave `--tab-bar-space` plus 16px at the bottom so their last item clears it. Sheets keep an 8px margin from the screen edges and respect the bottom safe area.

## Elevation & Depth

Flat by default, with depth carried by tone: black page, group grey lists, raised grey sheets, pressed grey on touch. Shadows appear only where iOS itself puts them: under the selected segment and the switch knob, under floating toasts, and under the Game screen's cover where it overlaps the hero art. Blur is a material, not decoration: the solid top bar, sheets, toasts and the overlay back button blur what is behind them.

### Shadow Vocabulary
- **Segment thumb** (`box-shadow: 0 3px 8px rgb(0 0 0 / 0.12), 0 3px 1px rgb(0 0 0 / 0.04)`): the selected segment only.
- **Switch knob** (`box-shadow: 0 3px 8px rgb(0 0 0 / 0.15), 0 3px 1px rgb(0 0 0 / 0.06)`): the white switch knob.
- **Floating toast** (`box-shadow: 0 8px 28px rgb(0 0 0 / 0.5)`): toasts above the tab bar.
- **Hero cover** (`box-shadow: 0 10px 30px rgb(0 0 0 / 0.6)`): the Game screen cover lifting off its backdrop.

### Named Rules
**The Tone-Not-Shadow Rule.** A new surface steps up the grey ladder (group, raised, pressed); it does not get a shadow. Shadows are for things that float over other content.

## Shapes

Gently rounded, continuous iOS geometry. Corners grow with the size of the object: list thumbnails 5px, covers 6px, segments 7px, inline fields 8px, segmented tracks 9px, grouped lists and media 10px, primary buttons 12px, action sheets 14px, switches and toasts fully round. Covers are always 3:4 and carry a 0.5px inner white hairline (15% white) so dark box art doesn't melt into black. The game screen's hero and gaming events' logos are the only 16:9 images. Game covers also badge your copy with a small round icon, top right: a disc for Physical, a cloud with a down arrow for Digital, a ticket (a subscription's pass) for Subscription; a sold game has a euro sign in the same place instead. Lines are always hairlines (0.5px).

## Components

### Buttons
Calm and full-width, as iOS puts them at the end of a form.
- **Shape:** gently rounded (12px), 50px tall, full width.
- **Primary:** Fill Blue with white semibold label; an icon may lead it (Add to Library with a plus).
- **Pressed / Disabled:** darkens slightly (brightness 0.9) on press; 60% opacity when disabled. Focus is the global 2px Tint Blue ring offset by 2px.
- **Text actions:** most actions are plain Tint Blue 17px text (Search games, Forgot password?, More) that dims to 60% on press. Destructive actions are centred System Red rows in their own group.

### Grouped Lists
The backbone of every screen, as in iOS Settings.
- **Corner Style:** 10px, clipping its rows.
- **Background:** Group Grey; rows highlight Pressed Grey on tap.
- **Separators:** 0.5px inset hairlines between rows, never above the first.
- **Rows:** a leading cover or icon, a label with an optional 15px muted subtitle, a trailing value, switch or faint chevron.
- **Headers / Footers:** 13px muted uppercase header above, 13px muted note below.
- **Settings sections:** Settings heads each section with a **section title** instead (`.section-title` and `.section-icon` in styles.css): 20px semibold white, led by a 28px Fill Blue tile (8px corners) holding the section's 17px white icon (Release alerts a bell, Event alerts a calendar with a clock, Default platform a gamepad, Background a palette, Library its books, Calendar subscription a calendar with arrows, PlayStation its logo, Friends two people, What's new sparkles, Account a person in a circle), 36px above it and 10px below, flush with the card's edge. The tiles follow the theme's accent (pink on Arcade). Footers stay one short line where they can, so the titles, not the notes, carry the page; only warnings and the PlayStation help run longer. One look for every section, so they differ by title and icon, not by style. **Release alerts** also holds a **Wishlist price drops** switch (2026-12-18), the same row as Tell me about updates (on unless turned off), under the time and the test button; its footer adds a sentence: Wishlist games on the PlayStation Store also alert you when their price drops (the hourly job sends them: Wishlist only, never pre-orders, one per recorded change, Plus-only drops only for members).

- **Reorderable list** (Settings → Library → Tab order, pages/library-tabs, 2026-12-07): a grouped list whose rows end in a 44px drag handle (GripVertical, faint), as iOS lists reorder. Pressing a handle lifts its row (Raised Grey, a soft 24px black shadow, above the others); it follows your finger within the list and the rows it passes slide aside by one row over 150ms (no slide with reduced motion). Letting go saves at once; a tap or a drag back to where it started saves nothing. The first row carries a muted "Opens first" value. The handle is drag only (hidden from VoiceOver, `touch-action: none` so the page doesn't scroll); each row also has visually hidden Move up / Move down buttons, shown when focused from a keyboard, for VoiceOver and keys. Saved to the account, not the phone.

### Segmented Control
- **Style:** Control Fill track, 2px padding, 9px radius; equal-width segments 28px tall.
- **State:** the selected segment gets the blue fill (#2462e8) with a white semibold label and a soft shadow; changes ease over 160ms.
- **Use:** Library's status filter (its tabs in your order, Settings → Library → Tab order; it opens on the first), Search's kind (Games, Events, Companies, Franchises), a game's status, completion, rating (1–10) and platform; the default platform in Settings.

### Switch
- **Style:** 51 by 31px pill, grey track off, Fill Blue track on, white 27px knob that slides 20px over 200ms with an iOS spring-like ease.

### Inputs / Fields
- **In rows:** borderless, transparent, right-aligned 17px values in the row (Price, Bought from, Playtime hours and minutes).
- **Date and time:** a small 8px-rounded chip one step up the grey ladder from its surface.
- **Search field:** 36px tall, Control Fill, 10px radius, leading muted search icon, its own clear button.
- **Search's kinds** (2026-12-03): a segmented control above Search's field (under the title row), pinned with it: Games | Events | Companies | Franchises (12.5px labels; All was removed in step 4, 2026-12-03), remembered on this device (Games at first, and on a device that remembered All); the field's placeholder follows it ("Games", "Events"…). Kinds that are searched less live behind a **More** button right of the field, in the field's row under the segments (step 2, 2026-12-03: Series; step 3: Platforms, Characters and Engines; step 4: Genres, Themes and Keywords, in that order): a 36px circle, Group Grey with a Tint Blue ellipsis, holding an invisible native `<select sheetPicker>`, so iPhone shows its own menu and Android the picker sheet (which leaves out the disabled "More" placeholder); once a More kind is picked the circle grows into a Fill Blue pill, taking room from the field: the kind's icon (Layers for Series, Gamepad2 for Platforms, UserRound for Characters, Cog for Engines, Shapes for Genres, Palette for Themes, Hash for Keywords), its name in 15px semibold white and a chevron-down, still opening the same menu; no segment is selected and the placeholder names it. Each kind's results have no header: 30 rows, then a Tint Blue footer **Show 30 more** ("Loading…" while it loads, "Couldn't load more. Try again" if it fails), gone when there are no more; rows already shown never move. **Before you type, every tab shows a start** (step 4), so picking a tab shows at once what it finds: Games the strips, Events Upcoming events; Companies, Franchises, Series, Engines, Keywords and Characters your library's (uppercase group headers "Your companies", "Your franchises", "Your series", "Your engines", "In your library", "Your characters"), up to 20 rows ranked by how many of your games have it, each row as the kind's search row with "8 of your games" under the name, and the muted footer "From the games in your library." (one IGDB request for all six, a multiquery per batch of 500 games, fetched once while the app is open and fresh for a day, only on those tabs; keywords leave out IGDB's bookkeeping ones: achievements, trophies, controller support and the like, and anything starting "the game awards"; characters only those IGDB has a mug shot for, since most of a game's characters are bit parts like "Soldier" or "Voice Actor" with no picture, and the mug shot is cropped to the tile, added 2026-12-03); Platforms "Prices in Europe", the 10 consoles with a price table, newest first by their European launch (the table's first date; the table's own order until 2026-12-10); Genres and Themes all of IGDB's (about two dozen each, A–Z, fetched once while the app is open). While a start list loads: three skeleton rows. An empty library, none found (a library of upcoming or lesser-known games may have no pictured characters) or a failed lookup: the kind's muted line ("Search developers and publishers by name.", "Search characters by name."). Genres and Themes filter their list as you type, with no request; Keywords are searched (up to 500, by name). Genre, theme and keyword rows are the kind's muted icon on the Raised Grey tile and the name, no second line (IGDB keeps no count for them). A franchise or series is a row with a 40px Raised Grey tile (5px corners) holding a muted icon (Library for a franchise, Layers for a series), its name, and "Franchise · 208 games" under it, opening its page. Platforms, characters and engines are rows of the same shape: a platform's or engine's logo whole on a white 40px tile (like a company's), a character's mug shot cropped to the tile, else the kind's muted icon on Raised Grey; under the name "Console · PlayStation" (a platform), "3 games" (a character), the companies (an engine, left out when it has none). Each More kind is searched only once picked (one request, up to 500 matches, ranked by name), 30 rows at a time. **Also found in** (Games, after typing; step 4): under the game results (and under "No games found."), one muted 15px line, "Also found in Events 1 · Companies 1 · Franchises 1 · Series 19", each kind with matches in tab order as a Tint Blue link with its count, which opens that tab with the same words from the top. Each count is what that tab lists: companies, franchises, series and characters are fetched with their tab's own query and counted by its ranking (doubled names and ones without listed games left out), events, platforms, engines and keywords counted by IGDB, genres and themes from their lists (sent in the same multiquery, its 10 parts IGDB's most); a count past 500 reads "500+" (the tab stops there), except Events, which pages on. Hidden while it loads or if it fails; the games don't wait for it. On Games, IGDB gets 3 requests per pause in typing (the two game searches and this one multiquery); other tabs send only their own. A franchise's count on its row is IGDB's own list of the franchise's games, which can be a game or two off the page's count. What you typed and the pages loaded stay while the app is open, so Back from a result finds the same list.
- **Series and Franchise pages** (series/:id, franchise/:id, pages/collection; 2026-12-03): a back screen like a company's: an 80px Group Grey tile with the kind's icon (IGDB has no art for either), the name as the 24px bold title, then "Series · 132 games · 7 played" in 15px muted (played means Completed or Shelved), then the shared card grid of its games, **newest first** by default (undated ones, still to come, on top; cancelled last, greyed out with "Cancelled" under them), its filter pill offering Not played, Main games, Remakes and remasters, and In my library, and an order pill after it ("Newest ▾" / "Oldest ▾", the menu saying Newest first and Oldest first), kept on this device for both kinds. Oldest first puts undated games after the dated ones. The grid takes extra toolbar pills from the page (projected after its filter pill). Games are main games, remakes, remasters, expanded games, ports and expansions; never episodes, bundles, mods or another edition of a game. "There's no such series." for an id IGDB doesn't know.
- **Character and Engine pages** (character/:id, engine/:id, the same page as series; step 3, 2026-12-03): a character's mug shot fills the 80px tile (cropped, 14px corners), an engine's logo sits whole on a white one, else the kind's icon (UserRound, Cog); "Character · 3 games · 1 played"; an engine's companies on a muted line under it; IGDB's description in 15px muted, clamped to 3 lines with a Tint Blue **More** under it. The games, order pill and filters as the series page. **An engine with more than 500 games** (Unity, Unreal Engine 4 and 5) doesn't load them all: IGDB sends 100 at a time, sorted in the order picked (switching order starts again from the other end); the summary says "Engine · 40,555 games" from IGDB's count with no played count, the grid's toolbar counts the games loaded, its filters apply to those, and when every loaded card shows, the grid's Tint Blue footer reads **Show more** ("Loading…", greyed, while the next 100 come). On a game's page, Details' Engine row links each engine (Tint Blue) to its page.
- **Genre, Theme and Keyword pages** (genre/:id, theme/:id, keyword/:id, the same page; step 4, 2026-12-03), to find something to play next: the kind's icon (Shapes, Palette, Hash) in the 80px tile, the name, "Genre · 97,578 games" from IGDB's count (no played count), no description. Always paged, 100 at a time like a big engine. The order pill offers **Best rated** (the default), Newest first and Oldest first, kept on this device apart from the series pages' order (key `browse-order`). Best rated is IGDB's sort by total rating, only games with at least 10 ratings, with the muted line "Games with at least 10 ratings" above the grid and each card's line "2017 · 94" (the year, then the rating; just the year without one). Newest and Oldest list every game. A page with games but none rated enough says "None of its games has 10 ratings yet." with a Tint Blue **Show newest first** (the order pill is in the grid, which is empty). On a game's page, Details' Genres and Themes rows link each name (Tint Blue) to its page; before the details load, Genres shows the library's names unlinked.
- **Platform page** (platform/:id, pages/platform; step 3, 2026-12-03): the logo whole on an 80px white tile (else Gamepad2 on Group Grey), the name as the 24px title, "Console · 9th generation · PlayStation" in 15px muted, then "Out in Europe 19 Nov 2020 · **Other regions ›**" (else "Out worldwide …"; no date: just **Release dates ›**). Other regions opens a bottom sheet like the action sheet: "Release dates", each version as a muted 13px heading over rows "Europe … 19 Nov 2020" (Europe first, then IGDB's order), and a Done button. **PRICE IN EUROPE** (only consoles in the price table, core/console-prices.ts: PS3 to PS5, Xbox 360 to Series, Wii to Switch 2): a step chart in a grouped card, 180px tall at the card's width, one 2px line per model in the dataviz skill's dark categorical slots in this order: #338ced, #e76624, #00a888, #d28e05, #e24d8b (validated against every theme's grouped surface), hairline Separator gridlines, euros 0 to the top price rounded up to €100 on the left, at most six year labels under it, all in 11px muted tabular figures. A line stops where the table has a change without a price, and at a model's end date (consoles no longer made end there, not today). Touch or hover moves a muted crosshair to the nearest price change with 8px dots ringed in the surface colour and a Raised Grey tooltip (the date muted, then each model: a line key, its price semibold, its name muted) on the side away from the crosshair; the arrow keys do the same when the chart is focused. Under it a grouped list of the models, each with its line key (the chart's legend), its name ("Until 20 Apr 2016" under it when discontinued) and "€499.99 → €649.99" muted (one price if it never changed). Then the changes, newest first: what happened ("Launch", "Price rise", "Price cut", "New model", and for a new model that moved a price both: "New model & Price cut", "New model & Price rise", or "New model & Price changes" when prices went both ways) in semibold with a Tint Blue **Source ›** opening the source in a new tab on the same line (so the lines under it get the row's full width), the date muted, each model's price as old → new with the difference, "PS5 €549.99 → €649.99 (+€100)" (the old price, arrow and difference muted, a cut as "−€100"; a model's first price alone; "€549.99 (same price)" for a new model at its tier's price; "price not found" muted where the source has none, and no old price after one), then the table's note in 13px muted (2026-12-10; until then just the new price, the title regular and Source beside the whole row). A muted footnote: "Official recommended prices in the eurozone. Shops often sell for less." (Nintendo consoles say Nintendo sets no official price in Europe). **VERSIONS**: a grouped list, each a 56px white tile with the version's picture whole, its name, its European date (else another region's, named), its description clamped to 2 lines; tapping it opens the whole description and IGDB's hardware lines (CPU, Graphics, Memory, Storage, Media, Connectivity, OS) as a small two-column list, a chevron turning to show it. No list of games. "There's no such platform." for an id IGDB doesn't know.
- **Notes:** a grouped-surface textarea, 17px.
- **Focus:** the global Tint Blue ring; the caret is Tint Blue.

### Navigation
- **Top bar (Game screen only):** see-through at rest; turns into a 90% near-black blurred bar with a hairline at the same moment its small centred 17px semibold title fades in (200ms). Back button: a 36px blurred dark circle over art, plain Tint Blue chevron once solid.
- **Game names** (Settings → Covers → Game names, on by default, kept on this device; core/names.ts): off, every grid of cards loses the names (Library, Calendar cards, Search's strips and "See all", the five-a-row grids) and what was under them moves onto the cover's **foot** (`.cover-foot`): full-width 11px semibold lines on 82% black with a 14px fade above, white (13.6:1 over pure white art), the accent as accent-raised (5:1). The bottom badges sit 6px above it: `.cover-badges` is a row with no height inside `.cover-bottom`, so they sit on whatever is under them, and no heights are fixed. A card with nothing to say has no foot. Library: Sold, countdown or date, Playing, or the list's name while searching (pages/library/card-meta.ts). Calendar: the date, then DLC / Owned / Playing; events the day, then the time. Five a row: the year or date, then your status, on top of a greyed-out card's art rather than faded with it. Rows sit as close as columns (8px or 12px). Covers with no art keep the name on the tile, and events with no logo keep theirs in the foot (up to two lines, the icon moved up). List rows, Now playing, first-time setup and the Game art picker keep names. Screen readers always hear them.
- **HowLongToBeat's badge fits its cover** (`hltbFit` in pages/library/library-sort.ts): when three-digit times, or a trophy and your time, would run off the cover, the badge is drawn compact: 4px from the edges, gaps down to 2px, the logo up beside your time (or dropped where there's no room for it), and figures down to 8px. Otherwise it's as always, 11px.
- **Your rating on cards** (names on or off): a small black badge, a star and the number (★ 7.5), only while Completed is sorted by Rating (2026-11-30; before, it was always under the name). It sits right under the OpenCritic ring, or in its place on a game without a score. Never while searching.
- **Place in the list:** on a game's page you can swipe from, a small glass capsule (`.place-glass`, 13px semibold, white with the total at 75%) sits top right, opposite Back and level with it: **12/43**, the game's place in the list and how many it has, as swiping sees them. It stays put while the page scrolls or slides. Not shown for a list of one, on the trophy list, or when there's no list to swipe through. The small title keeps 88px each side while it shows (64px otherwise).
- **Swiping between games:** on a game's page opened from a Library tab, the Calendar (list or cards) or Now playing, a sideways swipe goes to the next (left) or previous (right) game in that list, in the order it showed them: a folded year's or month's games and the Calendar's events are skipped (core/browse.ts, shared/swipe.ts). The page follows the finger (the top bar and its Back button stay still); let go past a third of the screen's width, or with a flick (0.45 px/ms over 40px or more), and it slides off (170ms) as the next game slides in from the other side (260ms, iOS-like ease), at its top. Short of that it springs back (200ms); past the first or last game it only stretches (30% of the finger's travel). Vertical scrolling is untouched (`touch-action: pan-y`; direction locks at 10px, vertical winning ties). Not from the left 24px (the iPhone's own Back swipe), the Screenshots and Videos strips, fields, or while a sheet such as Edit my data is open. Moving between games replaces the page in the history, so Back (button or edge swipe) goes straight to the list, which scrolls the last game you saw into view if it's off screen. A game from Search, a link on another game's page or a reload doesn't swipe. The games either side load ahead, artwork too. Reduced motion: no slide, the game just changes.
- **Tab bar:** four tabs (Calendar, Library, Search, Settings) in a floating Tab Glass capsule (fully round, 0.5px white outline, soft shadow, faint top highlight), 24px Lucide icons over 10.5px semibold labels. The active tab is Tint Blue over a single lighter pill (10% white) that slides between tabs (transform, 320ms, iOS spring-like ease) and hides off the tabs (a game's page). The bar itself never animates.
- **Logo:** the loggd mark, a joined "gg" whose first bowl is a progress ring three-quarters full (clockwise from the top; the last quarter a 30% track), in rounded strokes like Lucide. In the app it lives inside the **Questloggd wordmark** (shared/wordmark.ts): "Questlo", the mark in Tint Blue, then "d", 24px bold, the mark sized in ex so its bowls match the x-height. The four tab screens (Calendar, Library, Search, Settings) open with one row (shared/tab-title.ts): the wordmark on the left and the 34px large title pinned right, on one baseline. Pushed screens keep a plain large title. The login page heads with the wordmark at 28px. The home-screen icon, favicon and login mark are the mark alone in white (35% track) on Fill Blue, full bleed (public/icons/icon.svg; iOS rounds the corners). On Android the home-screen icon is the mark in white on black, its progress ring in Tint Blue (public/icons/icon-maskable.svg, the manifest's maskable icons, scaled 1.15 so it fills the launcher's circle like other apps), so Android crops it to its own shape instead of shrinking the blue square onto a white disc.

### Action Sheet
iOS action sheet from the bottom: choices in one 14px-rounded raised group (94% Raised Grey with blur), Cancel in its own group below, 57px rows, Sheet Blue text, a muted 13px heading with the game's name in semibold. Slides up over 280ms; the backdrop dims to 50% black and dismisses on tap. A suggested choice (the list a new game probably belongs in) says "Suggested" on the right in muted grey, 15px, never blue: in Sheet Blue it read as the only row you could tap. A sheet may carry a muted 13px message under its heading when the choice needs saying what happens ("Add all" says what goes where). "Edit my data" is the same raised sheet with a form; adding a PlayStation game opens it in an add mode (Backlog, Shelved or Completed, never Wishlist; how far you got and the rating for Completed; purchase details), its button saying Add. "Edit my data" on a game's page also has two groups under the fields, each with a muted 13px heading or row. Scores: Critic score, Critics, User score and Users (each score out of 100 and how many it's from, empty fields hinting what's shown now), for the few games OpenCritic matches wrong; then a Sheet Blue row, "Check OpenCritic now", which asks right away without closing the sheet, its answer under it in 13px muted text ("Up to date: 99 (Mighty) from 61 top critics."), while the Scores card updates behind the sheet. The purchase details start with **Copy**, a segmented control like How far you got (Physical | Digital | Subscription | Rent; nothing picked until you say, and no Subscription or Rent for a pre-order), under the rating and above Price; Subscription and Rent hide Price, Bought from, the store buttons and the date (they're saved empty). Rent is a game you borrowed, most likely from a friend, to play it: disc or download doesn't matter, since it isn't yours, so it can't be sold either. The four fit one row at 320px wide. It replaced a Physical copy switch on 2026-11-28; a game switched to Physical before reads as Physical. The Library's copies button (owned tabs) filters All copies, Physical only, Digital only (games with no copy said count as digital) or Subscription only, showing that copy's icon; DLC only (2026-12-08) shows the DLC you own, with the puzzle piece, and says "No DLC here" when a tab has none. HowLongToBeat: a Sheet Blue row with its icon opening its search, then Main story, Main + extra and Completionist as hours and minutes, like Playtime. Cancel and Save stay at the foot of the screen when the sheet is taller than it. When Save can't save (no "How far you got" for Completed, a price that isn't a number), why sits right above Save, on screen however far the sheet is scrolled: a 14px-rounded raised card (the sheet's 94% Raised Grey with blur, the toast's shadow) with a red alert icon and the message in 15px White Label (shared/sheet-error.ts). The field to fix gets a 1.5px System Red inset outline and a 12% red tint (`.field-invalid`) and scrolls to the middle of the screen; changing it (typing in it, tapping one of its choices) clears both. Before, the message was a small red line in the middle of the sheet and often off screen, so Save seemed to do nothing. The gaming event sheet does the same (title, Starts, Duration, Link). Pickers (sort, copies, a card grid's filter, the alert day) are native `<select>`s inside a pill or row. On iPhone they open iOS's own menu; everywhere else (Android) they open this sheet instead (shared/sheet-picker.ts): the picker's name as the heading, its options as rows, the current one ticked with a Sheet Blue check, a select's option groups as muted 13px section headings with a hairline above. Android's own picker is a large dialog list in its own style and never shows.

### Cover
The signature element: 3:4 box art, 6px radius (5px at list size), hairline inner edge, Raised Grey placeholder that shows the game's name when IGDB has none. In the Library grid it carries small black badges (`bg-badge`, 85% black for all of them, 70–75% until 2026-11-30; never blurred underneath: dozens of live blurs on a screen of covers made scrolling stutter, first on Android, then on iPhone with names hidden): OpenCritic's Top Critic Average top left, as a white number in a ring filled as far as the score and coloured by OpenCritic's tier (84 and up green, 75–83 yellow, 67–74 orange, under 67 red: iOS dark-mode system green #30d158, yellow #ffd60a, orange #ff9f0a, red #ff453a), one of two places colours other than the blue accent appear (the other: trophy grades on a game's page, as small trophy icons in bronze #d39a6a, silver #c9d0d8, gold #e8c04a and platinum #a9c8ee, each 4.5:1 or more on black); top right your copy, once you've said which (Copy in "Edit my data"): a disc (`Disc3`) for Physical, a cloud (`Cloud`, no arrow since 2026-11-28) for Digital, a ticket (`Ticket`) for Subscription, a handshake (`Handshake`) for Rent, a puzzle piece (`Puzzle`) on every DLC, Wishlist too (2026-12-08: DLC is a fifth kind of copy, worked out from its being DLC, never picked or stored), nothing when not said (games from before copy types only knew Physical, so their downloads show nothing); bottom left, HowLongToBeat's times while they're on (an hourglass button in every game tab's toolbar, after the copies button, blue while on, the default, remembered on this device), on every tab but Wishlist games not out yet: its 12px logo (10px at four a row), then Main story, Main + extra and Completionist in whole hours with no "h", in cells split by 9px hairlines (30% white), "–" for one not typed in, nothing without any. Where the cover shows your time played (Completed, Shelved, and Backlog games you're playing), it sits in a row above, in whole hours in Raised Blue, over the time it compares with by your completion style (Main story over Main story, Main + sides over Main + extra, a Platinum over Completionist), or over the logo without one. A Platinum's trophy (10px, 9px at four a row, in the Platinum grade's #a9c8ee) leads that row over Completionist, with or without a time, so it never competes with the times for room. A cover without HowLongToBeat's times, or with them off, shows your time played in a badge of its own as before ("34h 21m"), a Platinum's trophy (same size and colour) left of it, or alone without a time. The Backlog and the Wishlist sort by each of the three, shortest first (on the Wishlist only games already out count), as "HLTB: Main story", "HLTB: Main + extra" and "HLTB: Completionist", together in the menu, the pill saying just the time's name. Or Pre-ordered, only while on the Wishlist: a pre-order that's out is just a game you own (Wishlist DLC's "DLC" badge here gave way to its puzzle icon top right on 2026-12-08). A game you sold says "Sold" in a badge of its own (11px semibold, the same black badge) stacked right above whichever of these it has, so that badge stays in the same spot on every card (2026-12-08). A Platinum has no badge of its own in the Library (until 2026-12-01 a round trophy bottom right while the times were off). No coloured outline marks a Platinum: the blue outline means Playing and nothing else, gold is the Gold grade's colour, and most Completed covers are Platinums, so a frame would mark the many rather than the few. Calendar rows are too small for badges: Owned, Playing or DLC follow the date in the grey line (Playing also keeps the blue outline), and a pre-order (a box with a clock, drawn in Lucide's style; Lucide has none; shared/preorder-icon.ts) and a release alert (bell) are 16px grey icons on the right. The Calendar shows no physical-copy disc: pre-orders are physical for now. A button in its toolbar (blue when on, remembered on this device) switches the rows to the Library's cards, three or four a row (a second button, shown with cards), all in one grid in calendar order with no month headers: a game's cover with how long until it's out alone top right ("5 days", "Tomorrow", "Today"; four a row "5d", "1d", "Today") and one icon top left: the pre-order box, the bell, or for both the pre-order box with a small bell where its clock is (2026-12-09, so the top of the art, where most covers put their title, stays clear between the corners; four a row both sit 4px from the corners instead of 6px, since at 360px a card is about 76px wide and "Today" beside an icon overlapped by 2px. Until 2026-12-08 the pre-order badge was top left, the bell top right and the days bottom left; on 2026-12-08 both icons sat in a row under the days). **Blue goes to the next day, game or event:** every game and event on the earliest exact day, today or later, over the whole Calendar (a search doesn't move it), has a blue countdown, on cards and in rows alike (until 2026-12-09 only games could be blue, so The Game Awards two days out stayed white); under it its name, then the date with its month ("Thu 19 Nov"; "12 Feb 2027" in other years; "Nov 2027" without a day) and Owned, Playing or DLC. An event's logo with how long until it starts ("Today") top right, like a game's; under it its name, day with its month, and time. Search's strips badge the same way, bottom left: a game you have shows its status (Backlog, Wishlist), an event in your calendar "In Calendar" (and typed-in event results say "In Calendar" where others have the add button).

A game you **sold** stays in its list (Completed, Backlog, Shelved) in full colour (until 2026-11-28 it was greyed out and faded to 45%, which hid its badges): a few coins (`Coins`, in the disc's round black badge; a euro sign until 2026-11-28) takes the physical-copy disc's place top right, since only a physical copy can be sold, and a small "Sold" badge sits on the cover right above the playtime badge (its caption line started with a "Sold" tag until 2026-12-08, which moved the line's other text from card to card). Marked in "Edit my data" on its page: a **Sold** switch after the purchase details (only once you own it, and only while Copy is Physical; picking another copy turns it off, and a game marked sold before keeps showing it), and while it's on an optional **Sold for** amount in euros. The page's purchase card adds "€25.00 / Sold for" ("– / Sold for" without an amount).

**Card artwork** (2026-12-08): Edit my data has an **Artwork** row, a wrapping three-a-row grid of card-shaped picks (never a sideways strip): IGDB's cover first, then each of the game's IGDB artworks (mostly wide key art), each cropped to 3:4 as it will look on the card, the current one with a Tint Blue outline and a check in the corner; each a button ("Artwork: IGDB cover", "Artwork 2"…) pressed while picked. The pick (`artworkId`) replaces the cover wherever the game shows for you (Library, Calendar, Now playing, its page, Collection) and IGDB refreshes never undo it; picking the cover again goes back to IGDB's. Artworks load at IGDB's screenshot sizes (screenshot_big, screenshot_med at list size), so they stay sharp once cropped.

Gaming events use IGDB's logo, which is wide (16:9): filling a wide frame in Search's lists and strips, the game page's Shown at list and the event's page; shown whole over a blurred copy of itself wherever events sit among game covers, in the cover's own 3:4 shape (the Library's Events cards: every event in your Calendar, the ones still to come leading, soonest first, whatever the sort ("2 upcoming" as the first group when sorted by year), each with how long until it starts bottom left as in the Calendar ("9 days", "Tomorrow", "Today"), then the ones that are over, then "2 archived" (events archived out of the Calendar, in the tab's sort, greyed out and faded like cancelled games, a group that folds like the others); Calendar rows at 80px). An event you made yourself has its host's icon in white on Raised Grey, like a cover without art, so events never outshout the covers; the host's colours appear only in the host picker of the event sheet, where they help you choose.

A Wishlist game its makers **cancelled** (IGDB's game status, copied onto the game like its date and refreshed daily; 2026-12-07) leaves its year group: the Wishlist's last group, "1 cancelled", folds like the others, in every sort (with Release date it follows the year groups; with the other sorts, which have no groups, the other games sit above it in one untitled grid, 12px from the toolbar). Its art is greyed out and faded to 45% like cancelled games on the company and series pages (the art only: with names off, "Cancelled" on its foot and any badges stay full strength), "Cancelled" where the countdown or date was, never blue. It still counts in the tab's total. It leaves the Calendar, the iPhone calendar feed, the blue next-release countdown and release alerts; its page reads "Cancelled" under the title where the date was, with no countdown, and offers no Pre-order or Release alert switch (a game cancelled after an early-access release still counts as out, so an owned one keeps its Hours). A pre-ordered game that's cancelled never "arrives" into the Backlog, and the refresh sends no "New date" push for a cancelled game. When the daily refresh first sees a Wishlist game cancelled, its owner gets one push, "Mudang was cancelled" / "It’s moved to the bottom of your Wishlist, under Cancelled.", opening the game's page; none if IGDB takes it back, which puts the game back in its year group.

**DLC you own** (2026-12-08) is a Library game of its own: Backlog (Playing too), Shelved and Completed list it like any game, marked by its copy icon, a puzzle piece top right (Wishlist DLC too; until a follow-up the same day its caption said "DLC · Playing" and Wishlist DLC had a "DLC" badge bottom left). It counts in the tab's total and towards the three games Playing. Its page is a game's page (My data with the pencil, Playing, Pre-order before release, Edit my data, My platform, Notes) plus the Tint Blue "DLC for {main game} ›" link; How far you got offers Main story and Main + sides only (DLC trophy groups have no Platinum), and adding one (from Search or its page) uses the same "Add to…" sheet as a game. It shows its main game's PlayStation time (PlayStation can't split it), counted once in Completed's year totals: with its main game when that's in Completed, else with the DLC completed first. Its Trophies card shows its main game's whole trophies (base game and every DLC, as the main game's card does), opening the Trophies page at its own address (game/{dlc}/trophies) with its own group first; under it a **Trophies** row names the group with its own progress ("Lazarus · 3/10", Tint Blue chevron) and opens a sheet of the main game's add-on groups plus None, the current one ticked, a pick that wins over the sync's match by name. With more than one list the sheet shows each list's groups under its platform ("PS5", "PS4"), and a pick holds on the list it was picked from only (2026-12-08). A DLC whose main game isn't in your Library says so in 13px muted text: "Add {main game} to your Library to get its PlayStation time and trophies." Its **Edit my data** (and its pre-order sheet) asks no hours, copy or Bought from: its time is its main game's, its copy is DLC, and every DLC counts as bought from the PlayStation Store wherever the store shows (its page's Store, the store suggestions); price paid and date stay.

**Completion dates from trophies** (2026-12-08): the PlayStation sync dates a Completed game by the last trophy earned in its own groups (the base game and every group no DLC claims, so trophies from a free update move it later), and a Completed DLC by its own group's last trophy, keeping both in step on every sync. Edit my data shows **Completed on** (a date field, 17px) for a game already Completed, with a 13px muted line under it: "From your PlayStation trophies", or "Set by you" with a Tint Blue **Use PlayStation's date** once you've changed it (the sync never moves a date you set).

### Now playing
The top of the Calendar's list, under its toolbar (pages/calendar/now-playing.ts): one grouped card with the game you're playing. A 48px cover (5px corners), then "NOW PLAYING" (11px semibold uppercase Tint Blue, the area's label) over the game's name (17px semibold, one line) and PlayStation's playtime ("34h 21m played", 13px muted, only when it has one); on the right its trophies, earned of all ("38/51", the trophy icon, 15px semibold with a 13px muted total) over the percentage (13px muted), only with a trophy list. With one Playing game the card opens the game (trailing chevron). With two or three a chevron-down sits on the right and tapping opens the card in place: "NOW PLAYING" over "Pick the game to show here" (chevron up), then every Playing game (the most recently played on PlayStation first, then A–Z) as a row with an iOS selection circle on the left (Fill Blue with a white check for the one shown, a Decoration Grey ring for the others), the same cover, name, playtime and trophies, and a trailing chevron that opens the game; hairlines start at the cover. Tapping a row shows that game (kept in your settings, so on every device) and closes the card. Opened is never kept: a tap anywhere else, a scroll, or leaving the tab closes it. Hidden while searching, without a Playing game, and when turned off with its toolbar button: a joystick in the Calendar's toolbar row, before the cards button, in the same round style (Fill Blue with white when on, the default; Group Grey with Tint Blue when off), kept in your settings and shown only while a game is marked Playing.

### Trophies page
A game's Trophies card (on its page, with a trailing chevron) opens its Trophies page (game/:id/trophies, pages/trophies; a back screen; 2026-12-18, from the owner's wireframe): no large title. It opens with one card: the game's cover (88px, `app-cover`) on the left and, beside it, the same totals as the game's Trophies card (earned/total, the bar and its percentage, each grade earned/of); a DLC's page shows its main game's cover, whose totals these are. The top bar says "Trophies" once you scroll. Then an All / Earned / Not earned segmented control with counts, and at its right end a 32px round sort button (up-down arrow, Tint Blue on Grouped, the Library's picker over it): **Rarest first** (the default), **Most common first** or **PlayStation's order**, remembered on the device (`trophies.sort`). Then the trophies, read from PlayStation each time the page opens (api/psn-trophies.ts), by part of the game: the game itself, then each add-on, under a group header with its name and earned/total (no header when there's only the game). **A game with more than one trophy list** (2026-12-08; a PS4 and a PS5 version, like Resident Evil Village done on PS4 with its DLC on PS5) shows each list one after the other, as Exophase does, each under a heading with its platform and progress ("PS4 · 26/57", 20px semibold), the list shown on its page first; one list has no heading. The list shown is the one for the game's **My platform** (else the furthest along): changing My platform switches it at once, without waiting for a sync (2026-12-08, so Village set to PS4 shows its PS4 list on its card and first here). A DLC's Trophies page (game/{dlc}/trophies) shows its main game's lists with the list holding its group first and its group first in that list. A DLC takes its group from the list where it's furthest along, so its progress, date and Trophies row follow that list while the base game keeps its own. If another list doesn't load, the page shows the rest. Within each part, by rarity alone, earned and not earned mixed: the share of players, lowest first (Rarest first) or highest (Most common first), trophies without a rarity last and ties in PlayStation's order either way; or PlayStation's order. Each row: the trophy's 48px art (8px corners; faded to 45% and grey until earned), its name (17px semibold) and description (15px muted), then a status line, "Earned 24 Nov 2026" with a 14px Tint Blue check before it (13px medium, White Label, so it never reads as more description), or, for a trophy that counts towards something (PS5), a thin White Label bar on Raised Grey with "214/300"; on the right its grade as a 16px trophy in the grade's colour over the share of players who have it ("4.1%", 13px muted). A hidden trophy not yet earned shows an eye-off tile, "Hidden trophy" in muted and a Tint Blue "Show what it is" that reveals it for this visit; once shown (or earned) its name carries a small "Hidden" tag (11px semibold muted on Control Fill, with an eye-off icon), and a shown one not yet earned has "Hide again" under its description. A footer says what rarity means. While PlayStation answers: "Loading trophies…"; if it doesn't, its message and Try again.

### Toast
A rounded pill of raised grey with blur and a floating shadow, just above the tab bar: a check (Tint Blue) or alert (System Red) icon and a 15px message. Rises in over 220ms; tap to dismiss.

### PlayStation games
Settings → PlayStation → Games lists every PlayStation game, "Not in your library" first, then Matched, as rows led by a 40px cover (the library game's, or the IGDB game it was found as) with a small round Platinum badge bottom right for a Platinum you earned. Under the name: playtime, PS5 or PS4, and the library game it's matched to or "Not found on IGDB". While some games can be added, a Tint Blue row with a list-plus icon leads the page, "Add all N to Library", with "Platinumed games go to Completed, the rest to the Backlog" under it; Settings → PlayStation shows the same action under its Games row. Tapping a game not in the library opens an action sheet: Add to Library ("As …" when IGDB's name differs), Choose another game (IGDB results with year and platforms) and It's already in my Library… (the match picker). Tapping a matched game changes its match.

### First-time setup
A full screen without the tab bar (/setup), after sign-up with a PlayStation name or linking one with an empty library: the wordmark and "Not now" on top, then "Step 1 of 3 · Completed" (13px muted uppercase), the question as a 28px bold title, a 15px muted hint, "N of M marked" with Mark all / Clear, and the PlayStation games as a three-a-row cover grid, most played first, names (two lines) and playtime under each. Tapping a cover marks it as iOS's photo picker does: an empty white ring top right becomes a Fill Blue check, and the cover gets a 2px Tint Blue outline. Each step shows only the games not marked before. A blurred bar fixed at the bottom holds Back (Raised Grey, Sheet Blue text) and the primary Next ("Next: Shelved", "Review", "Add 82 games"). The summary is a grouped list of the three counts with a footer saying how many are left out.

### Sign-up and invites
Settings → Friends makes a one-time invite link, shown in a grouped row (13px, selectable) with Share link, Copy link and New link for another friend. The link opens the sign-up page, laid out like the login page (icon, wordmark heading, grouped Email and Password rows, primary button): the password's rules sit under its group as a 13px checklist (a Tint Blue check once met, a Decoration Grey circle until then), then an optional PlayStation Online ID in its own group.

### What's new
A changelog for the people using the app (api/_lib/changelog.ts), written for a player: what they can now do and where to find it. **What's new screen** (Settings → What's new, and where tapping its notification lands): a back screen with a large title, then one grouped card per entry under its date as the group header ("25 November", with the year if not this year's), the entry's title in 17px semibold and its points as a 15px bulleted list (muted bullets). **Settings → What's new**: a row with the newest entry's title, marked with a small **New** pill (Fill Blue under white, 13px semibold) until this phone has opened the list, its date otherwise; then a **Tell me about updates** switch (on unless turned off). **The notification**: "New in Questloggd: <title>" with the entry's one-line summary, sent once per entry by the hourly job (the first run after the deploy that adds it, so within an hour), only for entries dated in the last 7 days. Deploys without a new entry send nothing.

## Do's and Don'ts

### Do:
- **Do** start every tab screen with its header row (the Questloggd wordmark on the left, the 34px bold large title pinned right, on one baseline) pinned with the search field and toolbar while the rest scrolls, sliding away as you scroll down and back as you scroll up; a screen's actions and counts sit in one row under its search field (Library: count, sort, reverse, filters, four a row; Calendar: count, Now playing, cards, four a row and + Event). **Don't** shrink the tab screens' top into a small bar; it slides away whole.
- **Do** put lists in inset grouped sections (10px radius, Group Grey, 0.5px inset separators, 44px minimum rows).
- **Do** lead list rows with the game's cover, and keep covers 3:4 with their hairline edge.
- **Do** choose the blue by its background: Tint Blue on black and group, Sheet Blue on raised sheets, Fill Blue under white.
- **Do** use the native control for the job: segmented control for one-of-few, switch for on/off, action sheet for a choice.
- **Do** set text inputs at 17px and every figure in tabular numerals.
- **Do** use Lucide icons for every icon.
- **Do** stack a game's header as name, release date (with its countdown), then Developer · Publisher, bottom-aligned with the cover so the name rises as lines are added. Your platform lives in the My platform setting, not beside the date. Under the header, a "My data" title (20px semibold) heads your cards, with a pencil pinned to the right of its row that opens "Edit my data", the only place the status and rating change (status, how far you got, rating, hours, purchase details; the fields follow the status picked). On the page the status is the first value of the Progress card, and your rating sits in the Scores card. Below your cards, Playing and Pre-order, an "IGDB data" title in the same style heads DLC, Shown at, Series, Screenshots, Videos, Details, Editions and Links; My platform and Notes stay at the foot.
- **Do** give what matters on a game's page room to breathe, filling the first screen so Shown at and the rest are a scroll away: up to four grouped cards under the header, each a few big values (17px semibold) with a small caption under each (13px muted), only what there is. Progress (the day you completed it over "Completed", or your status; Completion; playtime: PlayStation's with its logo); Trophies (earned of all, the percentage, a bar as full as the progress, then each grade's coloured trophy with earned/total); Scores (OpenCritic's ring opening its reviews with how many critics, the players' score with how many, your rating; scores typed in by hand look the same, with how many critics and users when typed in (otherwise captioned Critics and Players), never a link; no card at all without a critic or players' score, as before release); HowLongToBeat (Main story, Main + extra and Completionist as typed in from it, in the same three columns as the Scores card so they line up, "–" for one not typed in; no card until a time is in, and no link: "Edit my data" has it); Purchase (paid, store, bought or preordered on, physical or digital, two by two). Last played is not shown. Further down, Screenshots, Videos, Details, Editions and Links start folded, opened by their headings. **Editions** (2026-12-18), only for a game that has them: "Editions · 6", each edition by its edition name (Deluxe Edition, Collector's Edition…, oldest first), one with a description opening in place to what it includes (15px muted, its line breaks kept), one without being a plain row; a game's only edition is already open when the section unfolds; IGDB lists each edition as its own game with this one as its `version_parent` (its `game_versions` cover too few games). **The PS Store price** (2026-12-18), for a PS4 or PS5 game the Greek store sells: the header's 36px store row (the round glass PlayStation button, which opens the game's Greek store page whenever a price record has a concept id, even with no IGDB link) holds a price pill beside the button, wrapping inside itself rather than overflowing (no sideways scroll, no clipped prices): the price you'd pay as a semibold euro figure (€59.99), the struck full price in muted grey and the sale percentage in the accent beside it, a ✚ (a 16px accent disc with a black plus) after a PS Plus price, "Free" for a free game, nothing for a game the store doesn't sell. The edition priced is the one whose name matches the game, else the store's lead. A non-member (PS Plus read from the PlayStation profile sync) sees Plus prices greyed (faint text, the ✚ an outline ring), and during stacked sales (everyone, then Plus) the header leaves out the struck full price, which stays in the panel; an unknown membership is shown as a member. The row's 36px is kept while the price loads, so nothing moves when it arrives. Tapping the pill opens a price history panel under the header (a grouped card, only on tap), naming the edition, its sale lines, the lowest price in 30 days during a sale, and the recorded changes. Wishlist price drops are alerts for these changes (Settings → Release alerts). The rest: screenshots and videos in strips that scroll sideways inside themselves (85% wide, 16:9, 10px radius), a screenshot opening full size, a video playing in place (YouTube, no cookies) from its thumbnail with a round blurred play button, its name under it.
- **Do** grow long lists with "Show N more", adding as many again as are showing (or what is left), never "Show all".
- **Do** let the Library show four cards a row (the grid button at the end of its toolbar, remembered on this device) with the same details: smaller badges, and time played to the nearest hour, up from half past ("5h" for 5h 29m, "6h" for 5h 30m; "<1h" under half an hour). Pills show a short name where the full one is long ("Date" for Date completed, "Release" for Release date) so the count always fits.
- **Do** show any list of games or events (a company's games, a game's DLC and expansions, Shown at and series, an event's games; the series section newest first, by the Series page's rule, its title a link with a Tint Blue chevron to the Series page; a long name ends in "…" before the chevron) as the shared card grid (shared/card-grid.ts): five cards a row; under a game's cover its year (or Cancelled) and your status, a Platinum trophy on the cover; under an event's logo its name (two lines at most) and date ("13 Dec" this year, "Dec 2024" otherwise); cancelled games and archived events greyed out. A toolbar row above it: the list's name and count (uppercase like a section header, or "80 games" when it's the page's only list) and a filter pill whose menu lists only filters that would leave something out, grouped (Year, Company) where there are many. Rows stay for the Calendar (kept compact) and Search's results (each has its + Add button). A company's details sit in short icon lines like a game's "my data", not a table.
- **Do** keep Search's strips before you type (Most anticipated, Coming soon, Recently released, on your default platform) to 10 covers each, with **See all ›** (17px Tint Blue, far right on the strip's title row, only when the strip is full) opening the whole list on its own screen (search/:kind, back button, the list's name as the large title over the platform): three covers a row like the Library (12px and 20px gaps), each with its status badge if you have it, the name and when it's out, 20 at a time. While IGDB has more, the place after the last cover is a **Load more** tile: the cover's 3:4 shape in Group Grey, a 36px Raised Grey circle with a blue plus over "Load more" in 13px semibold Tint Blue, a spinner in the circle while the next 20 load (an `offset` on the same query), "Try again" if IGDB doesn't answer. On PS5 there are about 280 anticipated, 50 coming soon and 100 recent games, more on PC.

### Don't:
- **Don't** leave a selected segment grey; it's Segment Blue under white, like the rating slider.
- **Don't** add glow, neon, RGB effects, or anything that echoes the PS5 interface or Sony's branding. (The opt-in gradient themes are the one exception to the no-gamer-colours part, and only in colour: no glowing outlines or motion.)
- **Don't** add imagery other than game art (covers, the game screen's screenshot backdrop, and the optional Game art glow behind the page) and the wallpapers chosen in Settings.
- **Don't** use Decoration Grey for text.
- **Don't** pin the tab bar to the screen with `position: fixed; bottom: 0` (iOS 26 misplaces those in home-screen apps); it floats as a frosted capsule positioned inside the app frame.
- **Don't** add shadows to static surfaces; step up the grey ladder instead.
- **Don't** let anything scroll sideways except the screenshot strip.
