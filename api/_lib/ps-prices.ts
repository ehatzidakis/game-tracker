// A game's Greek PS Store price and how it has changed, shared by everyone in psPrices/{igdbId}
// (server only). Like OpenCritic scores: the stored record is served while it's fresh, otherwise
// it's refreshed first, and when the store can't be read the stored record is returned.
import type { Firestore } from 'firebase-admin/firestore';
import { makeUniversalSearch } from 'psn-api';
import { igdbQuery } from './igdb-client.js';
import type { PsPriceRecord } from './models.js';
import { isPriceStale, recordPrice } from './ps-price-record.js';
import { psnAccessToken } from './psn.js';
import { normaliseStoreName, parseConceptPage, storeIdsOf, type StorePrice } from './ps-store.js';

export { isPriceStale, recordPrice };

const PS4 = 48;
const PS5 = 167;
/** IGDB `external_games` source for the PlayStation Store; its uid is the concept id. */
const PS_STORE_SOURCE = 36;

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
}

async function fetchPage(url: string): Promise<string | null> {
  // A store that hangs or fails reads like a page we couldn't read.
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return res.ok ? await res.text() : null;
  } catch (error) {
    console.error(error);
    return null;
  }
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
  game: IgdbStoreGame,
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

export interface PriceLookup {
  /** False when the game isn't on PS4 or PS5 (nothing was looked up). */
  supported: boolean;
  conceptId: string | null;
  foundBy: PsPriceRecord['foundBy'];
  price: StorePrice | null;
}

/**
 * The concept and the current price of a game, without touching Firestore. `knownConcept` (from
 * a stored record) skips the concept search. Throws when IGDB or the store can't be reached.
 */
export async function lookUpPrice(
  igdbId: number,
  knownConcept: { conceptId: string; foundBy: PsPriceRecord['foundBy'] } | null,
  token: () => Promise<{ accessToken: string }>,
): Promise<PriceLookup> {
  const [game] = await igdbQuery<IgdbStoreGame[]>(
    'games',
    `fields name, platforms, websites.url, websites.type.type, external_games.uid, external_games.external_game_source; where id = ${igdbId}; limit 1;`,
  );
  if (!game || !game.platforms?.some((p) => p === PS4 || p === PS5)) {
    return { supported: false, conceptId: null, foundBy: null, price: null };
  }
  const found = knownConcept ?? (await findConcept(game, token));
  if (!found) return { supported: true, conceptId: null, foundBy: null, price: null };
  const html = await fetchPage(`https://store.playstation.com/en-gr/concept/${found.conceptId}`);
  return {
    supported: true,
    conceptId: found.conceptId,
    foundBy: found.foundBy,
    price: html ? parseConceptPage(html, game.name) : null,
  };
}

/** Looks the game up again and saves the record. Throws on a network or IGDB error. */
export async function refreshPrice(
  db: Firestore,
  igdbId: number,
  stored: PsPriceRecord | null,
  now: number,
): Promise<PsPriceRecord> {
  const known = stored?.conceptId ? { conceptId: stored.conceptId, foundBy: stored.foundBy } : null;
  const looked = await lookUpPrice(igdbId, known, () => psnAccessToken(db, now));
  const record = recordPrice(stored, igdbId, looked.price, looked.conceptId, looked.foundBy, now);
  // A concept search that came up empty counts as a lookup, so it isn't repeated for 7 days.
  if (!known) record.lookedUpAt = now;
  await priceRef(db, igdbId).set(record);
  return record;
}

/**
 * The stored record, refreshed first when it's due. When the refresh fails the stored one is
 * returned (logged), marked as checked now so a broken lookup isn't retried on every request.
 * With nothing stored the error is thrown, so the caller can tell a failure from "not sold".
 */
export async function psPriceFor(
  db: Firestore,
  igdbId: number,
  now = Date.now(),
): Promise<PsPriceRecord | null> {
  const snap = await priceRef(db, igdbId).get();
  const stored = snap.exists ? (snap.data() as PsPriceRecord) : null;
  if (stored && !isPriceStale(stored, now)) return stored;
  try {
    return await refreshPrice(db, igdbId, stored, now);
  } catch (error) {
    console.error(error);
    if (!stored) throw error;
    const retried = {
      ...stored,
      checkedAt: now,
      lookedUpAt: stored.conceptId ? stored.lookedUpAt : now,
    };
    await priceRef(db, igdbId)
      .set(retried)
      .catch((saveError: unknown) => console.error(saveError));
    return retried;
  }
}
