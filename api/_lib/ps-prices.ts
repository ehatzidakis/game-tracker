// A game's Greek PS Store price and how it has changed, shared by everyone in psPrices/{igdbId}
// (server only). Like OpenCritic scores: the stored record is served while it's fresh, otherwise
// it's refreshed first, and when the store can't be read the stored record is returned.
import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import { makeUniversalSearch } from 'psn-api';
import { igdbQuery } from './igdb-client.js';
import { coverIcon, sendToUser, settingsOf, userRefs, type PushPayload } from './jobs.js';
import type { PricePoint, PsPriceRecord, TrackedGame } from './models.js';
import { QUEUE_HORIZON_MS } from './opencritic-match.js';
import {
  chooseEdition,
  hasPrice,
  isPriceRecord,
  isPriceStale,
  recordPrice,
  saleOf,
  type SaleOffers,
} from './ps-price-record.js';
import { psnAccessToken } from './psn.js';
import {
  addOnNameMatches,
  addOnsFromSearch,
  editionLabel,
  normaliseStoreName,
  parseConceptEditions,
  parseProductPage,
  storeIdsOf,
  type AddOnHit,
  type StoreEditions,
  type StorePrice,
} from './ps-store.js';

export { chooseEdition, isPriceRecord, isPriceStale, recordPrice };

const STORE_URL = 'https://store.playstation.com/en-gr';

const PS4 = 48;
const PS5 = 167;
/** IGDB `external_games` source for the PlayStation Store; its uid is the concept id. */
const PS_STORE_SOURCE = 36;

/** A refresh run stops starting new lookups after this long, to end inside the function's limit. */
const LOOKUP_BUDGET_MS = 60_000;

/** A check that failed is tried again after this long. */
const RETRY_AFTER_FAILURE_MS = 3_600_000;

/** Every store request gives up after this long. */
const FETCH_TIMEOUT_MS = 10_000;

const USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

type FoundBy = NonNullable<PsPriceRecord['foundBy']>;

const priceRef = (db: Firestore, igdbId: number) => db.collection('psPrices').doc(String(igdbId));

interface IgdbStoreGame {
  id: number;
  name: string;
  platforms?: number[];
  websites?: { url: string; type?: { type: string } }[];
  external_games?: { uid: string; external_game_source?: number }[];
  /** 1 DLC/add-on, 2 expansion, 13 pack (with a `parent_game`, these are sold as add-ons). */
  game_type?: number;
  parent_game?: IgdbStoreGame;
}

/** IGDB game types that are sold as add-ons of their `parent_game`. */
const ADD_ON_TYPES = [1, 2, 13];

/**
 * A store page's HTML; null when the store says there's no such page. Throws when the store
 * doesn't answer (a timeout, a network error, a 5xx or 429), so the last known price is kept.
 */
async function fetchPage(url: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(`PS Store unreachable: ${url}`, { cause: error });
  }
  if (res.ok) return res.text();
  if (res.status >= 500 || res.status === 429) {
    throw new Error(`PS Store answered ${res.status}: ${url}`);
  }
  return null;
}

/** The concept id of a US product page: it sits in a CTA's `conceptId` ActionParam. */
async function conceptOfProduct(productId: string): Promise<string | null> {
  const html = await fetchPage(`https://store.playstation.com/en-us/product/${productId}`);
  if (!html) return null;
  const found = /"name":"conceptId","value":"(\d+)"/.exec(html);
  return found ? found[1] : null;
}

/** An exact name match in PlayStation's own search (mobile games, which lists console titles too). */
async function conceptBySearch(
  name: string,
  token: () => Promise<{ accessToken: string }>,
): Promise<string | null> {
  const auth = { accessToken: (await token()).accessToken };
  // psn-api only types its social domain; the others work the same way.
  const response = await makeUniversalSearch(auth, name, 'MobileGames' as 'SocialAllAccounts');
  const wanted = normaliseStoreName(name);
  const seen: unknown[] = [];
  const walk = (value: unknown, depth: number): void => {
    if (!value || typeof value !== 'object' || depth > 6) return;
    seen.push(value);
    for (const child of Object.values(value)) walk(child, depth + 1);
  };
  walk(response.domainResponses, 0);
  for (const item of seen) {
    const found = item as { name?: unknown; conceptId?: unknown; id?: unknown };
    const concept = found.conceptId ?? undefined;
    if (
      typeof found.name === 'string' &&
      (typeof concept === 'string' || typeof concept === 'number') &&
      normaliseStoreName(found.name) === wanted
    ) {
      return String(concept);
    }
  }
  return null;
}

