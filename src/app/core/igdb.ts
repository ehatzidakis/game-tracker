import { inject, Injectable } from '@angular/core';
import { CONSOLE_PRICES } from './console-prices';
import { AuthService } from './auth.service';

import { PLATFORMS } from '../../../api/_lib/platforms.js';
import { EVENT_FIELDS, type IgdbEvent } from '../../../api/_lib/igdb-events.js';
import { SYNC_FIELDS, type IgdbSyncGame } from '../../../api/_lib/igdb-sync.js';

export { PLATFORMS, type PlatformKey } from '../../../api/_lib/platforms.js';

export interface GameSearchResult {
  id: number;
  name: string;
  coverId: string | null;
  year: number | null;
  /** First release, "YYYY-MM-DD", or null when there's no date yet. */
  releaseDate: string | null;
  /** True if there's no release date yet or it's in the future. */
  upcoming: boolean;
  /** Our platforms first (PS5, Xbox, PC, Switch 2), then up to two others. */
  platforms: string[];
  /** For DLC and expansions: the main game. */
  dlcOf: { id: number; name: string } | null;
}

export interface IgdbGame {
  id: number;
  name: string;
  cover?: { image_id: string };
  first_release_date?: number;
  platforms?: { id: number; abbreviation?: string; name: string }[];
  /** How many people follow it on IGDB before release. */
  hypes?: number;
  total_rating_count?: number;
  /** "GTA 6" for Grand Theft Auto VI. */
  alternative_names?: { name: string }[];
  /** 6 = cancelled. */
  game_status?: number;
  /** 1 = DLC, 2 = expansion (see DLC_GAME_TYPES). */
  game_type?: number;
  /** The main game, for DLC and expansions. */
  parent_game?: { id: number; name: string; hypes?: number; total_rating_count?: number };
}

const CANCELLED = 6;
/** Ratings plus followers on IGDB. Sons of Sparta has 15, Astro Bot 218, most fan games under 5. */
const WELL_KNOWN = 10;

/** IGDB game types for DLC and expansions, which live inside their main game. */
export const DLC_GAME_TYPES = [1, 2];

// Main games, DLC, expansions, standalone expansions, remakes, remasters, expanded games and
// ports. Leaves out bundles, mods, episodes and updates.
const SEARCHABLE_GAME_TYPES = '(0,1,2,4,8,9,10,11)';
const SEARCH_FIELDS =
  'fields name, alternative_names.name, cover.image_id, first_release_date, platforms.abbreviation, platforms.name, hypes, total_rating_count, game_status, game_type, parent_game.name, parent_game.hypes, parent_game.total_rating_count;';
const SEARCH_FILTER = `version_parent = null & game_type = ${SEARCHABLE_GAME_TYPES}`;
/** Search lists 30 of a kind at a time ("Show 30 more"). */
export const SEARCH_PAGE = 30;
// Fetch more than we show: the ranking below pulls well-known games up from further down.
const FETCH_LIMIT = 50;

