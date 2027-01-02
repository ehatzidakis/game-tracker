# Edit from the top of a game's page, and a search that opens

**Why:** calmer screens. Controls appear only when they're needed, and the game's edit button sits where a phone app keeps it. Search follows Letterboxd's, which has much the same shape of data.

**What the person sees: a game's page**
- Three dots in a round button, matching Back, at the top right. They open "Edit my data" and replace the pencil by "My data". Like the pencil, only on games in your library. They stay while the page scrolls.
- The place in the list ("2/82") moves from there to right under Back, and fades out once the artwork has scrolled away, where it would cover text.
- In the sheet, Artwork and Background are two closed rows, each with **Edit**. Edit opens that row's pictures and closes the other's. The pictures sit in a box of one fixed height, however many there are, and scroll inside it. Adjust stays under the box.

**What the person sees: Search**
- At rest: the title, the field (Games) and the strips. No kinds.
- Tapping the field: the title slides up and away, the field takes its place with Cancel sliding in beside it, and the kinds slide in underneath. The header keeps its height, so nothing under it moves.
- The kinds are all 11 in one row that scrolls sideways; a tap picks one. The ••• menu is gone. Games first, always.
- Another kind keeps the words and the keyboard.
- Cancel clears the words and goes back to rest.
- Back from a result finds the search open as it was left. Opening Search with words still typed shows it open, on Games.

**Approaches**
1. **Chosen: change the top bar, the sheet and the search page that are there.** The game's page hands its edit action to the top bar as it already hands it its title.
2. Separate new screens for search and for picking art. Duplicates lists and state that work today.
3. Drawing the dots on the page rather than in the bar. They would slide with the page while swiping between games and scroll away.

**Rules**
- With Reduce Motion on, nothing slides.
- Hidden parts are `inert`.
- What's new gets an entry, without a notification.

**Left to the builder:** exact timing, within the app's 250 ms; the box's height (about two rows); the look of the kinds (the Fill Blue pill for the one picked, as elsewhere).