/** Finds the store concept for a game: IGDB's own link first, then its websites, then a search. */
export async function findConcept(
  game: Pick<IgdbStoreGame, 'name' | 'websites' | 'external_games'>,
  token: () => Promise<{ accessToken: string }>,
): Promise<{ conceptId: string; foundBy: FoundBy } | null> {
  const external = game.external_games?.find((e) => e.external_game_source === PS_STORE_SOURCE);
  if (external?.uid) return { conceptId: String(external.uid), foundBy: 'igdb' };

  const ids = (game.websites ?? []).map((w) => storeIdsOf(w.url));
  const concept = ids.find((i) => i && 'conceptId' in i);
  if (concept && 'conceptId' in concept)
    return { conceptId: concept.conceptId, foundBy: 'website' };
  const product = ids.find((i) => i && 'productId' in i);
  if (product && 'productId' in product) {
    const conceptId = await conceptOfProduct(product.productId);
    if (conceptId) return { conceptId, foundBy: 'product' };
  }
  const searched = await conceptBySearch(game.name, token);
  return searched ? { conceptId: searched, foundBy: 'search' } : null;
}

/**
 * PlayStation's add-on search (the same account and token as the game search). Throws when it
 * doesn't answer properly, so that is a failed check and never "no such add-on".
 */
async function searchAddOns(
  term: string,
  token: () => Promise<{ accessToken: string }>,
): Promise<AddOnHit[]> {
  const auth = { accessToken: (await token()).accessToken };
  // psn-api only types its social domain; the others work the same way.
  const reply = await makeUniversalSearch(auth, term, 'MobileAddOns' as 'SocialAllAccounts');
  if (!Array.isArray((reply as { domainResponses?: unknown } | null)?.domainResponses)) {
    throw new Error(`PSN add-on search for "${term}" gave no results list`);
  }
  return addOnsFromSearch(reply);
}

/**
 * The add-on's price from its Greek product page, only when the page is under `conceptId` (and,
 * with `mustBeAddOn`, is an add-on: IGDB's link could name a full-game edition of the main game).
 */
async function addOnPage(
  productId: string,
  conceptId: string,
  mustBeAddOn = false,
): Promise<StoreEditions | null> {
  const html = await fetchPage(`${STORE_URL}/product/${productId}`);
  const found = html ? parseProductPage(html, productId) : null;
  if (!found || found.conceptId !== conceptId) return null;
  if (mustBeAddOn && found.topCategory !== 'ADD_ON') return null;
  return found;
}

/** IGDB's own EU link to the add-on (`EP…` product ids; the US `UP…` ids don't work here). */
function igdbAddOnLink(game: IgdbStoreGame): string | null {
  for (const site of game.websites ?? []) {
    const ids = storeIdsOf(site.url);
    if (ids && 'productId' in ids && ids.productId.startsWith('EP')) return ids.productId;
  }
  return null;
}

/**
 * The add-on of `game` under the main game's `conceptId`: IGDB's link if it checks out, else the
 * add-on search for its name (and, when the name lacks the main game's, "<main> <name>" if that
 * first search found nothing). A hit must be under the same concept, named alike, and its product
 * page must be under that concept too.
 */
async function findAddOn(
  game: IgdbStoreGame,
  main: IgdbStoreGame,
  conceptId: string,
  token: () => Promise<{ accessToken: string }>,
): Promise<{ productId: string; found: StoreEditions } | null> {
  const linked = igdbAddOnLink(game);
  if (linked) {
    const found = await addOnPage(linked, conceptId, true);
    if (found) return { productId: linked, found };
  }
  const terms = [game.name];
  if (!normaliseStoreName(game.name).startsWith(normaliseStoreName(main.name))) {
    terms.push(`${main.name} ${game.name}`);
  }
  for (const term of terms) {
    for (const hit of await searchAddOns(term, token)) {
      if (hit.conceptId !== conceptId || !addOnNameMatches(hit.name, game.name, main.name))
        continue;
      const found = await addOnPage(hit.productId, conceptId);
      if (found) return { productId: hit.productId, found };
    }
  }
  return null;
}