function escapeTerm(term: string): string {
  return term.trim().slice(0, 100).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** IGDB's text search: forgiving (typos, accents), but often misses brand-new games. */
export function buildSearchQuery(term: string, offset = 0): string {
  return [
    `search "${escapeTerm(term)}";`,
    SEARCH_FIELDS,
    `where ${SEARCH_FILTER};`,
    `limit ${FETCH_LIMIT};`,
    offsetClause(offset),
  ]
    .filter(Boolean)
    .join(' ');
}

function offsetClause(offset: number): string {
  const n = Math.max(0, Math.trunc(offset));
  return n ? `offset ${n};` : '';
}

/** Names containing the term, newest first. Catches new and upcoming games the text search ranks low. */
export function buildNameQuery(term: string, offset = 0): string {
  return [
    SEARCH_FIELDS,
    `where name ~ *"${escapeTerm(term)}"* & ${SEARCH_FILTER};`,
    'sort first_release_date desc;',
    `limit ${FETCH_LIMIT};`,
    offsetClause(offset),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Lowercase, no accents or punctuation: "Ragnarök: Valhalla" → "ragnarok valhalla". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Merges both searches, in this order:
 * 0. The name (or another name, like "GTA 6") contains what you typed from the start of a word,
 *    and the game is well known on IGDB. Newest first, so upcoming games lead.
 * 1. Other name matches: fan games, obscure releases. Newest first.
 * 2. IGDB's looser matches, in its own order.
 * 3. Cancelled games.
 * Within 0 and 1, games without a date go last: they're often rumours.
 * DLC counts as well known when its main game is, matches on the main game's name too, and comes
 * right after the games of its group ("cronos": Cronos: The New Dawn, then Cronos: Lazarus).
 */
export function rankSearchResults(
  term: string,
  searchHits: IgdbGame[],
  nameHits: IgdbGame[],
): IgdbGame[] {
  const phrase = ' ' + normalize(term);
  const seen = new Set<number>();
  const games = [...searchHits, ...nameHits].filter((g) => !seen.has(g.id) && !!seen.add(g.id));

  const matches = (g: IgdbGame) =>
    [g.name, ...(g.alternative_names ?? []).map((a) => a.name), g.parent_game?.name ?? '']
      .filter(Boolean)
      .some((name) => ` ${normalize(name)} `.includes(phrase));
  const fame = (g: { hypes?: number; total_rating_count?: number } | undefined) =>
    (g?.total_rating_count ?? 0) + (g?.hypes ?? 0);
  const tier = (g: IgdbGame) => {
    if (g.game_status === CANCELLED) return 3;
    if (!matches(g)) return 2;
    const dlc = DLC_GAME_TYPES.includes(g.game_type ?? 0);
    const known = Math.max(fame(g), dlc ? fame(g.parent_game) : 0) >= WELL_KNOWN;
    return (known ? 0 : 1) + (dlc ? 0.5 : 0);
  };
  const date = (g: IgdbGame) => g.first_release_date ?? 0;

  return games
    .map((game, index) => ({ game, index, tier: tier(game) }))
    .sort(
      (a, b) =>
        a.tier - b.tier || (a.tier < 2 ? date(b.game) - date(a.game) : 0) || a.index - b.index,
    )
    .map((r) => r.game);
}

/**
 * Where the next 30 games come from: IGDB's offset for both searches, the ranked games fetched but
 * not shown yet, the ids already shown, and whether both searches have run out.
 */
export interface GamePageParam {
  offset: number;
  carry: IgdbGame[];
  shown: number[];
  exhausted: boolean;
}

export const FIRST_GAME_PAGE: GamePageParam = { offset: 0, carry: [], shown: [], exhausted: false };

export interface GamePage {
  games: GameSearchResult[];
  /** Null when there are no more. */
  next: GamePageParam | null;
}

/** Ask IGDB again only when fewer than a page are left over and it may have more. */
export function needsFetch(param: GamePageParam): boolean {
  return !param.exhausted && param.carry.length < SEARCH_PAGE;
}

/**
 * The next 30 games: what was left over plus anything just fetched (`hits`, null when nothing
 * was), ranked together, leaving out games already shown. Rows already shown never move: a
 * well-known game found later leads the new rows rather than jumping above the old ones.
 */
export function nextGamePage(
  term: string,
  param: GamePageParam,
  hits: { search: IgdbGame[]; name: IgdbGame[] } | null,
): GamePage {
  const shown = new Set(param.shown);
  const fresh = (games: IgdbGame[]) => games.filter((g) => !shown.has(g.id));
  const ranked = rankSearchResults(
    term,
    fresh([...param.carry, ...(hits?.search ?? [])]),
    fresh(hits?.name ?? []),
  );
  const page = ranked.slice(0, SEARCH_PAGE);
  const carry = ranked.slice(SEARCH_PAGE);
  const exhausted = hits
    ? hits.search.length < FETCH_LIMIT && hits.name.length < FETCH_LIMIT
    : param.exhausted;
  return {
    games: page.map(toSearchResult),
    next:
      !carry.length && exhausted
        ? null
        : {
            offset: param.offset + (hits ? FETCH_LIMIT : 0),
            carry,
            shown: [...param.shown, ...page.map((g) => g.id)],
            exhausted,
          },
  };
}

export function toSearchResult(game: IgdbGame): GameSearchResult {
  const platforms = game.platforms ?? [];
  const ours = PLATFORMS.filter((p) => platforms.some((gp) => gp.id === p.igdbId)).map(
    (p) => p.label,
  );
  const others = platforms
    .filter((gp) => !PLATFORMS.some((p) => p.igdbId === gp.id))
    .slice(0, Math.max(0, 2 - ours.length))
    .map((gp) => gp.abbreviation ?? gp.name);

  return {
    id: game.id,
    name: game.name,
    coverId: game.cover?.image_id ?? null,
    year: game.first_release_date
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    platforms: [...ours, ...others],
    releaseDate: game.first_release_date
      ? new Date(game.first_release_date * 1000).toISOString().slice(0, 10)
      : null,
    upcoming: !game.first_release_date || game.first_release_date * 1000 > Date.now(),
    dlcOf:
      DLC_GAME_TYPES.includes(game.game_type ?? 0) && game.parent_game
        ? { id: game.parent_game.id, name: game.parent_game.name }
        : null,
  };
}

/**
 * IGDB's image sizes. The screenshot_* sizes crop the image to 16:9 around its centre; 720p and
 * 1080p keep the image's own shape.
 */
export type ImageSize =
  | 'cover_small'
  | 'cover_big'
  | 'logo_med'
  | 'screenshot_med'
  | 'screenshot_big'
  | 'screenshot_huge'
  | '720p'
  | '1080p';

export function coverUrl(imageId: string, size: ImageSize = 'cover_big'): string {
  return `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
}

/**
 * A company logo, as a PNG: most are drawn on a see-through background, which a JPG fills with
 * black (a black logo on black).
 */
export function logoUrl(imageId: string): string {
  return `https://images.igdb.com/igdb/image/upload/t_logo_med/${imageId}.png`;
}

/** An award category's icons on IGDB: its own, and its type's (shared across years). */
export interface AwardIcons {
  award_category_icon?: { image_id: string };
  award_category_type?: { award_category_type_icon?: { image_id: string } };
}

/** The category's icon, else its type's; null with neither. */
export function awardIconId(category: AwardIcons): string | null {
  return (
    category.award_category_icon?.image_id ??
    category.award_category_type?.award_category_type_icon?.image_id ??
    null
  );
}

/**
 * An award icon, as a PNG at the logo size: that keeps the see-through background (the thumb
 * size fills it with white) and the whole icon (the thumb size crops it square).
 */
export function awardIconUrl(imageId: string): string {
  return `https://images.igdb.com/igdb/image/upload/t_logo_med/${imageId}.png`;
}

/** Everything the game screen shows, plus the fields copied into the library. */
export interface GameDetails extends IgdbSyncGame {
  first_release_date?: number;
  artworks?: { image_id: string }[];
  screenshots?: { image_id: string }[];
  /** Trailers and gameplay videos, as YouTube ids. */
  videos?: { video_id: string; name?: string }[];
  platforms?: { id: number; abbreviation?: string; name: string }[];
  game_type?: number;
  /** The main game of a DLC, or the original of a remake or remaster. */
  parent_game?: { id: number; name: string; first_release_date?: number };
  game_engines?: { id?: number; name: string }[];
  dlcs?: GameSummary[];
  expansions?: GameSummary[];
  /** Players' score out of 100 on IGDB, and how many ratings. (OpenCritic has no player scores.) */
  rating?: number;
  rating_count?: number;
  /** The series ("God of War") with its games. */
  collections?: {
    id: number;
    name: string;
    games?: (GameSummary & { game_type?: number; version_parent?: number })[];
  }[];
  involved_companies?: {
    company?: { id?: number; name: string };
    developer?: boolean;
    publisher?: boolean;
  }[];
  age_ratings?: { organization?: { name: string }; rating_category?: { rating: string } }[];
  game_modes?: { name: string }[];
  /** With ids since step 4 (they link to their pages); cached details may lack them. */
  genres?: { id?: number; name: string }[];
  themes?: { id?: number; name: string }[];
  websites?: { url: string; type?: { type: string } }[];
  /** The award categories it was nominated in, and whether it won each. */
  award_entries?: {
    winner?: boolean;
    award_category?: AwardIcons & {
      name: string;
      award_ceremony?: {
        award_series?: { name: string };
        /** The event that hosted the ceremony. */
        event?: { id: number; name?: string; start_time?: number };
      };
    };
  }[];
}

/** A game as listed on another game's page (its DLC, its series) or in Search's lists. */
export interface GameSummary {
  id: number;
  name: string;
  cover?: { image_id: string };
  first_release_date?: number;
}
/** A DLC or expansion as listed on its main game's page. */
export type DlcSummary = GameSummary;

/** IGDB game types that are a new version of an older game (its parent_game). */
const REMADE_TYPES: Record<number, string> = { 8: 'Remake', 9: 'Remaster' };

/** For a remake or remaster: the original game, to link to. "Remake of Silent Hill 2 (2001)". */
export function remakeOf(
  details: Pick<GameDetails, 'game_type' | 'parent_game'>,
): { id: number; label: string } | null {
  const kind = REMADE_TYPES[details.game_type ?? -1];
  const original = details.parent_game;
  if (!kind || !original) return null;
  const year = original.first_release_date
    ? ` (${new Date(original.first_release_date * 1000).getUTCFullYear()})`
    : '';
  return { id: original.id, label: `${kind} of ${original.name}${year}` };
}

/** An award a game won: "Game of the Year", at "The Game Awards 2023" (event 753). */
export interface GameAward {
  category: string;
  /**
   * The show and the year it was held; without a date, its event's name, else the show alone;
   * null without any of them.
   */
  show: string | null;
  /** The event that hosted it, to open its Awards tab. */
  eventId: number | null;
  /** It won; otherwise it was nominated. */
  won: boolean;
  /** The category's icon on IGDB (see awardIconId). */
  iconId: string | null;
}

/**
 * The awards a game won, then the ones it was nominated for; each the newest show first (undated
 * ones last), then by category. A category it was entered in twice is listed once, as a win if
 * either entry won.
 */
export function gameAwards(details: Pick<GameDetails, 'award_entries'>): GameAward[] {
  const byCategory = new Map<string, { award: GameAward; start: number }>();
  for (const e of details.award_entries ?? []) {
    const category = e.award_category;
    if (!category) continue;
    const ceremony = category.award_ceremony;
    const series = ceremony?.award_series?.name ?? null;
    const start = ceremony?.event?.start_time;
    const year = start ? new Date(start * 1000).getUTCFullYear() : null;
    const award: GameAward = {
      category: category.name,
      // Without a date, the event's own name, which may carry the year.
      show: series && year ? `${series} ${year}` : (ceremony?.event?.name ?? series),
      eventId: ceremony?.event?.id ?? null,
      won: !!e.winner,
      iconId: awardIconId(category),
    };
    const key = JSON.stringify([award.category, award.show, award.eventId]);
    const had = byCategory.get(key);
    if (!had || (award.won && !had.award.won))
      byCategory.set(key, { award, start: start ?? -Infinity });
  }
  return [...byCategory.values()]
    .sort(
      (a, b) =>
        Number(b.award.won) - Number(a.award.won) ||
        b.start - a.start ||
        a.award.category.localeCompare(b.award.category),
    )
    .map((a) => a.award);
}

/** One category at an award ceremony, with its nominees. */
export interface AwardCategory {
  id: number;
  name: string;
  /** The winner (or winners, in a tie) first, then the rest, each A–Z. */
  nominees: { game: GameSummary; winner: boolean }[];
  /** The category's icon on IGDB (see awardIconId). */
  iconId: string | null;
}

/** An event's award categories in IGDB's order (by id), leaving out ones with no nominees. */
export function eventAwards(details: Pick<EventDetails, 'award_ceremony'>): AwardCategory[] {
  return [...(details.award_ceremony?.award_categories ?? [])]
    .sort((a, b) => a.id - b.id)
    .map((c) => {
      // A game entered twice is listed once, as the winner if either entry won.
      const byGame = new Map<number, { game: GameSummary; winner: boolean }>();
      for (const entry of c.award_entries ?? []) {
        if (!entry.game) continue;
        const had = byGame.get(entry.game.id);
        byGame.set(entry.game.id, { game: entry.game, winner: !!entry.winner || !!had?.winner });
      }
      const nominees = [...byGame.values()].sort(
        (a, b) => Number(b.winner) - Number(a.winner) || a.game.name.localeCompare(b.game.name),
      );
      return { id: c.id, name: c.name, nominees, iconId: awardIconId(c) };
    })
    .filter((c) => c.nominees.length > 0);
}

/** A gaming event on IGDB, as Search and a game's page list it. */
export interface EventSummary {
  id: number;
  name: string;
  logoId: string | null;
  /** When it starts (ms); null for one IGDB has no date for (some award shows). */
  startsAt: number | null;
}

/** An event's own page: IGDB's details and the games shown at it. */
export interface EventDetails extends IgdbEvent {
  games?: GameSummary[];
  /** The award ceremony held at it, with each category's nominees. */
  award_ceremony?: {
    award_categories?: (AwardIcons & {
      id: number;
      name: string;
      award_entries?: { winner?: boolean; game?: GameSummary }[];
    })[];
  };
}

function toEventSummary(event: IgdbEvent): EventSummary {
  return {
    id: event.id,
    name: event.name,
    logoId: event.event_logo?.image_id ?? null,
    startsAt: event.start_time ? event.start_time * 1000 : null,
  };
}

const EVENT_SUMMARY_FIELDS = 'fields name, event_logo.image_id, start_time;';

/** The events Search lists for a term (the Events tab and its also-found count). */
function eventSearchWhere(term: string): string {
  // Events without a date too: some award shows have none on IGDB.
  return `where name ~ *"${escapeTerm(term)}"*;`;
}

/** Events whose name has what you typed, newest first. (IGDB can't text-search events.) */
export function buildEventSearchQuery(term: string, offset = 0): string {
  return [
    EVENT_SUMMARY_FIELDS,
    eventSearchWhere(term),
    'sort start_time desc;',
    `limit ${SEARCH_PAGE};`,
    offsetClause(offset),
  ]
    .filter(Boolean)
    .join(' ');
}

/** A developer or publisher as Search lists it. */
export interface CompanySummary {
  id: number;
  name: string;
  logoId: string | null;
  /** ISO 3166-1 numeric. */
  country: number | null;
  /** "Developer", "Publisher" or "Developer and publisher". */
  role: string;
}

interface IgdbCompanyHit {
  id: number;
  name: string;
  logo?: { image_id: string };
  country?: number;
  /** Game ids only, to tell big companies from tiny ones. */
  developed?: number[];
  published?: number[];
}

/**
 * Companies whose name has what you typed and that made or published at least one game. (IGDB
 * can't text-search companies, so it's a name match; rankCompanies orders them.)
 */
export function buildCompanySearchQuery(term: string): string {
  return [
    'fields name, logo.image_id, country, developed, published;',
    `where name ~ *"${escapeTerm(term)}"* & (developed != null | published != null);`,
    // IGDB doesn't order these, so ask for all it allows (500) and rank them here.
    'limit 500;',
  ].join(' ');
}

/**
 * Names starting with what you typed first, then a word in the name starting with it, then the
 * rest; within each, the companies with the most games first (the well-known ones). IGDB has
 * some companies twice under the same name: only the bigger one is kept.
 */
export function rankCompanies(term: string, hits: readonly IgdbCompanyHit[]): CompanySummary[] {
  const phrase = normalize(term);
  const tier = (name: string) => {
    const n = normalize(name);
    if (n.startsWith(phrase)) return 0;
    return ` ${n}`.includes(` ${phrase}`) ? 1 : 2;
  };
  const size = (c: IgdbCompanyHit) => (c.developed?.length ?? 0) + (c.published?.length ?? 0);
  const names = new Set<string>();
  return [...hits]
    .sort((a, b) => tier(a.name) - tier(b.name) || size(b) - size(a))
    .filter((c) => !names.has(normalize(c.name)) && !!names.add(normalize(c.name)))
    .map((c) => {
      const developer = !!c.developed?.length;
      const publisher = !!c.published?.length;
      return {
        id: c.id,
        name: c.name,
        logoId: c.logo?.image_id ?? null,
        country: c.country ?? null,
        role:
          developer && publisher
            ? 'Developer and publisher'
            : developer
              ? 'Developer'
              : 'Publisher',
      };
    });
}

/** Events that haven't ended yet, soonest first. */
export function buildUpcomingEventsQuery(now: number): string {
  const t = Math.floor(now / 1000);
  return [
    EVENT_SUMMARY_FIELDS,
    `where end_time > ${t} | start_time > ${t};`,
    'sort start_time asc;',
    'limit 15;',
  ].join(' ');
}

/** The events a game was shown at, earliest first: the first one is where it was revealed. */
export function buildGameEventsQuery(gameId: number): string {
  return [
    EVENT_SUMMARY_FIELDS,
    `where games = (${Math.trunc(gameId)}) & start_time != null;`,
    'sort start_time asc;',
    'limit 50;',
  ].join(' ');
}

export function buildEventQuery(id: number): string {
  return [
    `fields ${EVENT_FIELDS}, games.name, games.cover.image_id, games.first_release_date;`,
    `where id = ${Math.trunc(id)};`,
    'limit 1;',
  ].join(' ');
}

/** An award entry, as found for an event: its game and its category. */
export interface AwardEntryHit {
  winner?: boolean;
  game?: GameSummary;
  award_category?: AwardIcons & { id: number; name: string };
}

/**
 * The award entries whose ceremony is held at an event. These go the way a game's awards do
 * (entry → category → ceremony → event): IGDB doesn't always link an event back to its ceremony.
 */
export function buildEventAwardEntriesQuery(id: number): string {
  return [
    'fields winner, game.name, game.cover.image_id, award_category.name,',
    'award_category.award_category_icon.image_id,',
    'award_category.award_category_type.award_category_type_icon.image_id;',
    `where award_category.award_ceremony.event = ${Math.trunc(id)};`,
    'limit 500;',
  ].join(' ');
}

/** Award entries grouped by category, in the shape an event's own ceremony has. */
export function ceremonyOfEntries(entries: AwardEntryHit[]): Pick<EventDetails, 'award_ceremony'> {
  type Category = NonNullable<
    NonNullable<EventDetails['award_ceremony']>['award_categories']
  >[number];
  const byId = new Map<
    number,
    Category & { award_entries: NonNullable<Category['award_entries']> }
  >();
  for (const e of entries) {
    if (!e.award_category) continue;
    const c = byId.get(e.award_category.id) ?? { ...e.award_category, award_entries: [] };
    c.award_entries.push({ winner: e.winner, game: e.game });
    byId.set(c.id, c);
  }
  return { award_ceremony: { award_categories: [...byId.values()] } };
}

/**
 * An event's awards: from the award entries held at it, else (none found, or IGDB refused the
 * query) from the event's own ceremony.
 */
export async function eventAwardsFrom(
  byEntries: () => Promise<AwardEntryHit[]>,
  byEvent: () => Promise<Pick<EventDetails, 'award_ceremony'>>,
): Promise<Pick<EventDetails, 'award_ceremony'>> {
  const entries = await byEntries().catch(() => []);
  return entries.some((e) => e.award_category) ? ceremonyOfEntries(entries) : byEvent();
}

/** An event's award categories with their nominees, asked for on their own (see above). */
export function buildEventAwardsQuery(id: number): string {
  return [
    'fields award_ceremony.award_categories.name,',
    'award_ceremony.award_categories.award_category_icon.image_id,',
    'award_ceremony.award_categories.award_category_type.award_category_type_icon.image_id,',
    'award_ceremony.award_categories.award_entries.winner,',
    'award_ceremony.award_categories.award_entries.game.name,',
    'award_ceremony.award_categories.award_entries.game.cover.image_id;',
    `where id = ${Math.trunc(id)};`,
    'limit 1;',
  ].join(' ');
}

/** Undated (upcoming) first, then newest first. */
function byNewest(a: GameSummary, b: GameSummary): number {
  return (
    (b.first_release_date ?? Number.MAX_SAFE_INTEGER) -
    (a.first_release_date ?? Number.MAX_SAFE_INTEGER)
  );
}

/** A game as listed on a company's page. */
export interface CompanyGame extends GameSummary {
  game_type?: number;
  version_parent?: number;
  game_status?: number;
}

/** A developer or publisher on IGDB, with the games it developed and published. */
export interface CompanyDetails {
  id: number;
  name: string;
  description?: string;
  logo?: { image_id: string };
  /** ISO 3166-1 numeric country code (392 is Japan). */
  country?: number;
  /** Founded (unix seconds), as exact as start_date_format says (like a release date's format). */
  start_date?: number;
  start_date_format?: number;
  company_size?: { name: string };
  status?: { name: string };
  parent?: { id: number; name: string };
  /** The company's page on IGDB. */
  url?: string;
  websites?: { url: string; type?: { type: string } }[];
  developed?: CompanyGame[];
  published?: CompanyGame[];
}

const GAME_FIELDS =
  'name, cover.image_id, first_release_date, game_type, version_parent, game_status';

export function buildCompanyQuery(id: number): string {
  const each = (list: string) =>
    GAME_FIELDS.split(', ')
      .map((f) => `${list}.${f}`)
      .join(', ');
  return [
    'fields name, description, logo.image_id, country, start_date, start_date_format,',
    'company_size.name, status.name, parent.name, url, websites.url, websites.type.type,',
    `${each('developed')}, ${each('published')};`,
    `where id = ${Math.trunc(id)};`,
    'limit 1;',
  ].join(' ');
}

/** A game a company ported or helped make (IGDB keeps these on the game's involved companies). */
export interface CompanyCredit {
  porting?: boolean;
  supporting?: boolean;
  game?: CompanyGame;
}

/** The games a company ported or supported. */
export function buildCompanyCreditsQuery(id: number): string {
  const fields = GAME_FIELDS.split(', ')
    .map((f) => `game.${f}`)
    .join(', ');
  return [
    `fields porting, supporting, ${fields};`,
    `where company = ${Math.trunc(id)} & (porting = true | supporting = true);`,
    'limit 500;',
  ].join(' ');
}

/** IGDB game types. */
const MAIN_TYPES = [0, 4, 8, 9, 10]; // main game, standalone expansion, remake, remaster, expanded
const DLC_TYPES = [1, 2]; // DLC, expansion
const EPISODE = 6;
const SEASON = 7;
/** Never listed: bundles, mods, forks, packs and updates. */
const UNLISTED_TYPES = [3, 5, 12, 13, 14];
const CANCELLED_STATUS = 6;

/** What a company did for a game: the filters on its page, in this order. */
export const COMPANY_ROLES = [
  { key: 'developed', title: 'Developed' },
  { key: 'published', title: 'Published' },
  { key: 'ported', title: 'Ported' },
  { key: 'supported', title: 'Supported' },
  { key: 'dlcs', title: 'DLC and expansions' },
  { key: 'episodes', title: 'Episodes' },
  { key: 'seasons', title: 'Seasons' },
  { key: 'cancelled', title: 'Cancelled' },
] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number]['key'];

/** A game on a company's page, with what the company did for it. */
export interface CompanyEntry {
  game: CompanyGame;
  roles: CompanyRole[];
  cancelled: boolean;
}

/**
 * Every game a company is credited with, once each: developed and published (main games,
 * remakes, remasters and the like; DLC, episodes and seasons count as those instead), ported and
 * supported (any kind), and cancelled. Other editions, bundles, mods, packs and updates are left
 * out. Newest first (upcoming on top), then the ones with no date yet (IGDB lacks dates for
 * some old games too), then cancelled ones.
 */
export function companyGames(
  company: Pick<CompanyDetails, 'developed' | 'published'>,
  credits: readonly CompanyCredit[] = [],
): CompanyEntry[] {
  const entries = new Map<number, CompanyEntry>();
  const credit = (game: CompanyGame, role: CompanyRole | null) => {
    const type = game.game_type ?? 0;
    if (game.version_parent || UNLISTED_TYPES.includes(type)) return;
    let entry = entries.get(game.id);
    if (!entry) {
      const cancelled = game.game_status === CANCELLED_STATUS;
      entry = { game, roles: cancelled ? ['cancelled'] : [], cancelled };
      entries.set(game.id, entry);
    }
    if (role && !entry.roles.includes(role)) entry.roles.push(role);
  };
  /** Main games count as developed or published; DLC, episodes and seasons as themselves. */
  const made = (game: CompanyGame, role: 'developed' | 'published') => {
    const type = game.game_type ?? 0;
    credit(
      game,
      MAIN_TYPES.includes(type)
        ? role
        : DLC_TYPES.includes(type)
          ? 'dlcs'
          : type === EPISODE
            ? 'episodes'
            : type === SEASON
              ? 'seasons'
              : null,
    );
  };
  for (const g of company.developed ?? []) made(g, 'developed');
  for (const g of company.published ?? []) made(g, 'published');
  for (const c of credits) {
    if (c.game && c.porting) credit(c.game, 'ported');
    if (c.game && c.supporting) credit(c.game, 'supported');
  }

  const order = (role: CompanyRole) => COMPANY_ROLES.findIndex((r) => r.key === role);
  return [...entries.values()]
    .filter((e) => e.roles.length)
    .map((e) => ({ ...e, roles: e.roles.sort((a, b) => order(a) - order(b)) }))
    .sort(
      (a, b) =>
        Number(a.cancelled) - Number(b.cancelled) ||
        Number(!a.game.first_release_date) - Number(!b.game.first_release_date) ||
        byNewest(a.game, b.game),
    );
}

/** The main game's DLC and expansions, expansions first, each group newest first. */
export function dlcsOf(details: Pick<GameDetails, 'dlcs' | 'expansions'>): GameSummary[] {
  return [...(details.expansions ?? []).sort(byNewest), ...(details.dlcs ?? []).sort(byNewest)];
}

/**
 * Other games in the same series, the ones its Series page lists (main games, remakes, remasters,
 * ports: no DLC, episodes, mods, bundles or editions). Oldest first, like that page.
 */
export function seriesOf(
  details: GameDetails,
): { id: number; name: string; games: GameSummary[] } | null {
  const collection = details.collections?.find((c) => (c.games?.length ?? 0) > 1);
  if (!collection) return null;
  const seen = new Set<number>([details.id]);
  const games = (collection.games ?? []).filter(
    (g) =>
      COLLECTION_GAME_TYPES.includes(g.game_type ?? 0) &&
      !g.version_parent &&
      !seen.has(g.id) &&
      !!seen.add(g.id),
  );
  return games.length
    ? { id: collection.id, name: collection.name, games: newestFirst(games) }
    : null;
}

// ---- Series (IGDB "collections") and franchises ----

/** A series is IGDB's collection; a franchise spans series and studios. */
export type CollectionKind = 'series' | 'franchise';

/** IGDB's endpoint, and the games' field, for each kind. */
export const COLLECTION_ENDPOINT: Record<CollectionKind, 'collections' | 'franchises'> = {
  series: 'collections',
  franchise: 'franchises',
};

/** The games a series or franchise page lists: main games, standalone expansions, remakes,
 * remasters, expanded games and ports (no DLC, expansions, episodes, mods or bundles). */
const COLLECTION_GAME_TYPES = [0, 4, 8, 9, 10, 11];

/** A series or franchise as Search lists it; `count` is the games its page lists. */
export interface CollectionSummary {
  id: number;
  name: string;
  kind: CollectionKind;
  count: number;
}

interface CollectionHit {
  id: number;
  name: string;
  games?: { game_type?: number; version_parent?: number }[];
}

/** Series or franchises whose name has what you typed (ranked here; IGDB doesn't order them). */
export function buildCollectionSearchQuery(term: string): string {
  return [
    'fields name, games.game_type, games.version_parent;',
    `where name ~ *"${escapeTerm(term)}"*;`,
    'limit 500;',
  ].join(' ');
}

/**
 * Names starting with what you typed first, then a word starting with it, then the rest; within
 * each, the most games first. Only games the page would list count, and ones with none are left
 * out. A name IGDB has twice is listed once (the bigger).
 */
export function rankCollections(
  term: string,
  kind: CollectionKind,
  hits: readonly CollectionHit[],
): CollectionSummary[] {
  const phrase = normalize(term);
  const tier = (name: string) => {
    const n = normalize(name);
    if (n.startsWith(phrase)) return 0;
    return ` ${n}`.includes(` ${phrase}`) ? 1 : 2;
  };
  const names = new Set<string>();
  return hits
    .map((h) => ({
      id: h.id,
      name: h.name,
      kind,
      count: countListed(h.games),
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => tier(a.name) - tier(b.name) || b.count - a.count)
    .filter((c) => !names.has(normalize(c.name)) && !!names.add(normalize(c.name)));
}

/** How many of these games a games page lists (the series page's rule). */
function countListed(games?: { game_type?: number; version_parent?: number }[]): number {
  return (games ?? []).filter(
    (g) => COLLECTION_GAME_TYPES.includes(g.game_type ?? 0) && !g.version_parent,
  ).length;
}

/** Name tiers: starts with the words, then a word starts with them, then the rest. */
function nameTier(term: string): (name: string) => number {
  const phrase = normalize(term);
  return (name) => {
    const n = normalize(name);
    if (n.startsWith(phrase)) return 0;
    return ` ${n}`.includes(` ${phrase}`) ? 1 : 2;
  };
}

// ---- Platforms, characters and engines ----

/** A platform as Search lists it; `line` is "Console · PlayStation" (whichever IGDB has). */
export interface PlatformSummary {
  id: number;
  name: string;
  abbreviation?: string;
  logoId?: string;
  line: string;
}

interface PlatformHit {
  id: number;
  name: string;
  abbreviation?: string;
  alternative_name?: string;
  generation?: number;
  platform_logo?: { image_id: string };
  platform_family?: { name: string };
  platform_type?: { name: string };
}

/** IGDB's platform type as words: "Portable_console" → "Portable console". */
function typeName(name?: string): string | undefined {
  return name?.replace(/_/g, ' ');
}

function platformSearchWhere(term: string): string {
  const t = escapeTerm(term);
  return `where name ~ *"${t}"* | abbreviation ~ *"${t}"* | alternative_name ~ *"${t}"*;`;
}

/** Platforms whose name, abbreviation or other name has what you typed ("ps5", "xsx"). */
export function buildPlatformSearchQuery(term: string): string {
  return [
    'fields name, abbreviation, alternative_name, generation, platform_logo.image_id, platform_family.name, platform_type.name;',
    platformSearchWhere(term),
    'limit 500;',
  ].join(' ');
}

/**
 * An exact abbreviation or other name first ("ps5" → PlayStation 5), then the name tiers; within
 * each, newer generations first, then by name.
 */
export function rankPlatforms(term: string, hits: readonly PlatformHit[]): PlatformSummary[] {
  const phrase = normalize(term);
  const tier = nameTier(term);
  const exact = (p: PlatformHit) =>
    [p.abbreviation, ...(p.alternative_name ?? '').split(',')].some(
      (a) => !!a && normalize(a) === phrase,
    );
  const rank = (p: PlatformHit) => (exact(p) ? -1 : tier(p.name));
  return [...hits]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (b.generation ?? 0) - (a.generation ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .map(toPlatformSummary);
}

function toPlatformSummary(p: PlatformHit): PlatformSummary {
  return {
    id: p.id,
    name: p.name,
    abbreviation: p.abbreviation,
    logoId: p.platform_logo?.image_id,
    line: [typeName(p.platform_type?.name), p.platform_family?.name].filter(Boolean).join(' · '),
  };
}

/** The consoles with a price table (console-prices.ts), for the Platforms tab's start. */
export function buildPricedPlatformsQuery(): string {
  return [
    'fields name, abbreviation, platform_logo.image_id, platform_family.name, platform_type.name;',
    `where id = (${CONSOLE_PRICES.map((c) => c.igdbId).join(',')});`,
    `limit ${CONSOLE_PRICES.length};`,
  ].join(' ');
}

/** Those consoles as Search rows, newest first by their European launch (the table's first date). */
export function pricedPlatformRows(hits: readonly PlatformHit[]): PlatformSummary[] {
  const launch = (id: number) =>
    CONSOLE_PRICES.find((c) => c.igdbId === id)?.changes[0]?.date ?? '';
  return [...hits].sort((a, b) => launch(b.id).localeCompare(launch(a.id))).map(toPlatformSummary);
}

/** A character as Search lists it; `count` is the games its page lists. */
export interface CharacterSummary {
  id: number;
  name: string;
  imageId?: string;
  count: number;
}

interface CharacterHit {
  id: number;
  name: string;
  mug_shot?: { image_id: string };
  games?: { game_type?: number; version_parent?: number }[];
}

export function buildCharacterSearchQuery(term: string): string {
  return [
    'fields name, mug_shot.image_id, games.game_type, games.version_parent;',
    `where name ~ *"${escapeTerm(term)}"*;`,
    'limit 500;',
  ].join(' ');
}

/** Name tiers, then the most games first; characters with no listed games are left out. */
export function rankCharacters(term: string, hits: readonly CharacterHit[]): CharacterSummary[] {
  const tier = nameTier(term);
  return hits
    .map((h) => ({
      id: h.id,
      name: h.name,
      imageId: h.mug_shot?.image_id,
      count: countListed(h.games),
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => tier(a.name) - tier(b.name) || b.count - a.count);
}

/** An engine as Search lists it, with the companies behind it. */
export interface EngineSummary {
  id: number;
  name: string;
  logoId?: string;
  companies: string[];
}

interface EngineHit {
  id: number;
  name: string;
  logo?: { image_id: string };
  companies?: { name: string }[];
}

/** Names that have the term (engines and keywords list every one). */
function nameHasWhere(term: string): string {
  return `where name ~ *"${escapeTerm(term)}"*;`;
}

export function buildEngineSearchQuery(term: string): string {
  return ['fields name, logo.image_id, companies.name;', nameHasWhere(term), 'limit 500;'].join(
    ' ',
  );
}

/** Name tiers, then by name. */
export function rankEngines(term: string, hits: readonly EngineHit[]): EngineSummary[] {
  const tier = nameTier(term);
  return [...hits]
    .sort((a, b) => tier(a.name) - tier(b.name) || a.name.localeCompare(b.name))
    .map((e) => ({
      id: e.id,
      name: e.name,
      logoId: e.logo?.image_id,
      companies: (e.companies ?? []).map((c) => c.name),
    }));
}

/** One of a platform's versions (models), as IGDB has it. */
export interface PlatformVersion {
  id: number;
  name: string;
  imageId?: string;
  summary?: string;
  hardware: { label: string; value: string }[];
  /** Release dates by region (unix seconds), in IGDB's order. */
  dates: { region: string; date: number }[];
}

export interface PlatformDetails {
  id: number;
  name: string;
  logoId?: string;
  /** "Console · 9th generation · PlayStation". */
  line: string;
  versions: PlatformVersion[];
}

interface IgdbPlatformVersion {
  id: number;
  name: string;
  summary?: string;
  platform_logo?: { image_id: string };
  cpu?: string;
  graphics?: string;
  memory?: string;
  storage?: string;
  media?: string;
  connectivity?: string;
  os?: string;
  platform_version_release_dates?: { date?: number; release_region?: { region: string } }[];
}

interface IgdbPlatform extends PlatformHit {
  versions?: IgdbPlatformVersion[];
}

const HARDWARE: readonly [keyof IgdbPlatformVersion, string][] = [
  ['cpu', 'CPU'],
  ['graphics', 'Graphics'],
  ['memory', 'Memory'],
  ['storage', 'Storage'],
  ['media', 'Media'],
  ['connectivity', 'Connectivity'],
  ['os', 'OS'],
];

const REGIONS: Record<string, string> = {
  europe: 'Europe',
  north_america: 'North America',
  australia: 'Australia',
  new_zealand: 'New Zealand',
  japan: 'Japan',
  china: 'China',
  asia: 'Asia',
  worldwide: 'Worldwide',
  korea: 'Korea',
  brazil: 'Brazil',
};

/** A platform and its versions with their hardware and release dates. */
export function buildPlatformQuery(id: number): string {
  return [
    'fields name, abbreviation, alternative_name, generation, platform_logo.image_id, platform_family.name, platform_type.name,',
    'versions.name, versions.summary, versions.platform_logo.image_id, versions.cpu, versions.graphics, versions.memory,',
    'versions.storage, versions.media, versions.connectivity, versions.os,',
    'versions.platform_version_release_dates.date, versions.platform_version_release_dates.release_region.region;',
    `where id = ${Math.trunc(id)};`,
  ].join(' ');
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

export function toPlatformDetails(raw: IgdbPlatform): PlatformDetails {
  return {
    id: raw.id,
    name: raw.name,
    logoId: raw.platform_logo?.image_id,
    line: [
      typeName(raw.platform_type?.name),
      raw.generation ? `${ordinal(raw.generation)} generation` : undefined,
      raw.platform_family?.name,
    ]
      .filter(Boolean)
      .join(' · '),
    versions: (raw.versions ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      imageId: v.platform_logo?.image_id,
      summary: v.summary,
      hardware: HARDWARE.filter(([key]) => !!v[key]).map(([key, label]) => ({
        label,
        value: String(v[key]),
      })),
      dates: (v.platform_version_release_dates ?? [])
        .filter((d) => d.date && d.release_region)
        .map((d) => ({
          region: REGIONS[d.release_region!.region] ?? d.release_region!.region,
          date: d.date!,
        })),
    })),
  };
}

/** The earliest European release of any version, else the earliest worldwide one. */
export function europeanRelease(versions: readonly PlatformVersion[]): number | null {
  const earliest = (region: string) => {
    const dates = versions.flatMap((v) => v.dates.filter((d) => d.region === region));
    return dates.length ? Math.min(...dates.map((d) => d.date)) : null;
  };
  return earliest('Europe') ?? earliest('Worldwide');
}

/** A game on a series or franchise page. */
export interface CollectionGame extends GameSummary {
  game_type?: number;
  game_status?: number;
  /** IGDB's rating (0–100), on best-rated pages. */
  total_rating?: number;
}

const LIST_GAME_FIELDS = 'fields name, cover.image_id, first_release_date, game_type, game_status;';

/** The games where `field` has this id, by the rule: main games, remakes, ports… no DLC or editions. */
function listGamesWhere(field: string, id: number): string {
  return `where ${field} = (${Math.trunc(id)}) & version_parent = null & game_type = (${COLLECTION_GAME_TYPES.join(',')});`;
}

/** A series' or franchise's games (up to 500), without DLC or editions. */
export function buildCollectionGamesQuery(kind: CollectionKind, id: number): string {
  return [
    LIST_GAME_FIELDS,
    listGamesWhere(COLLECTION_ENDPOINT[kind], id),
    'sort first_release_date asc;',
    'limit 500;',
  ].join(' ');
}

/** What a page listing games shows: series, franchise, character or engine. */
export type ListPageKind = CollectionKind | 'character' | 'engine' | BrowseKind;

export interface ListPage {
  name: string;
  /** A character's mug shot or an engine's logo. */
  imageId?: string;
  image: 'logo' | 'mug' | null;
  description?: string;
  /** An engine's companies ("Epic Games"). */
  makers: string[];
  /** Its games, by the rule; for an engine with more than 500, none (they come in pages). */
  games: CollectionGame[];
  /** How many games IGDB has for it. */
  total: number;
  /** Whether `games` has all of them. */
  complete: boolean;
}

/** An engine's games over 500 come 100 at a time, sorted by IGDB in the order picked. */
export const ENGINE_PAGE = 100;
export const ENGINE_ALL_UP_TO = 500;

/** A page of an engine's games: 100 from `offset`, newest or oldest first. */
/** How a paged list is sorted: by release (newest or oldest first), or best rated first. */
export type ListOrder = 'newest' | 'oldest' | 'rated';
/** Best rated lists only games with at least this many ratings. */
export const RATED_MIN = 10;

/**
 * A page of games where `field` has this id: 100 from `offset`. Best rated keeps games with at
 * least RATED_MIN ratings, best first; newest and oldest list every game by the rule.
 */
export function buildPagedGamesQuery(
  field: 'game_engines' | 'genres' | 'themes' | 'keywords',
  id: number,
  order: ListOrder,
  offset: number,
): string {
  const where = listGamesWhere(field, id);
  return [
    'fields name, cover.image_id, first_release_date, game_type, game_status, total_rating;',
    order === 'rated' ? `${where.slice(0, -1)} & total_rating_count >= ${RATED_MIN};` : where,
    order === 'rated'
      ? 'sort total_rating desc;'
      : `sort first_release_date ${order === 'newest' ? 'desc' : 'asc'};`,
    `limit ${ENGINE_PAGE};`,
    `offset ${Math.max(0, Math.trunc(offset))};`,
  ].join(' ');
}

/** A page of an engine's games: 100 from `offset`, newest or oldest first. */
export function buildEngineGamesQuery(
  id: number,
  order: 'newest' | 'oldest',
  offset: number,
): string {
  return buildPagedGamesQuery('game_engines', id, order, offset);
}

// ---- Genres, themes and keywords ----

/** The kinds of tag a page of games can be browsed by. */
export type BrowseKind = 'genre' | 'theme' | 'keyword';
/** Each kind's IGDB endpoint, which is also the games field that holds it. */
export const BROWSE_ENDPOINT: Record<BrowseKind, 'genres' | 'themes' | 'keywords'> = {
  genre: 'genres',
  theme: 'themes',
  keyword: 'keywords',
};

export interface Tag {
  id: number;
  name: string;
}

/** Every genre or theme (IGDB has about two dozen of each). */
export function buildTagListQuery(): string {
  return 'fields name; sort name asc; limit 500;';
}

/** Genres or themes whose name has the term (all of them for none), ranked by name. */
export function filterTags(term: string, tags: readonly Tag[]): Tag[] {
  const phrase = normalize(term);
  const tier = nameTier(term);
  return tags
    .filter((t) => !phrase || normalize(t.name).includes(phrase))
    .sort((a, b) => (phrase ? tier(a.name) - tier(b.name) : 0) || a.name.localeCompare(b.name));
}

export function buildKeywordSearchQuery(term: string): string {
  return ['fields name;', nameHasWhere(term), 'limit 500;'].join(' ');
}

/** Name tiers (starting with the term, then a word of it, then anywhere), then A–Z. */
export function rankKeywords(term: string, hits: readonly Tag[]): Tag[] {
  const tier = nameTier(term);
  return [...hits].sort((a, b) => tier(a.name) - tier(b.name) || a.name.localeCompare(b.name));
}

// ---- Your library's companies, franchises, series, engines, keywords and characters ----

export interface LibraryItem {
  id: number;
  name: string;
  /** A logo, or a character's mug shot. */
  logoId?: string;
  /** How many of your library's games have it. */
  count: number;
}

export interface LibraryLists {
  companies: LibraryItem[];
  franchises: LibraryItem[];
  series: LibraryItem[];
  engines: LibraryItem[];
  keywords: LibraryItem[];
  characters: LibraryItem[];
}

interface NamedRef {
  id: number;
  name?: string;
  logo?: { image_id: string };
}

/** A library game with the fields buildLibraryTagsQuery asks for. */
export interface IgdbLibraryGame {
  id: number;
  involved_companies?: { developer?: boolean; publisher?: boolean; company?: NamedRef }[];
  franchises?: NamedRef[];
  collections?: NamedRef[];
  game_engines?: NamedRef[];
  keywords?: NamedRef[];
}

/** A character in your library's games, with all of its games' ids. */
export interface IgdbLibraryCharacter {
  id: number;
  name: string;
  mug_shot?: { image_id: string };
  games?: number[];
}

/** IGDB's bookkeeping keywords: they say how a game is sold or saved, not what it's about. */
export const BOOKKEEPING_KEYWORDS: ReadonlySet<string> = new Set([
  'achievements',
  'steam achievements',
  'playstation trophies',
  'xbox achievements',
  'digital distribution',
  'steam trading cards',
  'cloud saves',
  'steam cloud',
  'controller support',
  'full controller support',
  'partial controller support',
  'steam workshop',
  'leaderboards',
]);

/** Awards ("the game awards - game of the year - nominee"): bookkeeping too, by name prefix. */
const BOOKKEEPING_PREFIXES = ['the game awards'];

function isBookkeeping(name: string | undefined): boolean {
  const n = (name ?? '').toLowerCase();
  return BOOKKEEPING_KEYWORDS.has(n) || BOOKKEEPING_PREFIXES.some((p) => n.startsWith(p));
}

const LIBRARY_LIST_SIZE = 20;
/** IGDB answers at most 500 games to one request, so no batch asks for more. */
const LIBRARY_BATCH_IDS = 500;

/**
 * Splits ids into lists whose `a,b,c` text stays within maxChars (IGDB caps a query's length) and
 * that hold at most 500 ids (IGDB's most games per answer).
 */
export function libraryIdBatches(ids: readonly number[], maxChars = 3000): number[][] {
  const batches: number[][] = [];
  let batch: number[] = [];
  let length = -1; // no comma before a batch's first id
  for (const id of ids) {
    const add = String(id).length + 1;
    if (batch.length && (length + add > maxChars || batch.length === LIBRARY_BATCH_IDS)) {
      batches.push(batch);
      batch = [];
      length = -1;
    }
    length += add;
    batch.push(id);
  }
  if (batch.length) batches.push(batch);
  return batches;
}

function buildLibraryTagsQuery(ids: readonly number[]): string {
  return [
    'fields involved_companies.developer, involved_companies.publisher,',
    'involved_companies.company.name, involved_companies.company.logo.image_id,',
    'franchises.name, collections.name, game_engines.name, game_engines.logo.image_id,',
    'keywords.name;',
    `where id = (${ids.map((id) => Math.trunc(id)).join(',')});`,
    'limit 500;',
  ].join(' ');
}

/**
 * One batch's request: its games' companies, franchises, series, engines and keywords, and the
 * characters in those games that have a picture (the main ones; most of IGDB's are bit parts with
 * none).
 */
export function buildLibraryQuery(ids: readonly number[]): string {
  const list = ids.map((id) => Math.trunc(id)).join(',');
  return [
    `query games "games" { ${buildLibraryTagsQuery(ids)} };`,
    'query characters "characters" { fields name, mug_shot.image_id, games;',
    `where games = (${list}) & mug_shot != null; limit 500; };`,
  ].join('\n');
}

/** Ranks refs by how many games have them (once per game), then by name; top 20. */
function rankLibrary(perGame: NamedRef[][]): LibraryItem[] {
  const items = new Map<number, LibraryItem>();
  for (const refs of perGame) {
    const seen = new Set<number>();
    for (const ref of refs) {
      if (!ref.name || seen.has(ref.id)) continue;
      seen.add(ref.id);
      const item = items.get(ref.id);
      if (item) item.count++;
      else items.set(ref.id, { id: ref.id, name: ref.name, logoId: ref.logo?.image_id, count: 1 });
    }
  }
  return [...items.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, LIBRARY_LIST_SIZE);
}

/**
 * Your library's companies (as developer or publisher), franchises, series, engines and keywords,
 * and its pictured characters, each counted by the library games it's in.
 */
export function libraryLists(
  games: readonly IgdbLibraryGame[],
  characters: readonly IgdbLibraryCharacter[] = [],
): LibraryLists {
  const owned = new Set(games.map((g) => g.id));
  const pictured = new Map<number, IgdbLibraryCharacter>();
  for (const c of characters) if (c.mug_shot) pictured.set(c.id, c);
  const perGame = new Map<number, NamedRef[]>();
  for (const c of pictured.values())
    for (const id of c.games ?? [])
      if (owned.has(id))
        perGame.set(id, [...(perGame.get(id) ?? []), { id: c.id, name: c.name, logo: c.mug_shot }]);
  return {
    companies: rankLibrary(
      games.map((g) =>
        (g.involved_companies ?? [])
          .filter((ic) => ic.developer || ic.publisher)
          .flatMap((ic) => (ic.company ? [ic.company] : [])),
      ),
    ),
    franchises: rankLibrary(games.map((g) => g.franchises ?? [])),
    series: rankLibrary(games.map((g) => g.collections ?? [])),
    engines: rankLibrary(games.map((g) => g.game_engines ?? [])),
    keywords: rankLibrary(
      games.map((g) => (g.keywords ?? []).filter((k) => !isBookkeeping(k.name))),
    ),
    characters: rankLibrary([...perGame.values()]),
  };
}

// ---- Also found in ----

/** The kinds Search can find other than games, in tab order. */
export type FoundKind =
  | 'events'
  | 'companies'
  | 'franchises'
  | 'series'
  | 'platforms'
  | 'characters'
  | 'engines'
  | 'genres'
  | 'themes'
  | 'keywords';

/** A kind with matches for what was typed: `count` is what its tab lists (capped at 500 there). */
export interface AlsoFound {
  kind: FoundKind;
  count: number;
}

/** IGDB's answer to buildAlsoFoundQuery. */
export type AlsoFoundAnswer = readonly { name: string; result?: unknown[]; count?: number }[];

/**
 * One multiquery for every other kind's matches. Kinds whose tab lists every hit are counted by
 * IGDB; companies, franchises, series and characters are fetched with their tab's own query, since
 * their tabs leave some hits out (doubled names, nothing a page would list) and only the tab's
 * ranking counts them the same way.
 */
export function buildAlsoFoundQuery(term: string): string {
  return [
    `query events/count "events" { ${eventSearchWhere(term)} };`,
    `query companies "companies" { ${buildCompanySearchQuery(term)} };`,
    `query franchises "franchises" { ${buildCollectionSearchQuery(term)} };`,
    `query collections "series" { ${buildCollectionSearchQuery(term)} };`,
    `query platforms/count "platforms" { ${platformSearchWhere(term)} };`,
    `query characters "characters" { ${buildCharacterSearchQuery(term)} };`,
    `query game_engines/count "engines" { ${nameHasWhere(term)} };`,
    `query keywords/count "keywords" { ${nameHasWhere(term)} };`,
    // Genres and themes are short lists, counted here; asking in the same request keeps a pause
    // in typing on Games at 3 requests (10 parts is IGDB's most for one multiquery).
    `query genres "genres" { ${buildTagListQuery()} };`,
    `query themes "themes" { ${buildTagListQuery()} };`,
  ].join('\n');
}

/** The other kinds with matches, in tab order, each counted as its tab lists them. */
export function alsoFound(answer: AlsoFoundAnswer, term: string): AlsoFound[] {
  const part = (name: string) => answer.find((a) => a.name === name);
  const count = (name: string) => part(name)?.count ?? 0;
  const hits = <T>(name: string) => (part(name)?.result ?? []) as T[];
  const counts: [FoundKind, number][] = [
    ['events', count('events')],
    ['companies', rankCompanies(term, hits<IgdbCompanyHit>('companies')).length],
    ['franchises', rankCollections(term, 'franchise', hits<CollectionHit>('franchises')).length],
    ['series', rankCollections(term, 'series', hits<CollectionHit>('series')).length],
    ['platforms', count('platforms')],
    ['characters', rankCharacters(term, hits<CharacterHit>('characters')).length],
    ['engines', count('engines')],
    ['genres', filterTags(term, hits<Tag>('genres')).length],
    ['themes', filterTags(term, hits<Tag>('themes')).length],
    ['keywords', count('keywords')],
  ];
  return counts.filter(([, n]) => n > 0).map(([kind, n]) => ({ kind, count: n }));
}

interface IgdbCharacter {
  id: number;
  name: string;
  description?: string;
  mug_shot?: { image_id: string };
  games?: (CollectionGame & { version_parent?: number })[];
}

/** A character with its games expanded in place (IGDB's games have no character field to filter on). */
export function buildCharacterQuery(id: number): string {
  return [
    'fields name, description, mug_shot.image_id, games.name, games.cover.image_id,',
    'games.first_release_date, games.game_type, games.game_status, games.version_parent;',
    `where id = ${Math.trunc(id)};`,
  ].join(' ');
}

/** A character's page: its games kept by the series rule. */
export function toCharacterPage(raw: IgdbCharacter): ListPage {
  const games = (raw.games ?? [])
    .filter((g) => COLLECTION_GAME_TYPES.includes(g.game_type ?? 0) && !g.version_parent)
    .map(({ version_parent: _, ...g }) => g);
  return {
    name: raw.name,
    imageId: raw.mug_shot?.image_id,
    image: raw.mug_shot ? 'mug' : null,
    description: raw.description,
    makers: [],
    games: oldestFirst(games),
    total: games.length,
    complete: true,
  };
}

/** Release order: dated games oldest first, then undated ones, then cancelled ones. */
export function oldestFirst<T extends GameSummary & { game_status?: number }>(
  games: readonly T[],
): T[] {
  const group = (g: T) => (g.game_status === CANCELLED ? 2 : g.first_release_date ? 0 : 1);
  return games
    .map((game, index) => ({ game, index }))
    .sort(
      (a, b) =>
        group(a.game) - group(b.game) ||
        (group(a.game) === 0 ? a.game.first_release_date! - b.game.first_release_date! : 0) ||
        a.index - b.index,
    )
    .map((x) => x.game);
}

/** Newest first: undated games (still to come) on top, then newest to oldest, cancelled last. */
export function newestFirst<T extends GameSummary & { game_status?: number }>(
  games: readonly T[],
): T[] {
  const group = (g: T) => (g.game_status === CANCELLED ? 2 : g.first_release_date ? 1 : 0);
  return games
    .map((game, index) => ({ game, index }))
    .sort(
      (a, b) =>
        group(a.game) - group(b.game) ||
        (group(a.game) === 1 ? b.game.first_release_date! - a.game.first_release_date! : 0) ||
        a.index - b.index,
    )
    .map((x) => x.game);
}

/** A game's engines, each linked to its page (unlinked when cached details lack its id). */
export function engineLinks(
  details: Pick<GameDetails, 'game_engines'>,
): { name: string; link: (string | number)[] | null }[] {
  return (details.game_engines ?? []).map((e) => ({
    name: e.name,
    link: e.id ? ['/engine', e.id] : null,
  }));
}

/** A game's genres or themes, each linked to its page (unlinked when cached details lack its id). */
export function tagLinks(
  details: Pick<GameDetails, 'genres' | 'themes'>,
  field: 'genres' | 'themes',
): { name: string; link: (string | number)[] | null }[] {
  const page = field === 'genres' ? '/genre' : '/theme';
  return (details[field] ?? []).map((t) => ({ name: t.name, link: t.id ? [page, t.id] : null }));
}

/** Several queries in one IGDB request (not for its `search` text search, which answers nothing there). */
export function buildMultiquery(
  parts: readonly { endpoint: string; name: string; query: string }[],
): string {
  return parts.map((p) => `query ${p.endpoint} "${p.name}" { ${p.query} };`).join('\n');
}

/** Store and official links worth showing, in this order, with friendlier names. */
/** Other stores, in the order one is picked when there's no PlayStation Store link. */
const OTHER_STORES: [type: string, label: string][] = [
  ['Steam', 'Steam'],
  ['Xbox', 'Xbox Store'],
  ['Nintendo', 'Nintendo eShop'],
  ['Epic', 'Epic Games Store'],
  ['GOG', 'GOG'],
];

/**
 * The official website and the PlayStation Store. Without a PlayStation Store link, one other
 * store instead (Steam first).
 */
export function linksOf(details: GameDetails): { label: string; url: string }[] {
  const find = (type: string, label: string) => {
    const site = details.websites?.find(
      (w) => w.type?.type === type && w.url.startsWith('https://'),
    );
    return site ? { label, url: site.url } : null;
  };
  const official = find('Official Website', 'Official website');
  const store =
    find('Playstation', 'PlayStation Store') ??
    OTHER_STORES.map(([type, label]) => find(type, label)).find((link) => link !== null) ??
    null;
  return [official, store].filter((link) => link !== null);
}

export function buildDetailsQuery(id: number): string {
  return [
    `fields ${SYNC_FIELDS}, platforms.abbreviation, platforms.name, first_release_date,`,
    'artworks.image_id, screenshots.image_id, videos.video_id, videos.name,',
    'game_type, parent_game.name, parent_game.first_release_date, game_engines.id, game_engines.name,',
    'dlcs.name, dlcs.cover.image_id, dlcs.first_release_date,',
    'expansions.name, expansions.cover.image_id, expansions.first_release_date,',
    'rating, rating_count,',
    'collections.id, collections.name, collections.games.name, collections.games.game_type,',
    'collections.games.version_parent,',
    'collections.games.cover.image_id, collections.games.first_release_date,',
    'involved_companies.publisher, involved_companies.company.id, age_ratings.organization.name,',
    // The websites come with SYNC_FIELDS.
    'age_ratings.rating_category.rating, game_modes.name, genres.id, themes.id, themes.name;',
    `where id = ${Math.trunc(id)};`,
    'limit 1;',
  ].join(' ');
}

/**
 * A game's award entries, asked for on their own: if IGDB rejects these fields, only the awards
 * are missing, not the whole page.
 */
/** One edition of a game (Deluxe, Collector's…): its edition name and what it includes. */
export interface Edition {
  id: number;
  name: string;
  summary: string | null;
}

/** A game's editions: IGDB lists each as its own game whose version_parent is the main game. */
export function buildEditionsQuery(id: number): string {
  return `fields name, version_title, summary, first_release_date; where version_parent = ${Math.trunc(id)}; limit 50;`;
}

/** Each edition by its edition title (else its name), oldest first, undated last, then by name. */
export function editionsFrom(
  games: {
    id: number;
    name: string;
    version_title?: string;
    summary?: string;
    first_release_date?: number;
  }[],
): Edition[] {
  return [...games]
    .sort(
      (a, b) =>
        (a.first_release_date ?? Infinity) - (b.first_release_date ?? Infinity) ||
        a.name.localeCompare(b.name),
    )
    .map((g) => ({ id: g.id, name: g.version_title || g.name, summary: g.summary || null }));
}

export function buildGameAwardsQuery(id: number): string {
  return [
    'fields award_entries.winner, award_entries.award_category.name,',
    'award_entries.award_category.award_ceremony.award_series.name,',
    'award_entries.award_category.award_ceremony.event.start_time,',
    'award_entries.award_category.award_ceremony.event.name,',
    'award_entries.award_category.award_category_icon.image_id,',
    'award_entries.award_category.award_category_type.award_category_type_icon.image_id;',
    `where id = ${Math.trunc(id)};`,
    'limit 1;',
  ].join(' ');
}

export type DiscoverKind = 'anticipated' | 'soon' | 'recent';

const DAY = 86_400;

/** How many games each of Search's strips shows. */
export const DISCOVER_STRIP = 10;
/** How many a list opened in full loads at a time ("Load more" adds as many again). */
export const DISCOVER_PAGE = 20;

/**
 * Search's lists before you type, for one platform. Only games people follow on IGDB. `limit`
 * games from `offset`, which skips the ones already loaded, for "Load more".
 */
export function buildDiscoverQuery(
  kind: DiscoverKind,
  platformId: number,
  now: number,
  offset = 0,
  limit = DISCOVER_STRIP,
): string {
  const t = Math.floor(now / 1000);
  const where = [
    `platforms = (${Math.trunc(platformId)})`,
    'version_parent = null',
    'game_type = (0,4,8,9,10,11)',
    'hypes > 0',
  ];
  let sort = 'hypes desc';
  if (kind === 'anticipated') where.push(`first_release_date > ${t}`);
  if (kind === 'soon') {
    // A few more followers, so small indie releases don't fill the list.
    where.push(`first_release_date > ${t}`, `first_release_date < ${t + 60 * DAY}`, 'hypes > 2');
    sort = 'first_release_date asc';
  }
  if (kind === 'recent')
    where.push(`first_release_date < ${t}`, `first_release_date > ${t - 60 * DAY}`);
  return [
    'fields name, cover.image_id, first_release_date, platforms.abbreviation, platforms.name;',
    `where ${where.join(' & ')};`,
    `sort ${sort};`,
    `limit ${Math.min(500, Math.max(1, Math.trunc(limit)))};`,
    `offset ${Math.max(0, Math.trunc(offset))};`,
  ].join(' ');
}

@Injectable({ providedIn: 'root' })
export class IgdbService {
  private readonly auth = inject(AuthService);

  /** The first 30 games for a term. */
  async search(term: string): Promise<GameSearchResult[]> {
    return (await this.searchGames(term, FIRST_GAME_PAGE)).games;
  }

  /** The next 30 games, asking IGDB only when fewer than 30 are left over (nextGamePage). */
  async searchGames(term: string, param: GamePageParam): Promise<GamePage> {
    if (!needsFetch(param)) return nextGamePage(term, param, null);
    const [searchHits, nameHits] = await Promise.allSettled([
      this.query<IgdbGame[]>('games', buildSearchQuery(term, param.offset)),
      this.query<IgdbGame[]>('games', buildNameQuery(term, param.offset)),
    ]);
    // The text search must work; the name search only adds to it.
    if (searchHits.status === 'rejected') throw searchHits.reason;
    const extra = nameHits.status === 'fulfilled' ? nameHits.value : [];
    return nextGamePage(term, param, { search: searchHits.value, name: extra });
  }

  async game(id: number): Promise<GameDetails | null> {
    const games = await this.query<GameDetails[]>('games', buildDetailsQuery(id));
    return games[0] ?? null;
  }

  /** IGDB's events whose name has the term, newest first. */
  async searchEvents(term: string, offset = 0): Promise<EventSummary[]> {
    return this.eventSummaries(buildEventSearchQuery(term, offset));
  }

  /** Developers and publishers whose name has the term, the best-known first. */
  async searchCompanies(term: string): Promise<CompanySummary[]> {
    const hits = await this.query<IgdbCompanyHit[]>('companies', buildCompanySearchQuery(term));
    return rankCompanies(term, hits);
  }

  /** Series or franchises whose name has the term, ranked (rankCollections). */
  async searchCollections(kind: CollectionKind, term: string): Promise<CollectionSummary[]> {
    const hits = await this.query<CollectionHit[]>(
      COLLECTION_ENDPOINT[kind],
      buildCollectionSearchQuery(term),
    );
    return rankCollections(term, kind, hits);
  }

  /** A series or franchise: its name and games, oldest first. Null when IGDB has no such one. */
  async collection(kind: CollectionKind, id: number): Promise<ListPage | null> {
    const parts = await this.multiquery([
      {
        endpoint: COLLECTION_ENDPOINT[kind],
        name: 'info',
        query: `fields name; where id = ${Math.trunc(id)};`,
      },
      { endpoint: 'games', name: 'games', query: buildCollectionGamesQuery(kind, id) },
    ]);
    const info = (parts.get('info') as { name: string }[])[0];
    if (!info) return null;
    const games = oldestFirst(parts.get('games') as CollectionGame[]);
    return { name: info.name, image: null, makers: [], games, total: games.length, complete: true };
  }

  /** A character and its games; null when IGDB has no such one. */
  async character(id: number): Promise<ListPage | null> {
    const [raw] = await this.query<IgdbCharacter[]>('characters', buildCharacterQuery(id));
    return raw ? toCharacterPage(raw) : null;
  }

  /**
   * An engine, how many games it has and, up to 500, the games themselves (oldest first); over
   * 500 they come from engineGames, a page at a time. Null when IGDB has no such engine.
   */
  async engine(id: number): Promise<ListPage | null> {
    const answer = await this.query<{ name: string; result?: unknown[]; count?: number }[]>(
      'multiquery',
      [
        `query game_engines "info" { fields name, description, logo.image_id, companies.name; where id = ${Math.trunc(id)}; };`,
        `query games/count "count" { ${listGamesWhere('game_engines', id)} };`,
      ].join('\n'),
    );
    const info = answer.find((a) => a.name === 'info')?.result?.[0] as
      | {
          name: string;
          description?: string;
          logo?: { image_id: string };
          companies?: { name: string }[];
        }
      | undefined;
    if (!info) return null;
    const total = answer.find((a) => a.name === 'count')?.count ?? 0;
    const complete = total <= ENGINE_ALL_UP_TO;
    const games =
      complete && total
        ? oldestFirst(
            await this.query<CollectionGame[]>(
              'games',
              [
                LIST_GAME_FIELDS,
                listGamesWhere('game_engines', id),
                'sort first_release_date asc;',
                `limit ${ENGINE_ALL_UP_TO};`,
              ].join(' '),
            ),
          )
        : [];
    return {
      name: info.name,
      imageId: info.logo?.image_id,
      image: info.logo ? 'logo' : null,
      description: info.description,
      makers: (info.companies ?? []).map((c) => c.name),
      games,
      total,
      complete,
    };
  }

  /** Every genre or theme, A–Z. */
  async tags(kind: 'genre' | 'theme'): Promise<Tag[]> {
    return this.query<Tag[]>(BROWSE_ENDPOINT[kind], buildTagListQuery());
  }

  /** Keywords whose name has the term, ranked (rankKeywords). */
  async searchKeywords(term: string): Promise<Tag[]> {
    return rankKeywords(term, await this.query<Tag[]>('keywords', buildKeywordSearchQuery(term)));
  }

  /** Your library's lists (libraryLists), one multiquery per batch of ids. */
  async libraryLists(ids: readonly number[]): Promise<LibraryLists> {
    type Part = { name: string; result: unknown[] };
    const answers = await Promise.all(
      libraryIdBatches(ids).map((batch) =>
        this.query<Part[]>('multiquery', buildLibraryQuery(batch)),
      ),
    );
    const part = <T>(name: string) =>
      answers.flatMap((a) => (a.find((p) => p.name === name)?.result ?? []) as T[]);
    return libraryLists(part<IgdbLibraryGame>('games'), part<IgdbLibraryCharacter>('characters'));
  }

  /**
   * IGDB's matches of every other kind for what was typed on the Games tab, and the genre and
   * theme lists; alsoFound counts them.
   */
  async alsoFoundAnswer(term: string): Promise<AlsoFoundAnswer> {
    return this.query<AlsoFoundAnswer>('multiquery', buildAlsoFoundQuery(term));
  }

  /** The consoles with a price table, in its order. */
  async pricedPlatforms(): Promise<PlatformSummary[]> {
    return pricedPlatformRows(
      await this.query<PlatformHit[]>('platforms', buildPricedPlatformsQuery()),
    );
  }

  /**
   * A genre, theme or keyword and how many games it has by the rule; its games come a page at a
   * time (browseGames). Null when IGDB has no such one.
   */
  async browse(kind: BrowseKind, id: number): Promise<ListPage | null> {
    const field = BROWSE_ENDPOINT[kind];
    const answer = await this.query<{ name: string; result?: unknown[]; count?: number }[]>(
      'multiquery',
      [
        `query ${field} "info" { fields name; where id = ${Math.trunc(id)}; };`,
        `query games/count "count" { ${listGamesWhere(field, id)} };`,
      ].join('\n'),
    );
    const info = answer.find((a) => a.name === 'info')?.result?.[0] as { name: string } | undefined;
    if (!info) return null;
    const total = answer.find((a) => a.name === 'count')?.count ?? 0;
    return { name: info.name, image: null, makers: [], games: [], total, complete: false };
  }

  /** 100 of a genre's, theme's or keyword's games from `offset`, in the order picked. */
  async browseGames(
    kind: BrowseKind,
    id: number,
    order: ListOrder,
    offset: number,
  ): Promise<CollectionGame[]> {
    return this.query<CollectionGame[]>(
      'games',
      buildPagedGamesQuery(BROWSE_ENDPOINT[kind], id, order, offset),
    );
  }

  /** 100 of an engine's games from `offset`, sorted by IGDB (newest or oldest first). */
  async engineGames(
    id: number,
    order: 'newest' | 'oldest',
    offset: number,
  ): Promise<CollectionGame[]> {
    return this.query<CollectionGame[]>('games', buildEngineGamesQuery(id, order, offset));
  }

  /** Platforms whose name, abbreviation or other name has the term, ranked (rankPlatforms). */
  async searchPlatforms(term: string): Promise<PlatformSummary[]> {
    return rankPlatforms(
      term,
      await this.query<PlatformHit[]>('platforms', buildPlatformSearchQuery(term)),
    );
  }

  /** Characters whose name has the term, ranked (rankCharacters). */
  async searchCharacters(term: string): Promise<CharacterSummary[]> {
    return rankCharacters(
      term,
      await this.query<CharacterHit[]>('characters', buildCharacterSearchQuery(term)),
    );
  }

  /** Engines whose name has the term, ranked (rankEngines). */
  async searchEngines(term: string): Promise<EngineSummary[]> {
    return rankEngines(
      term,
      await this.query<EngineHit[]>('game_engines', buildEngineSearchQuery(term)),
    );
  }

  /** A platform with its versions; null when IGDB has no such one. */
  async platform(id: number): Promise<PlatformDetails | null> {
    const [raw] = await this.query<IgdbPlatform[]>('platforms', buildPlatformQuery(id));
    return raw ? toPlatformDetails(raw) : null;
  }

  private async multiquery(
    parts: readonly { endpoint: string; name: string; query: string }[],
  ): Promise<Map<string, unknown[]>> {
    const answer = await this.query<{ name: string; result: unknown[] }[]>(
      'multiquery',
      buildMultiquery(parts),
    );
    return new Map(parts.map((p) => [p.name, answer.find((a) => a.name === p.name)?.result ?? []]));
  }

  async upcomingEvents(): Promise<EventSummary[]> {
    return this.eventSummaries(buildUpcomingEventsQuery(Date.now()));
  }

  /** The events a game was shown at. */
  async eventsOf(gameId: number): Promise<EventSummary[]> {
    return this.eventSummaries(buildGameEventsQuery(gameId));
  }

  async company(id: number): Promise<CompanyDetails | null> {
    const companies = await this.query<CompanyDetails[]>('companies', buildCompanyQuery(id));
    return companies[0] ?? null;
  }

  /** The games a company ported or supported. */
  async companyCredits(id: number): Promise<CompanyCredit[]> {
    return this.query<CompanyCredit[]>('involved_companies', buildCompanyCreditsQuery(id));
  }

  async event(id: number): Promise<EventDetails | null> {
    const events = await this.query<EventDetails[]>('events', buildEventQuery(id));
    return events[0] ?? null;
  }

  /** A game's award entries (none when IGDB has none). */
  /** A game's editions, for the game page's Editions section. */
  async editionsOf(id: number): Promise<Edition[]> {
    return editionsFrom(
      await this.query<Parameters<typeof editionsFrom>[0]>('games', buildEditionsQuery(id)),
    );
  }

  async awardsOfGame(id: number): Promise<Pick<GameDetails, 'award_entries'>> {
    const games = await this.query<GameDetails[]>('games', buildGameAwardsQuery(id));
    return games[0] ?? {};
  }

  /** The award ceremony held at an event, with each category's nominees. */
  async awardsOfEvent(id: number): Promise<Pick<EventDetails, 'award_ceremony'>> {
    return eventAwardsFrom(
      () => this.query<AwardEntryHit[]>('award_entries', buildEventAwardEntriesQuery(id)),
      async () => {
        const events = await this.query<EventDetails[]>('events', buildEventAwardsQuery(id));
        return events[0] ?? {};
      },
    );
  }

  private async eventSummaries(query: string): Promise<EventSummary[]> {
    const events = await this.query<IgdbEvent[]>('events', query);
    return events.map(toEventSummary).filter((e) => e !== null);
  }

  async discover(
    kind: DiscoverKind,
    platformId: number,
    offset = 0,
    limit = DISCOVER_STRIP,
  ): Promise<GameSearchResult[]> {
    const games = await this.query<IgdbGame[]>(
      'games',
      buildDiscoverQuery(kind, platformId, Date.now(), offset, limit),
    );
    return games.map(toSearchResult);
  }

  private async query<T>(endpoint: string, query: string): Promise<T> {
    const res = await fetch('/api/igdb', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await this.auth.idToken()}`,
      },
      body: JSON.stringify({ endpoint, query }),
    });
    if (!res.ok) throw new Error(`IGDB request failed (${res.status})`);
    return res.json() as Promise<T>;
  }
}
