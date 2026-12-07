# Library tab order: design, 2026-12-07

## Why

The people with access to the app want the Library to open on a different tab than Completed, and in different orders. Each person picks their own.

## What

- **Settings → Library → Tab order** opens its own screen (`/settings/library-tabs`, like Theme and Wallpaper). The row shows the current order in short ("Backlog, Completed, Wishlist…").
- The screen lists the five tabs (Completed, Wishlist, Backlog, Shelved, Events), each with a drag handle (≡) on the right. Dragging a row moves it; the order saves as soon as you let go (no Save button). The first row says "Opens first". Footer: "The Library opens on the first tab."
- **The Library's tab row follows the order**, and **it opens on the first tab** each time the app opens. While the app stays open it still comes back to the tab you were on (as today). After you change the order, the Library opens on the new first tab.
- **Saved to the account** (`UserSettings.libraryTabs`), not the phone: it's a person's choice, so it follows them to another phone or a re-added home-screen app. Default, and for anyone who never changes it: today's order, Completed first.

## Approaches considered

1. **Drag the handles (chosen).** The iPhone's own way to reorder lists, matching the native iOS look in PRODUCT.md. No drag library is installed; the drag is written in-app (the app already does its own pointer handling for swipes and the rating slider), so no new dependency.
2. Up and down arrows per row: simplest and no gesture conflicts, but less native and four taps to move Events to the top.
3. Tap the tabs in order: fast for a full reorder, clumsy for swapping two.

## Constraints

- Mobile only, phone layout, iPhone safe areas, no sideways scroll, no zoom.
- Dragging must not scroll the page or trigger swipe-back while a row is held; scrolling the screen by its rows (not the handles) still works.
- A saved order is checked when read: unknown tabs are dropped and missing ones are added in their default place, so a future tab or a bad value never hides a tab.

## Builder's calls

- The drag's exact feel (lift shadow, rows sliding aside), within DESIGN.md, and reduced motion.
- An accessible way to move a row without dragging (VoiceOver and keyboard), e.g. the handle as a control that moves the row up or down.
- Where the Library section sits among Settings' sections (next to Covers is the natural place).

## Not in this change

- Hiding tabs.
- The Friends tab (a separate idea, parked).
- A What's new entry is decided when shipping (normal or silent).