export interface PriceLookup {
  /** False when the game isn't on PS4 or PS5 (nothing was looked up). */
  supported: boolean;
  conceptId: string | null;
  foundBy: PsPriceRecord['foundBy'];
  editions: StoreEditions | null;
  /** The add-on's product id when a DLC's add-on was found; null otherwise. */
  addOnId: string | null;
  /** The main game's IGDB id when the game took the add-on path; null for games. */
  addOnOf: number | null;
}

/**
 * The concept and the current price of a game, without touching Firestore. `knownConcept` (from
 * a stored record) skips the concept search, and its `addOnId` the add-on search. A DLC (IGDB
 * game with a parent and type 1, 2 or 13) is priced from its add-on's product page under the main
 * game's concept. Throws when IGDB, PlayStation's search or the store can't be reached.
 */
export async function lookUpPrice(
  igdbId: number,
  knownConcept: {
    conceptId: string;
    foundBy: PsPriceRecord['foundBy'];
    addOnId: string | null;
    /** The main game's IGDB id when the record took the add-on path; null for a game. */
    addOnOf: number | null;
  } | null,
  token: () => Promise<{ accessToken: string }>,
): Promise<PriceLookup> {
  const parent =
    'parent_game.name, parent_game.platforms, parent_game.websites.url, parent_game.external_games.uid, parent_game.external_games.external_game_source';
  const [game] = await igdbQuery<IgdbStoreGame[]>(
    'games',
    `fields name, game_type, platforms, websites.url, websites.type.type, external_games.uid, external_games.external_game_source, ${parent}; where id = ${igdbId}; limit 1;`,
  );
  const none = { conceptId: null, foundBy: null, editions: null, addOnId: null, addOnOf: null };
  if (!game || !game.platforms?.some((p) => p === PS4 || p === PS5)) {
    return { supported: false, ...none };
  }

  const main =
    game.parent_game && ADD_ON_TYPES.includes(game.game_type ?? 0) ? game.parent_game : null;
  // A stored concept is only good for the same kind of game: IGDB may since have re-typed it, or
  // given a DLC another main game, and the stored concept would then be the wrong one.
  const known = knownConcept && knownConcept.addOnOf === (main?.id ?? null) ? knownConcept : null;
  const found = known ?? (await findConcept(main ?? game, token));
  if (!main) {
    if (!found) return { supported: true, ...none };
    const html = await fetchPage(`${STORE_URL}/concept/${found.conceptId}`);
    return {
      supported: true,
      conceptId: found.conceptId,
      foundBy: found.foundBy,
      editions: html ? parseConceptEditions(html, game.name, found.conceptId) : null,
      addOnId: null,
      addOnOf: null,
    };
  }

  if (!found) return { supported: true, ...none, addOnOf: main.id };
  // The stored add-on's page first; when it's gone (404, or no longer under the concept) the
  // add-on is searched for again, and nothing found means "not found" rather than a dead link.
  const stillThere = known?.addOnId ? await addOnPage(known.addOnId, found.conceptId) : null;
  const addOn =
    known?.addOnId && stillThere
      ? { productId: known.addOnId, found: stillThere }
      : await findAddOn(game, main, found.conceptId, token);
  return {
    supported: true,
    conceptId: found.conceptId,
    foundBy: found.foundBy,
    editions: addOn?.found ?? null,
    addOnId: addOn?.productId ?? null,
    addOnOf: main.id,
  };
}

/** Looks the game up again and saves the record. Throws when IGDB or the store doesn't answer. */
export async function refreshPrice(
  db: Firestore,
  igdbId: number,
  stored: PsPriceRecord | null,
  now: number,
): Promise<PsPriceRecord> {
  const known = stored?.conceptId
    ? {
        conceptId: stored.conceptId,
        foundBy: stored.foundBy,
        addOnId: stored.addOnId,
        addOnOf: stored.addOnOf,
      }
    : null;
  const looked = await lookUpPrice(igdbId, known, () => psnAccessToken(db, now));
  const record = recordPrice(
    stored,
    igdbId,
    looked.editions,
    looked.conceptId,
    looked.foundBy,
    now,
    looked.addOnId,
    looked.addOnOf,
  );
  // A concept or add-on search that came up empty counts as a lookup, so it isn't repeated for 7
  // days. Likewise a game IGDB has re-typed, and an add-on that has left the store.
  if (
    !known ||
    looked.addOnOf !== known.addOnOf ||
    (looked.addOnOf !== null && (!known.addOnId || looked.addOnId !== known.addOnId))
  ) {
    record.lookedUpAt = now;
  }
  await priceRef(db, igdbId).set(record);
  return record;
}

