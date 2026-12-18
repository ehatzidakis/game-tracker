/**
 * Reads a game's price out of a PlayStation Store concept page. The page
 * embeds its data as an Apollo cache spread over many JSON script blobs; this
 * module merges them and picks the edition and its prices. Pure: no network.
 */

export interface StoreOffer {
  base: number;
  final: number;
  discount: string | null;
  endsAt: number | null;
}

export interface StorePrice {
  conceptId: string;
  productId: string;
  /** The product's name, as the store writes it. */
  edition: string;
  /** The store's own edition name ("Deluxe Edition"), when it gives one. */
  editionName?: string;
  free: boolean;
  /** What everyone pays (ADD_TO_CART, APPLICABLE). */
  price: StoreOffer | null;
  /** The PS Plus price, only when lower than `price.final`. */
  plusPrice: StoreOffer | null;
  /** From `history.launchPrice`. */
  launch: { price: number; at: number } | null;
  /** From `history.lowestRecentPrice`, in cents. */
  lowest30: number | null;
}

interface Ref {
  __ref: string;
}
interface StorePriceBlock {
  basePriceValue?: number;
  discountedValue?: number;
  currencyCode?: string;
  displayDiscountText?: string | null;
  serviceBranding?: string[];
  endTime?: string | null;
  applicability?: string;
  isFree?: boolean;
  isTiedToSubscription?: boolean;
  history?: {
    launchPrice?: { price?: string; startDate?: string } | null;
    lowestRecentPrice?: string | null;
  } | null;
}
interface Entry {
  id?: string;
  name?: string;
  /** A product's kind: ADD_ON for DLC, else a full game or similar. */
  topCategory?: string;
  /** A product's edition as the store's own picker names it; the name can be blank. */
  edition?: { name?: string | null } | null;
  defaultProduct?: Ref;
  concept?: Ref;
  products?: Ref[];
  webctas?: unknown[];
  price?: StorePriceBlock | null;
}
type Cache = Record<string, Entry>;

/** A name with platform tags, trademark signs, case and punctuation removed. */
export function normaliseStoreName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/\b(ps4|ps5|playstation ?[45])\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** "€69.99" gives 6999; it also finds the amount inside a sentence. */
export function moneyToCents(text: string): number | null {
  const found = /€\s*(\d[\d,]*(?:\.\d+)?)/.exec(text);
  if (!found) return null;
  const euros = Number(found[1].replace(/,/g, ''));
  return Number.isFinite(euros) ? Math.round(euros * 100) : null;
}

