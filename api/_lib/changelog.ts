// What's new in the app, for the people using it: shown on the What's new screen, and the newest
// entry is sent as a notification by the hourly job once it's live (runAnnounce in jobs.ts).
//
// Add an entry, newest first, with any change people will notice; behind-the-scenes fixes don't
// need one (no entry, no notification); `silent: true` lists it without a notification. Give it a new id. Write for a player, not a developer:
// what they can now do and where to find it.

export interface ChangelogEntry {
  /** Unique and never reused: the hourly job announces each id once. */
  id: string;
  /** YYYY-MM-DD, the day it went live. */
  date: string;
  title: string;
  /** One line for the notification. */
  summary: string;
  items: readonly string[];
  /** Shown on the What's new screen but never sent as a notification. */
  silent?: boolean;
}

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    id: '2027-01-02-edit-and-search',
    date: '2027-01-02',
    title: 'A calmer search and game page',
    summary:
      'Search’s categories slide in when you need them, and editing a game moved to the top.',
    items: [
      'Tap the search field and the categories slide in under it: swipe sideways for all 11, from Games to Keywords.',
      'Cancel clears the search and brings the page back.',
      'On a game in your library, the three dots at the top right open your data. They replace the pencil.',
      'There, tap Edit by Artwork or Background to change the pictures.',
    ],
    silent: true,
  },
  {
    id: '2026-12-24-sale-cart',
    date: '2026-12-24',
    title: 'Add up the sale',
    summary:
      'Pick wishlisted games on sale and see what they’d cost together, and how much you’d save.',
    items: [
      'On the Wishlist, tap the % button for games on sale, then the ✓ button to start picking.',
      'Tap the covers you’re thinking of buying: the bar at the bottom adds up the price and what you save.',
      'Tap the bar for your cart: each game’s price, discount, edition and when its sale ends.',
      'Your picks stay on this phone. A game leaves the cart when its sale ends.',
      'It’s only for adding up: to buy, open a game from the cart and use its PlayStation Store button.',
    ],
  },
  {
    id: '2026-12-20-wishlist-on-sale',
    date: '2026-12-20',
    title: 'What’s on sale on your wishlist',
    summary:
      'See just the wishlisted games on sale on the PS Store, sorted by the biggest discount or the lowest price.',
    items: [
      'On the Wishlist, tap the % button to show only the games on sale on the PlayStation Store.',
      'Each game shows its discount and sale price; a PS Plus price has the PS Plus mark.',
      'Sort them by Sale % (biggest discount first) or by Price (cheapest first).',
      'Tap the % button again to see your whole wishlist.',
    ],
  },
  {
    id: '2026-12-19-art-framing',
    date: '2026-12-19',
    title: 'Frame a game’s art',
    summary: 'Move and zoom a game’s card art and page background until it sits just right.',
    items: [
      'Tap the pencil on a game, then Adjust under Artwork or Background.',
      'Drag to move the picture, and pinch or use the slider to zoom in up to 3×.',
      'Your framing shows on the game’s card everywhere, and across the top of its page.',
    ],
    silent: true,
  },
  {
    id: '2026-12-19-game-background',
    date: '2026-12-19',
    title: 'Pick a game’s background',
    summary: 'Choose which screenshot runs across the top of a game’s page.',
    items: [
      'Open a game in your library, tap the pencil, then Background: pick any of its screenshots for the top of its page.',
      'Artwork, the art on the game’s card, is the tab beside it.',
    ],
    silent: true,
  },
  {
    id: '2026-12-18-ps-store-prices',
    date: '2026-12-18',
    title: 'PlayStation Store prices',
    summary:
      'See a game’s PS Store price and sales, and get told when a wishlisted game gets cheaper.',
    items: [
      'A PS4 or PS5 game’s page shows its PlayStation Store price beside the PlayStation button, with the old price and the % off during a sale.',
      'PS Plus prices are marked with a ✚; if your linked PlayStation account has no PS Plus, they’re greyed out.',
      'Tap the price to see its current sales, the lowest price in the last 30 days and every change since we started tracking it.',
      'A game with several editions lists each one’s price: pick the one you want, and its price, history and alerts follow your pick.',
      'DLC pages now have a PlayStation Store button and their own price too.',
      'Wishlist price drops: get a notification when a game on your wishlist gets cheaper. It’s on by default; you can turn it off in Settings → Release alerts.',
      'Prices are from the Greek PlayStation Store.',
    ],
  },
  {
    id: '2026-12-11-awards',
    date: '2026-12-11',
    title: 'Game awards',
    summary: 'See the awards a game won, and every nominee and winner at an awards show.',
    items: [
      'A game’s page lists the awards it won, first under IGDB data: “Game of the Year, The Game Awards 2023”.',
      'Tap an award to open the show’s results.',
      'An awards show’s page has two tabs, Games shown and Awards: each category’s winner, marked with a trophy; tap a category’s title to see every nominee.',
      'Open a nominee and swipe left or right to go through the rest of its category.',
      'Awards show where IGDB has them.',
    ],
  },
  {
    id: '2026-12-10-console-prices',
    date: '2026-12-10',
    title: 'Clearer console prices',
    summary: 'Every price change now shows the old price, the new one and the difference.',
    items: [
      'A console’s price changes read old → new with the difference: “PS5 €549.99 → €649.99 (+€100)”.',
      'A new model that came with a price change says both, like “New model & Price cut”.',
      'Search → Platforms lists the consoles newest first.',
    ],
    silent: true,
  },
  {
    id: '2026-12-09-event-alerts',
    date: '2026-12-09',
    title: 'Alerts before gaming events',
    summary: 'A heads-up before State of Play, Nintendo Direct and the rest go live.',
    items: [
      'Turn on Settings → Event alerts to get a notification before each event in your calendar starts.',
      'Pick when: 2 hours, 1 hour, 30 or 15 minutes before.',
      'Tap the alert to open the event’s details.',
    ],
  },
  {
    id: '2026-12-09-calendar-badges',
    date: '2026-12-09',
    title: 'A tidier Calendar',
    summary: 'The next thing coming up is blue, games and events alike.',
    items: [
      'The countdown of whatever comes next is blue, a game or a gaming event (both when they share the day).',
      'Pre-ordered and release alert show as one icon in a card’s top-left corner, out of the way of the art.',
      'Four a row, countdowns are short: “43d”, “1d”, “Today”.',
    ],
    silent: true,
  },
  {
    id: '2026-12-08-platform-trophies',
    date: '2026-12-08',
    title: 'Your platform picks your trophies',
    summary: 'For a game on PS4 and PS5, My platform now decides which trophy list you see.',
    items: [
      'Set a game’s My platform to PS4 or PS5 and its trophies switch to that list at once.',
      'The Trophies page shows that list first, with the other one under it.',
      'Picking a DLC’s trophies shows each list’s under its platform, and your pick stays on that list.',
    ],
    silent: true,
  },
  {
    id: '2026-12-08-owned-dlc',
    date: '2026-12-08',
    title: 'DLC you own is a game of its own',
    summary:
      'DLC you own gets its own card in your Library, and Completed dates follow your trophies.',
    items: [
      'DLC you own shows in Backlog, Shelved and Completed, and you play, rate and date it like any game.',
      'A DLC shows its main game’s PlayStation time, counted once in your Completed totals.',
      'Completed dates follow your last trophy: a game’s own trophies, a DLC’s its own. Some dates may move once after the next sync.',
      'Set a Completed date yourself in Edit my data and it stays put; Use PlayStation’s date puts it back.',
      'If a DLC’s trophies aren’t found by name, pick them on its page.',
    ],
  },
  {
    id: '2026-12-07-cancelled-wishlist',
    date: '2026-12-07',
    title: 'Cancelled games leave your Wishlist’s line-up',
    summary:
      'When a game on your Wishlist is cancelled, you’ll get a notification and it moves to the bottom.',
    items: [
      'Games their makers cancelled sit in their own group at the bottom of your Wishlist, “Cancelled” under a greyed-out cover.',
      'They’re left out of the Calendar and your iPhone calendar, and never get a release alert.',
      'You get one notification when a game on your Wishlist is cancelled, including any already cancelled.',
      'A cancelled game’s page says Cancelled where its release date was.',
    ],
  },
  {
    id: '2026-12-07-library-tab-order',
    date: '2026-12-07',
    // Shipped without a notification, at the user's request.
    silent: true,
    title: 'Put your Library’s tabs in your order',
    summary: 'Choose the order of the Library’s tabs, and which one it opens on.',
    items: [
      'Settings → Library → Tab order: drag the tabs into the order you like.',
      'The Library opens on your first tab.',
    ],
  },
  {
    id: '2026-12-07-library-scores',
    date: '2026-12-07',
    // Shipped without a notification, at the user's request.
    silent: true,
    title: 'OpenCritic scores show up on your covers',
    summary: 'A score found on a game’s page now shows on its Library cover too.',
    items: [
      'When a game you just added gets its OpenCritic score on its page, the cover in your Library shows it as well, without reopening the app.',
    ],
  },
  {
    id: '2026-12-03-search-games-first',
    date: '2026-12-03',
    // Shipped without a notification, at the user's request (step 1–3's went out the same day).
    silent: true,
    title: 'Search starts on Games',
    summary:
      'Every tab shows something before you type, and Games tells you where else a name turns up.',
    items: [
      'Search opens on Games; All is gone. Under the results, “Also found in” takes you to the companies, franchises and more with that name.',
      'Each tab shows something before you type: your library’s companies, franchises and engines, the consoles with prices, every genre and theme.',
      'Genres, themes and keywords: open one to see its best-rated games, or the newest.',
      'On a game’s page, its genres and themes open their pages.',
    ],
  },
  {
    id: '2026-12-03-search-kinds',
    date: '2026-12-03',
    title: 'Search just games, events or companies',
    summary: 'Pick what you’re searching for, and keep going past the first 30 results.',
    items: [
      'Above Search’s field, pick All, Games, Events, Companies or Franchises; more kinds are under ••• beside the field. Your choice is remembered.',
      'All shows a few of each, with See all to list only that kind.',
      'Show 30 more at the bottom keeps going through the results.',
      'Search now keeps what you typed when you open a result and come back.',
      'Franchises and series: find one, see its games newest or oldest first and which ones you haven’t played.',
      'Platforms: see what a console cost in Europe and how its price changed, when it came out and its versions.',
      'Characters and engines: find one and see its games.',
    ],
  },
  {
    id: '2026-11-30-hide-names',
    date: '2026-11-30',
    title: 'Hide game names',
    summary: 'Show just the covers: turn off game names in Settings.',
    items: [
      'Settings → Covers → Game names. Off, dates and other details move onto the covers.',
      'Your rating now shows on a card only when Completed is sorted by Rating, right under the OpenCritic score.',
    ],
  },
  {
    id: '2026-11-30-themes',
    date: '2026-11-30',
    title: 'Try out the new themes!',
    summary: 'Fill the whole app with colour: Synthwave, Inferno, Toxic, RGB and more.',
    items: [
      'Themes: Arcade, Synthwave, Plasma, Frost, Toxic, Inferno, Treasure and RGB. Each is a colour gradient behind the whole screen, with its own accent. Settings → Background → Theme.',
      'Arcade, until now one flat colour, is a gradient too, and game pages and sheets take the theme’s colours.',
      'Charcoal and Midnight are gone. If you used one, your app is now Black.',
    ],
  },
  {
    id: '2026-11-28-swipe-games',
    date: '2026-11-28',
    title: 'Swipe through your games',
    summary:
      'On a game’s page, swipe left or right to go to the next or previous game in your list.',
    items: [
      'Open a game from the Library, the Calendar or Now playing, then swipe left for the next game and right for the previous one, in the order you saw them.',
      'Back takes you straight to your list, scrolled to the last game you looked at.',
    ],
  },
  {
    id: '2026-11-28-copy-types',
    date: '2026-11-28',
    title: 'Physical, digital, subscription or rent',
    summary: 'Mark each game as Physical, Digital, Subscription or Rent, and see it on its cover.',
    items: [
      'Edit my data has a new Copy choice: Physical, Digital, Subscription or Rent. It replaces the Physical copy switch, and games you marked physical stay physical.',
      'Subscription games (PS Plus, Game Pass…) skip the price, store and date, since you didn’t buy them.',
      'Rent: a game you borrowed from a friend to play. Like Subscription, it skips the price, store and date.',
      'Library covers show your copy top right: a disc for physical, a cloud for digital, a ticket for subscription, a handshake for rent. Sold games keep their colour, with coins instead.',
      'The copies button in the Library can now show only your subscription games, or only rented ones.',
    ],
  },
  {
    id: '2026-11-26-wallpapers',
    date: '2026-11-26',
    title: 'Wallpapers, and every list in Search',
    summary: 'Put a pixel-art wallpaper behind the whole app, and see Search’s lists in full.',
    items: [
      'Wallpapers: two pixel-art pictures, Pink planet and Galaxy, behind the whole app from the top of the screen. Settings → Background → Wallpaper, with a Brightness slider.',
      'Game art is much sharper, especially with Blur turned down.',
      'Search: “See all” by Most anticipated, Coming soon and Recently released opens the whole list, three a row, 20 at a time.',
      'Library at four a row: time played rounds to the nearest hour (5h 29m shows 5h, 5h 30m shows 6h).',
    ],
  },
  {
    id: '2026-11-26-trophies-sold',
    date: '2026-11-26',
    title: 'Every trophy, one tap away',
    summary: 'See every trophy in a game with your progress, and mark the games you’ve sold.',
    items: [
      'Tap the Trophies card on a game’s page to see every trophy, with its description, when you earned it, how far along you are and how rare it is. Hidden ones stay hidden until you tap to see them.',
      'Sold a game? Mark it Sold when you edit it, with what you got for it if you like. It stays in its list, greyed out.',
    ],
  },
  {
    id: '2026-11-26-now-playing',
    date: '2026-11-26',
    title: 'Now playing, on your Calendar',
    summary:
      'The game you’re playing now sits at the top of your Calendar, with its playtime and trophies.',
    items: [
      'Now playing: the game you’re playing sits at the top of the Calendar, with your PlayStation playtime and trophies. Playing more than one? Tap it to see them all and pick which one shows.',
      'Don’t want it? The joystick button next to the Calendar’s search hides it.',
      'Settings is easier to scan: each section has its own title and icon.',
      'Archived events now sit at the end of the Library’s Events tab, greyed out.',
    ],
  },
  {
    id: '2026-11-25-backgrounds',
    date: '2026-11-25',
    title: 'Game art and a louder background',
    summary: 'Put art from your games behind the app, or try the new Arcade colours.',
    items: [
      'Game art: put a picture from one of your games behind the app, then set how soft and how bright it is. Settings → Background → Game art.',
      'Arcade: a new grape-and-pink background colour. Settings → Background → Colour.',
      'What’s new: this list. You get a short note like this when something new arrives, and can turn it off in Settings.',
    ],
  },
  {
    id: '2026-11-23-android',
    date: '2026-11-23',
    title: 'Better on Android',
    summary: 'Smoother scrolling and tidier menus on Android, and a new Slate background.',
    items: [
      'Android: scrolling is smooth, sort and filter menus open as the app’s own sheet, and the top of each screen is no longer cut off.',
      'Android: “Add to Google Calendar” in Settings adds your release calendar.',
      'Slate, a cool blue-grey, replaces the Graphite background.',
    ],
  },
];

/** An entry older than this is never announced (say the record of what was sent were lost). */
const ANNOUNCE_WITHIN_DAYS = 7;

/** The entry to announce now: the newest one, if it's recent and hasn't been sent yet. */
export function announcementFor(
  changelog: readonly ChangelogEntry[],
  announcedId: string | null,
  now = Date.now(),
): ChangelogEntry | null {
  const latest = changelog[0];
  if (!latest || latest.silent || latest.id === announcedId) return null;
  const age = now - Date.parse(`${latest.date}T00:00:00Z`);
  return age >= 0 && age <= ANNOUNCE_WITHIN_DAYS * 86_400_000 ? latest : null;
}