/**
 * The games on sale now among `games` (each with your edition pick), by IGDB id, from the stored
 * records only: it never asks the store (the hourly refresh keeps every library game's price).
 */
export async function storedSales(
  db: Firestore,
  games: readonly { id: number; edition?: string | null }[],
  now = Date.now(),
  plus?: boolean,
): Promise<Record<string, SaleOffers>> {
  const sales: Record<string, SaleOffers> = {};
  const pick = new Map(games.map((g) => [g.id, g.edition ?? null]));
  const refs = [...pick.keys()].map((id) => priceRef(db, id));
  for (let i = 0; i < refs.length; i += 300) {
    for (const snap of await db.getAll(...refs.slice(i, i + 300))) {
      const data = snap.exists ? snap.data() : null;
      if (!isPriceRecord(data)) continue;
      const sale = saleOf(data, pick.get(Number(snap.id)), now, plus);
      if (sale) sales[snap.id] = sale;
    }
  }
  return sales;
}

const DAY_MS = 24 * 3_600_000;
/**
 * When the store's day began: the Wishlist's sale check asks for each price once a day. The PS
 * Store ends its sales at 23:59 UTC (01:59 in Greece, 02:59 in summer), so that's when the day turns.
 */
const storeDayStart = (now: number) => now - (now % DAY_MS);
/** Store checks a sale check runs at once: each starts with an IGDB query (4 a second allowed). */
const CHECK_AT_ONCE = 3;
/** A sale check starts no new store check after this long, and answers from what's stored. */
const CHECK_BUDGET_MS = 20_000;

/**
 * Like `storedSales`, but first asks the store again for each game whose price wasn't checked yet
 * today, by this or anything else (a few at once, none started after 20 seconds). A check that
 * fails keeps the stored record, not tried again for an hour; a game with nothing stored is then
 * left out. A game known not to be on sale is null; one with no price at all (never found, or a
 * store page that couldn't be read) is left out, so the cart doesn't drop it over a glitch.
 */
export async function checkedSales(
  db: Firestore,
  games: readonly { id: number; edition?: string | null }[],
  now = Date.now(),
  {
    refresh = refreshPrice,
    clock = Date.now,
    plus,
  }: { refresh?: typeof refreshPrice; clock?: () => number; plus?: boolean } = {},
): Promise<Record<string, SaleOffers | null>> {
  const startedAt = clock();
  const pick = new Map(games.map((g) => [g.id, g.edition ?? null]));
  const ids = [...pick.keys()];
  const records = new Map<number, PsPriceRecord | null>();
  if (ids.length) {
    for (const snap of await db.getAll(...ids.map((id) => priceRef(db, id)))) {
      const data = snap.exists ? snap.data() : null;
      records.set(Number(snap.id), isPriceRecord(data) ? data : null);
    }
  }
  const due = ids.filter((id) => {
    const stored = records.get(id) ?? null;
    return !stored || isPriceStale(stored, now, storeDayStart(now));
  });
  let next = 0;
  const worker = async () => {
    while (next < due.length && clock() - startedAt < CHECK_BUDGET_MS) {
      const id = due[next++];
      const stored = records.get(id) ?? null;
      try {
        records.set(id, await refresh(db, id, stored, now));
      } catch (error) {
        console.error(`PS price check for ${id} failed`, error);
        if (!stored) continue;
        const retried = { ...stored, retryAt: now + RETRY_AFTER_FAILURE_MS };
        records.set(id, retried);
        await priceRef(db, id)
          .set(retried)
          .catch((saveError: unknown) => console.error(saveError));
      }
    }
  };
  await Promise.all(Array.from({ length: CHECK_AT_ONCE }, worker));

  const sales: Record<string, SaleOffers | null> = {};
  for (const [id, record] of records) {
    if (record && hasPrice(record)) sales[id] = saleOf(record, pick.get(id), now, plus);
  }
  return sales;
}