export function storeIdsOf(url: string): { conceptId: string } | { productId: string } | null {
  const found = /^https?:\/\/store\.playstation\.com\/[^/]+\/(concept|product)\/([^/?#]+)/.exec(
    url,
  );
  if (!found) return null;
  return found[1] === 'concept' ? { conceptId: found[2] } : { productId: found[2] };
}

/** Every embedded JSON blob's Apollo cache, merged key by key. */
function mergedCache(html: string): Cache {
  const cache: Cache = {};
  for (const blob of html.matchAll(
    /<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    let parsed: { cache?: Cache } | null;
    try {
      parsed = JSON.parse(blob[1]) as { cache?: Cache } | null;
    } catch {
      continue;
    }
    if (!parsed?.cache || typeof parsed.cache !== 'object') continue;
    for (const [key, entry] of Object.entries(parsed.cache)) {
      if (entry && typeof entry === 'object') cache[key] = { ...cache[key], ...entry };
    }
  }
  return cache;
}

function refOf(value: unknown): string | null {
  const ref = (value as Ref | null | undefined)?.__ref;
  return typeof ref === 'string' ? ref : null;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** A sale as "-40%", from the full and the sale price; null when nothing is off. */
export function percentOff(base: number, final: number): string | null {
  const off = base > 0 ? Math.round((1 - final / base) * 100) : 0;
  return off > 0 ? `-${off}%` : null;
}

function offerOf(block: StorePriceBlock): StoreOffer | null {
  // The amounts are shown as euros, so any other currency is no price.
  if (block.currencyCode !== 'EUR') return null;
  if (!isNumber(block.basePriceValue) || !isNumber(block.discountedValue)) return null;
  const ends = Number(block.endTime);
  return {
    base: block.basePriceValue,
    final: block.discountedValue,
    // The store sometimes leaves its label empty during a sale, so work it out then.
    discount:
      block.discountedValue < block.basePriceValue
        ? block.displayDiscountText || percentOff(block.basePriceValue, block.discountedValue)
        : null,
    endsAt: block.endTime && Number.isFinite(ends) ? ends : null,
  };
}

/** The product id inside a GameCTA key ("GameCTA:TYPE:ACTION:{productId}-E005:REWARD"). */
function skuProductOf(key: string): string | null {
  const sku = key.split(':')[3];
  return sku ? sku.replace(/-E\d+$/, '') : null;
}

/** The priced CTAs of a product. Its own `webctas` can be inline copies without a price, so the cache is searched by id too. */
function pricesOf(cache: Cache, productId: string, product: Entry): StorePriceBlock[] {
  const keys = new Set<string>();
  for (const cta of product.webctas ?? []) {
    const ref = refOf(cta);
    if (ref) keys.add(ref);
  }
  for (const key of Object.keys(cache)) {
    if (key.startsWith('GameCTA:') && skuProductOf(key) === productId) keys.add(key);
  }
  const blocks: StorePriceBlock[] = [];
  for (const key of keys) {
    const price = cache[key]?.price;
    if (price && typeof price === 'object') blocks.push(price);
  }
  return blocks;
}

export interface StoreEditions {
  conceptId: string;
  /** Named like the game, else the store's default product if priced, else the first priced. */
  defaultProductId: string;
  /** Every product of the concept with a price or free, in the store's order. */
  editions: StorePrice[];
}

/** One product's prices and history; null when it has no price and isn't free. */
function editionOf(
  cache: Cache,
  conceptId: string,
  productKey: string,
  product: Entry,
): StorePrice | null {
  const productId = productKey.slice('Product:'.length);
  const blocks = pricesOf(cache, productId, product);
  const lowest = (found: StorePriceBlock[]): StorePriceBlock | undefined =>
    found.sort((x, y) => (x.discountedValue ?? 0) - (y.discountedValue ?? 0))[0];
  const priced = blocks.filter((block) => offerOf(block) !== null);
  const everyone = lowest(priced.filter((block) => block.applicability === 'APPLICABLE'));
  const plus = lowest(
    priced.filter(
      (block) =>
        block.applicability === 'UPSELL' &&
        block.serviceBranding?.includes('PS_PLUS') &&
        !block.isFree &&
        !block.isTiedToSubscription &&
        (block.discountedValue ?? 0) > 0,
    ),
  );
  const free = everyone?.isFree === true;
  const price = free || !everyone ? null : offerOf(everyone);
  const plusOffer = plus ? offerOf(plus) : null;
  const plusPrice = plusOffer && (!price || plusOffer.final < price.final) ? plusOffer : null;
  if (!free && !price && !plusPrice) return null;

  const history = [plus, everyone].find((block) => block?.history)?.history;
  const launchPrice = history?.launchPrice;
  const launchCents = launchPrice?.price ? moneyToCents(launchPrice.price) : null;
  const launchAt = launchPrice?.startDate ? Date.parse(launchPrice.startDate) : NaN;
  const editionName = product.edition?.name?.trim();
  return {
    conceptId,
    productId,
    edition: product.name ?? '',
    ...(editionName ? { editionName } : {}),
    free,
    price,
    plusPrice,
    launch:
      launchCents !== null && Number.isFinite(launchAt)
        ? { price: launchCents, at: launchAt }
        : null,
    lowest30: history?.lowestRecentPrice ? moneyToCents(history.lowestRecentPrice) : null,
  };
}

/**
 * Every priced edition of the concept `conceptId` on its page, with the default one; nothing when
 * the page doesn't hold that concept or no edition has a price (better no price than another
 * game's).
 */
export function parseConceptEditions(
  html: string,
  gameName: string,
  conceptId: string,
): StoreEditions | null {
  const cache = mergedCache(html);
  const concept = cache[`Concept:${conceptId}`];
  if (!concept?.defaultProduct) return null;
  const defaultKey = refOf(concept.defaultProduct);
  if (!defaultKey || !cache[defaultKey]) return null;

  const keys = (concept.products ?? [])
    .map(refOf)
    .filter((key): key is string => !!key && !!cache[key]);
  if (!keys.includes(defaultKey)) keys.push(defaultKey);

  const editions: StorePrice[] = [];
  for (const key of new Set(keys)) {
    const edition = editionOf(cache, conceptId, key, cache[key]);
    if (edition) editions.push(edition);
  }
  if (!editions.length) return null;

  const wanted = normaliseStoreName(gameName);
  const isDefault = (e: StorePrice) => `Product:${e.productId}` === defaultKey;
  // Several editions can carry the game's own name (Lords of the Fallen II): the store's main one.
  const named = editions.filter((e) => normaliseStoreName(e.edition) === wanted);
  const chosen = named.find(isDefault) ?? named[0] ?? editions.find(isDefault) ?? editions[0];
  return { conceptId, defaultProductId: chosen.productId, editions };
}

/** Trailing platform tags: "(PS4™ & PS5™)", "(PlayStation®5)", "PS4 & PS5", "PS5". */
const PLATFORM_TAG =
  /(?:\s*\(\s*(?:PS[45]|PlayStation)[^)]*\)|\s+PS[45][™®]?(?:\s*(?:&|and)\s*PS[45][™®]?)?)\s*$/i;

/**
 * An edition's name as a row label: platform tags dropped, and the game's own name too when the
 * rest still reads as a name (starts with an uppercase letter or a digit).
 */
export function shortEditionName(edition: string, gameName: string): string {
  let name = edition.trim();
  for (
    let next = name.replace(PLATFORM_TAG, '');
    next !== name;
    next = name.replace(PLATFORM_TAG, '')
  ) {
    name = next.trim();
  }
  const game = gameName.trim();
  if (!game || name.length <= game.length || !name.toLowerCase().startsWith(game.toLowerCase())) {
    return name;
  }
  const rest = name.slice(game.length);
  if (/[\p{L}\p{N}]/u.test(rest[0])) return name;
  const left = rest.replace(/^[\s:\-\u2013\u2014]+/, '');
  return /^[\p{Lu}\p{N}]/u.test(left) ? left : name;
}

/**
 * An edition's row label: its short name (shortEditionName), or the store's own edition name
 * ("Deluxe Edition") when the short name is just the game's, as when a publisher titles every
 * edition with the game's name.
 */
export function editionLabel(
  price: Pick<StorePrice, 'edition' | 'editionName'>,
  gameName: string,
): string {
  const short = shortEditionName(price.edition, gameName);
  return price.editionName && normaliseStoreName(short) === normaliseStoreName(gameName)
    ? price.editionName
    : short;
}

/** One product's price as a one-edition StoreEditions, under the concept its page names. */
export function parseProductPage(
  html: string,
  productId: string,
): (StoreEditions & { topCategory: string | null }) | null {
  const cache = mergedCache(html);
  const productKey = `Product:${productId}`;
  const product = cache[productKey];
  if (!product) return null;

  const conceptKeys = Object.keys(cache).filter((key) => key.startsWith('Concept:'));
  const ownConcept = refOf(product.concept);
  const conceptKey =
    (ownConcept && cache[ownConcept] ? ownConcept : null) ??
    conceptKeys.find((key) => {
      const concept = cache[key];
      return (
        refOf(concept.defaultProduct) === productKey ||
        (concept.products ?? []).some((ref) => refOf(ref) === productKey)
      );
    }) ??
    (conceptKeys.length === 1 ? conceptKeys[0] : null);
  if (!conceptKey) return null;

  const conceptId = conceptKey.slice('Concept:'.length);
  const edition = editionOf(cache, conceptId, productKey, product);
  return edition
    ? {
        conceptId,
        defaultProductId: productId,
        editions: [edition],
        topCategory: product.topCategory ?? null,
      }
    : null;
}

export interface AddOnHit {
  productId: string;
  conceptId: string;
  name: string;
}

/** The MobileAddOns search reply's results, in order; `nameEn` when present, else `name`. */
export function addOnsFromSearch(reply: unknown): AddOnHit[] {
  const domains = (reply as { domainResponses?: unknown } | null)?.domainResponses;
  if (!Array.isArray(domains)) return [];
  const hits: AddOnHit[] = [];
  for (const domain of domains) {
    const results = (domain as { results?: unknown } | null)?.results;
    if (!Array.isArray(results)) continue;
    for (const result of results) {
      const meta = (result as { conceptProductMetadata?: Record<string, unknown> } | null)
        ?.conceptProductMetadata;
      const productId = meta?.['id'];
      const conceptId = meta?.['conceptId'];
      const name = meta?.['nameEn'] || meta?.['name'];
      if (
        typeof productId !== 'string' ||
        (typeof conceptId !== 'number' && typeof conceptId !== 'string') ||
        typeof name !== 'string'
      ) {
        continue;
      }
      hits.push({ productId, conceptId: String(conceptId), name });
    }
  }
  return hits;
}

/** `name` without the leading `main` (and the space after it), when something is left. */
function withoutMain(name: string, main: string): string {
  return main && name.startsWith(`${main} `) ? name.slice(main.length + 1).trim() : name;
}

/** Equal after normalising, or equal after also dropping the main game's name from the front of either. */
export function addOnNameMatches(storeName: string, dlcName: string, mainName: string): boolean {
  const store = normaliseStoreName(storeName);
  const dlc = normaliseStoreName(dlcName);
  if (!store || !dlc) return false;
  const main = normaliseStoreName(mainName);
  return store === dlc || withoutMain(store, main) === withoutMain(dlc, main);
}