/**
 * The stored record, refreshed first when it's due. When the refresh fails the stored one is
 * returned as it was (logged), with `retryAt` an hour on so a broken lookup isn't retried on every
 * request. With nothing stored the error is thrown and nothing is saved, so the next visit tries
 * again and the caller can tell a failure from "not sold".
 */
export async function psPriceFor(
  db: Firestore,
  igdbId: number,
  now = Date.now(),
): Promise<PsPriceRecord | null> {
  const snap = await priceRef(db, igdbId).get();
  const data = snap.exists ? snap.data() : null;
  // A record without the per-edition shape (old local testing) counts as missing.
  const stored = isPriceRecord(data) ? data : null;
  if (stored && !isPriceStale(stored, now)) return stored;
  try {
    return await refreshPrice(db, igdbId, stored, now);
  } catch (error) {
    console.error(error);
    if (!stored) throw error;
    const retried = { ...stored, retryAt: now + RETRY_AFTER_FAILURE_MS };
    await priceRef(db, igdbId)
      .set(retried)
      .catch((saveError: unknown) => console.error(saveError));
    return retried;
  }
}

/**
 * What a person pays at a price point: members (and accounts not known to lack PS Plus) the lower
 * of the two prices, non-members only what everyone pays. Null when it isn't for sale.
 */
export function payable(point: PricePoint, plus: boolean | undefined): number | null {
  if (plus === false) return point.final;
  if (point.final === null) return point.plusFinal;
  return point.plusFinal === null ? point.final : Math.min(point.final, point.plusFinal);
}

const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`;

/** The push for a price drop, naming what that person pays; null when there's no price. */
export function priceDropNotice(
  game: Pick<TrackedGame, 'igdbId' | 'name' | 'coverId'>,
  current: StorePrice,
  plus: boolean | undefined,
  editionName?: string | null,
): PushPayload | null {
  const everyone = current.price;
  const member = plus !== false && current.plusPrice;
  const offer = member && (!everyone || member.final < everyone.final) ? member : everyone;
  if (!offer) return null;
  const discount = offer.discount ? ` (${offer.discount})` : '';
  return {
    title: `${game.name} is cheaper`,
    body: `${editionName ? `${editionName}: ` : ''}${euros(offer.final)}${discount}${offer === member ? ' with PS Plus' : ''}`,
    url: `/game/${game.igdbId}`,
    tag: `price-${game.igdbId}`,
    icon: coverIcon(game.coverId),
  };
}

type Send = (userRef: DocumentReference, payload: PushPayload) => Promise<number>;

/**
 * Sends the price drops not yet alerted: each record with `alertPending` set is checked against
 * every user's Wishlist copy (never a pre-order, never when `priceAlerts` is off), comparing only
 * the edition that person follows (their pick if it has a price, else the default). The record's
 * alerts are cleared first, so a change alerts at most once (a crash can lose an alert, never
 * repeat one). A Plus-only drop reaches only accounts known to have PS Plus.
 */
export async function runPriceAlerts(db: Firestore, _now = Date.now(), send: Send = sendToUser) {
  const pending = await db.collection('psPrices').where('alertPending', '==', true).get();
  if (!pending.docs.length) return { pending: 0, sent: 0 };
  const users = await Promise.all(
    (await userRefs(db)).map(async (ref) => ({ ref, settings: await settingsOf(ref) })),
  );
  let sent = 0;
  for (const doc of pending.docs) {
    const data = doc.data();
    if (!isPriceRecord(data)) {
      console.error(`Price alerts for ${doc.id} skipped: not a per-edition record`);
      continue;
    }
    const record = data;
    // Cleared before sending: a crash can lose an alert but never repeat one. The precondition
    // makes a game-page refresh that rewrote the record meanwhile win; it is left for next run.
    try {
      const cleared = Object.fromEntries(
        Object.entries(record.editions).map(([id, e]) => [id, { ...e, alertFrom: null }]),
      );
      await doc.ref.update(
        { editions: cleared, alertPending: false },
        { lastUpdateTime: doc.updateTime },
      );
    } catch (error) {
      console.error(`Price alerts for ${record.igdbId} skipped`, error);
      continue;
    }
    const inOrder = record.order.map((id) => record.editions[id]).filter(Boolean);
    for (const { ref, settings } of users) {
      try {
        if (settings.priceAlerts === false) continue;
        const snap = await ref.collection('games').doc(String(record.igdbId)).get();
        const game = snap.exists ? (snap.data() as TrackedGame) : null;
        if (!game || game.status !== 'wishlist' || game.preordered) continue;
        // This person's edition: their pick if it has a price, else the default.
        const edition = chooseEdition(inOrder, record.defaultProductId, game.psEdition);
        const alertFrom = edition?.alertFrom;
        const current = edition?.current;
        const latest = edition?.history[0];
        if (!edition || !alertFrom || !current || !latest) continue;
        // Unknown counts as not a member here: only what everyone pays can alert them.
        const member = settings.psn?.plus === true;
        const before = payable(alertFrom, member);
        const after = payable(latest, member);
        if (before === null || after === null || after >= before) continue;
        const named =
          edition.productId === record.defaultProductId ? null : editionLabel(current, game.name);
        const notice = priceDropNotice(game, current, member, named);
        if (notice) sent += await send(ref, notice);
      } catch (error) {
        console.error(`Price alert for ${record.igdbId} to ${ref.id} failed`, error);
      }
    }
  }
  return { pending: pending.docs.length, sent };
}

/** meta/psPriceQueue: the games whose price is looked at, built daily. */
export interface PsPriceQueue {
  builtAt: number;
  ids: number[];
}

const queueRef = (db: Firestore) => db.collection('meta').doc('psPriceQueue');

/** Every PS4 or PS5 game in any library (one read per library game): the daily job's cost. */
async function rebuildPriceQueue(db: Firestore, now: number): Promise<PsPriceQueue> {
  const ids = new Set<number>();
  for (const user of await db.collection('users').listDocuments()) {
    for (const doc of (await user.collection('games').get()).docs) {
      const platforms = (doc.data() as { platforms?: number[] }).platforms ?? [];
      if (platforms.some((p) => p === PS4 || p === PS5)) ids.add(Number(doc.id));
    }
  }
  const queue = { builtAt: now, ids: [...ids] };
  await queueRef(db).set(queue);
  return queue;
}

/**
 * Looks at the price of each queued game that's due (at most `maxFetches` store lookups), keeping
 * a game on the queue when its lookup fails. The daily job (`rebuild`) builds the queue by reading
 * every library; the hourly runs read only the queue and the records they're about to update.
 */
export async function runPsPriceRefresh(
  db: Firestore,
  now = Date.now(),
  maxFetches = 40,
  {
    rebuild = false,
    refresh = refreshPrice,
    clock = Date.now,
  }: { rebuild?: boolean; refresh?: typeof refreshPrice; clock?: () => number } = {},
) {
  const startedAt = clock();
  let queue: PsPriceQueue | null = null;
  if (!rebuild) {
    const snap = await queueRef(db).get();
    queue = snap.exists ? (snap.data() as PsPriceQueue) : null;
  }
  let built = false;
  if (!queue || now - queue.builtAt > QUEUE_HORIZON_MS) {
    queue = await rebuildPriceQueue(db, now);
    built = true;
  }

  let refreshed = 0;
  let failed = 0;
  /** Off the queue: refreshed, or no longer due (opened on its game page meanwhile). */
  const done = new Set<number>();
  for (const id of queue.ids) {
    const snap = await priceRef(db, id).get();
    const data = snap.exists ? snap.data() : null;
    const stored = isPriceRecord(data) ? data : null;
    if (stored && !isPriceStale(stored, now)) {
      done.add(id);
      continue;
    }
    // No new lookup once the time budget is spent; what's left waits for the next run.
    if (refreshed + failed >= maxFetches || clock() - startedAt >= LOOKUP_BUDGET_MS) continue;
    try {
      await refresh(db, id, stored, now);
      done.add(id);
      refreshed++;
    } catch (error) {
      // Stays on the queue, to be tried again next hour.
      console.error(`PS price refresh for ${id} failed`, error);
      failed++;
    }
  }
  const left = queue.ids.filter((id) => !done.has(id));
  if (done.size) await queueRef(db).set({ builtAt: queue.builtAt, ids: left });
  return { built, refreshed, failed, waiting: left.length };
}
