// What the PlayStation sync writes onto library games. No network or database here, so it's easy
// to test. The rules (2026-11-14):
// - Playtime from PlayStation replaces what's stored, but only when PlayStation has some (above
//   0). The hours you typed in are kept in hoursPlayedManual the first time they're replaced.
// - A game that's no longer matched loses its PlayStation block, never its hours.
// - Nothing changes when nothing changed (no writes, no "updated" churn).
import type {
  OtherTrophyList,
  PlaystationData,
  PsnLink,
  TrackedGame,
  TrophyCounts,
  TrophyGroupData,
  TrophyProgress,
} from './models.js';
import type { PsnGame, PsnMatch } from './psn-match.js';
import {
  baseFinishedAt,
  dlcGroupIn,
  dlcTrophies,
  groupFinishedAt,
  groupOwners,
  storedGroups,
  trophyCompletedAt,
} from './psn-groups.js';

/** A trophy list as psn-api returns it (the parts the sync uses). */
export interface TrophyListData {
  npCommunicationId: string;
  trophyTitlePlatform: string;
  progress: number;
  definedTrophies: TrophyCounts;
  earnedTrophies: TrophyCounts;
  lastUpdatedDateTime?: string;
  /** "trophy" for PS4 lists, "trophy2" for PS5 ones: needed to ask for a list's trophies. */
  npServiceName?: 'trophy' | 'trophy2';
}

/** Minutes are what's shown, so smaller differences don't count as a change. */
const SAME_HOURS = 1 / 120;

/**
 * Of a game's trophy lists (a PS4 and a PS5 one, say), the one shown: the one for your platform,
 * else the furthest along (then the latest).
 */
export function pickTrophyList(
  lists: readonly TrophyListData[],
  myPlatform: string,
): TrophyListData | null {
  return rankTrophyLists(lists, myPlatform)[0] ?? null;
}

/** 1 when a list ("PS5", "PS5,PSPC"…) is for your platform, else 0. */
function forPlatform(listPlatform: string, myPlatform: string): number {
  // Whole names: "PS5,PSPC" is a PS5 list (PSPC is Sony's own PC port, not "pc").
  return Number(listPlatform.toUpperCase().split(',').includes(myPlatform.toUpperCase()));
}

/** A game's trophy lists in the order the one shown is picked by: it first, then the others. */
export function rankTrophyLists(
  lists: readonly TrophyListData[],
  myPlatform: string,
): TrophyListData[] {
  const forMine = (list: TrophyListData) => forPlatform(list.trophyTitlePlatform, myPlatform);
  return [...lists].sort(
    (a, b) =>
      forMine(b) - forMine(a) ||
      b.progress - a.progress ||
      (b.lastUpdatedDateTime ?? '').localeCompare(a.lastUpdatedDateTime ?? ''),
  );
}

/**
 * A game's stored lists put in the order the sync would for this platform (rankTrophyLists), so
 * changing My platform shows its list at once. Null when it has one list, or the order stands.
 */
export function listsForPlatform(
  data: PlaystationData | null | undefined,
  myPlatform: string,
): PlaystationData | null {
  if (!data?.trophies || !data.otherLists?.length) return null;
  const lists: OtherTrophyList[] = [
    {
      trophies: data.trophies,
      ...(data.groups ? { groups: data.groups } : {}),
      ...(data.groupsReadFor ? { groupsReadFor: data.groupsReadFor } : {}),
    },
    ...data.otherLists,
  ];
  const forMine = (l: OtherTrophyList) => forPlatform(l.trophies.platform, myPlatform);
  const ranked = [...lists].sort(
    (a, b) =>
      forMine(b) - forMine(a) ||
      b.trophies.progress - a.trophies.progress ||
      (b.trophies.lastEarnedAt ?? -Infinity) - (a.trophies.lastEarnedAt ?? -Infinity),
  );
  if (ranked[0] === lists[0]) return null;
  const [shown, ...others] = ranked;
  // In the order psnUpdates writes it, so the next sync sees no change.
  return {
    playSeconds: data.playSeconds,
    firstPlayedAt: data.firstPlayedAt,
    lastPlayedAt: data.lastPlayedAt,
    trophies: shown.trophies,
    ...(shown.groups ? { groups: shown.groups } : {}),
    ...(shown.groups && shown.groupsReadFor ? { groupsReadFor: shown.groupsReadFor } : {}),
    otherLists: others,
    syncedAt: data.syncedAt,
  };
}

function trophiesOf(list: TrophyListData | null): TrophyProgress | null {
  if (!list) return null;
  const at = list.lastUpdatedDateTime ? Date.parse(list.lastUpdatedDateTime) : NaN;
  return {
    earned: { ...list.earnedTrophies },
    defined: { ...list.definedTrophies },
    progress: list.progress,
    lastEarnedAt: Number.isNaN(at) ? null : at,
    platform: list.trophyTitlePlatform,
    listId: list.npCommunicationId,
    ...(list.npServiceName ? { serviceName: list.npServiceName } : {}),
  };
}

/** The block's content without when it was written, to see whether anything changed. */
const content = (data: PlaystationData | null | undefined) =>
  data ? JSON.stringify({ ...data, syncedAt: 0 }) : null;

export type PsnGameUpdate = Partial<TrackedGame>;

/** Your PlayStation time as hours, onto `update`, when it changed (games and DLC alike). */
function hoursUpdate(game: TrackedGame, data: PlaystationData, update: PsnGameUpdate): void {
  if (data.playSeconds <= 0) return;
  // Whole minutes, rounded down, as PlayStation itself shows it ("113h 9m" for 113:09:33).
  const hours = Math.floor(data.playSeconds / 60) / 60;
  const had = game.hoursPlayed ?? null;
  if (had === null || Math.abs(had - hours) >= SAME_HOURS) {
    update.hoursPlayed = hours;
    // The first time PlayStation replaces hours you typed in, keep yours.
    if (had !== null && game.hoursPlayedManual == null && !game.playstation?.playSeconds) {
      update.hoursPlayedManual = had;
    }
  }
}

/**
 * The updates for each library game (by IGDB id), only for games where something changed.
 * `matches` are the PlayStation games' library games; `listsByGame` each library game's trophy
 * lists (ids, looked up in `lists`); `groupsByList` the trophy groups just read, by list id (a
 * game whose list wasn't read keeps the groups it has).
 *
 * A DLC that PlayStation doesn't know on its own gets its main game's time and its own trophy
 * group (rules in psn-groups.ts), when its main game is in the library with PlayStation data.
 * Completed games and DLC are dated by their trophies, unless you set the date.
 */
export function psnUpdates(
  library: readonly TrackedGame[],
  games: readonly PsnGame[],
  matches: readonly PsnMatch[],
  lists: readonly TrophyListData[],
  listsByGame: ReadonlyMap<number, readonly string[]>,
  now: number,
  groupsByList: ReadonlyMap<string, TrophyGroupData[]> = new Map(),
): Map<number, PsnGameUpdate> {
  const gameByConcept = new Map(games.map((g) => [g.conceptId, g]));
  const listById = new Map(lists.map((l) => [l.npCommunicationId, l]));
  const updates = new Map<number, PsnGameUpdate>();
  /** Each game's PlayStation data as it is after this sync, for its DLC. */
  const dataOf = new Map<number, PlaystationData>();
  const dlcOf = (id: number) => library.filter((g) => g.parentId === id);
  const onItsOwn: TrackedGame[] = [];

  for (const game of library) {
    const played = matches
      .filter((m) => m.igdbId === game.igdbId)
      .map((m) => gameByConcept.get(m.conceptId))
      .filter((g) => g !== undefined);
    const gameLists = (listsByGame.get(game.igdbId) ?? [])
      .map((id) => listById.get(id))
      .filter((l) => l !== undefined);

    if (!played.length && !gameLists.length) {
      // A DLC PlayStation doesn't know on its own: from its main game, below.
      if (game.parentId != null) {
        onItsOwn.push(game);
        continue;
      }
      // No longer on your PlayStation (unmatched): drop the block, keep the hours.
      if (game.playstation) updates.set(game.igdbId, { playstation: null });
      continue;
    }

    const firsts = played.map((g) => g.firstPlayedAt).filter((t) => t !== null);
    const lasts = played.map((g) => g.lastPlayedAt).filter((t) => t !== null);
    const [shown = null, ...others] = rankTrophyLists(gameLists, game.myPlatform);
    // Each list's groups: just read, else stored for that very list (never another list's).
    const groupsOf = (list: TrophyListData) => {
      const fresh = groupsByList.get(list.npCommunicationId);
      return fresh
        ? { groups: fresh, readFor: list.lastUpdatedDateTime }
        : storedGroups(game.playstation, list.npCommunicationId);
    };
    const { groups, readFor } = shown ? groupsOf(shown) : {};
    const otherLists: OtherTrophyList[] = others.map((list) => {
      const other = groupsOf(list);
      return {
        trophies: trophiesOf(list)!,
        ...(other.groups ? { groups: other.groups } : {}),
        ...(other.groups && other.readFor ? { groupsReadFor: other.readFor } : {}),
      };
    });
    const data: PlaystationData = {
      playSeconds: played.reduce((sum, g) => sum + g.playSeconds, 0),
      firstPlayedAt: firsts.length ? Math.min(...firsts) : null,
      lastPlayedAt: lasts.length ? Math.max(...lasts) : null,
      trophies: trophiesOf(shown),
      ...(groups ? { groups } : {}),
      ...(groups && readFor ? { groupsReadFor: readFor } : {}),
      ...(otherLists.length ? { otherLists } : {}),
      syncedAt: now,
    };
    dataOf.set(game.igdbId, data);

    const update: PsnGameUpdate = {};
    if (content(data) !== content(game.playstation)) update.playstation = data;
    // Dated by its last trophy (its own groups, not its DLC's), unless you set the date.
    const byTrophies = groups
      ? baseFinishedAt(groups, groupOwners(groups, dlcOf(game.igdbId), shown?.npCommunicationId))
      : null;
    const trophyDate = trophyCompletedAt(game, byTrophies);
    if (trophyDate !== null) update.completedAt = trophyDate;
    // Added straight to Completed, before PlayStation was read: it got the day it was added.
    // Now that PlayStation says when it was last played, that's its date.
    if (
      byTrophies === null &&
      !game.completedAtManual &&
      game.status === 'completed' &&
      game.completedAt != null &&
      game.completedAt === game.addedAt &&
      data.lastPlayedAt !== null &&
      data.lastPlayedAt !== game.completedAt
    ) {
      update.completedAt = data.lastPlayedAt;
    }
    hoursUpdate(game, data, update);
    if (Object.keys(update).length) updates.set(game.igdbId, update);
  }

  // DLC: its main game's time, and its own trophy group. None while it's only wishlisted, or
  // when its main game isn't in the library with PlayStation data.
  for (const game of onItsOwn) {
    const main = dataOf.get(game.parentId!);
    if (!main || game.status === 'wishlist') {
      if (game.playstation) updates.set(game.igdbId, { playstation: null });
      continue;
    }
    // Its group, on whichever of its main game's lists it got furthest.
    const mine = dlcGroupIn(main, game.igdbId, dlcOf(game.parentId!));
    const data: PlaystationData = {
      playSeconds: main.playSeconds,
      firstPlayedAt: main.firstPlayedAt,
      lastPlayedAt: main.lastPlayedAt,
      trophies: mine ? dlcTrophies(mine.group, mine.list) : null,
      syncedAt: now,
    };
    const update: PsnGameUpdate = {};
    if (content(data) !== content(game.playstation)) update.playstation = data;
    const trophyDate = trophyCompletedAt(game, mine ? groupFinishedAt(mine.group) : null);
    if (trophyDate !== null) update.completedAt = trophyDate;
    hoursUpdate(game, data, update);
    if (Object.keys(update).length) updates.set(game.igdbId, update);
  }
  return updates;
}

/** A library game with a Platinum on PlayStation that isn't Completed with Platinum yet. */
export interface PlatinumMove {
  igdbId: number;
  /** The trophy list with the Platinum, to ask when it was earned. */
  listId: string;
  serviceName: 'trophy' | 'trophy2';
  /** It isn't Completed yet: it moves there (otherwise only its completion goes up to Platinum). */
  completes: boolean;
  /**
   * It's Completed but has no completed date (added from PlayStation with its Platinum): it gets
   * the Platinum's date, quietly (no notification).
   */
  dates: boolean;
}

/**
 * The games a Platinum completes: any of their trophy lists has the Platinum earned, and they
 * aren't Completed with Platinum yet, or are but without a completed date. DLC has no Platinum,
 * so it never shows up here.
 */
export function platinumMoves(
  library: readonly TrackedGame[],
  lists: readonly TrophyListData[],
  listsByGame: ReadonlyMap<number, readonly string[]>,
): PlatinumMove[] {
  const listById = new Map(lists.map((l) => [l.npCommunicationId, l]));
  const moves: PlatinumMove[] = [];
  for (const game of library) {
    const dates = game.status === 'completed' && game.completedAt == null;
    if (game.status === 'completed' && game.completion === 'platinum' && !dates) continue;
    const withPlatinum = (listsByGame.get(game.igdbId) ?? [])
      .map((id) => listById.get(id))
      .filter((l) => l !== undefined && l.earnedTrophies.platinum > 0);
    const list = pickTrophyList(withPlatinum as TrophyListData[], game.myPlatform);
    if (!list) continue;
    moves.push({
      igdbId: game.igdbId,
      listId: list.npCommunicationId,
      serviceName:
        list.npServiceName ?? (/PS5/i.test(list.trophyTitlePlatform) ? 'trophy2' : 'trophy'),
      completes: game.status !== 'completed',
      dates,
    });
  }
  return moves;
}

/**
 * What a Platinum changes on a game: Completed, with Platinum, completed the day the Platinum was
 * earned (`platinumAt`), no longer Playing. Already Completed: only how far you got, and its date
 * if it has none.
 */
export function platinumUpdate(game: TrackedGame, platinumAt: number, now: number): PsnGameUpdate {
  if (game.status === 'completed') {
    return {
      completion: 'platinum',
      ...(game.completedAt == null && !game.completedAtManual
        ? { completedAt: platinumAt, purchasedAt: game.purchasedAt ?? platinumAt }
        : {}),
      updatedAt: now,
    };
  }
  return {
    status: 'completed',
    completion: 'platinum',
    completedAt: platinumAt,
    purchasedAt: game.purchasedAt ?? platinumAt,
    // A date you set when it was Completed before isn't this completion's.
    ...(game.completedAtManual ? { completedAtManual: false } : {}),
    ...(game.playing ? { playing: false } : {}),
    updatedAt: now,
  };
}

/** After this long without a sync that worked, you're told (when it isn't the sign-in). */
export const SYNC_ALERT_AFTER_MS = 24 * 3_600_000;

/**
 * Whether a failed sync should tell you: once per outage, right away when the sign-in needs a
 * new token, else once it hasn't worked for a day (one bad hour isn't worth a notification).
 */
export function shouldAlert(
  before: { alertedAt?: number | null; lastOkAt?: number | null } | undefined,
  needsToken: boolean,
  now: number,
): boolean {
  if (before?.alertedAt) return false;
  if (needsToken) return true;
  return !!before?.lastOkAt && now - before.lastOkAt >= SYNC_ALERT_AFTER_MS;
}

/** The link with its PS Plus membership set, or null when it already says so. */
export function withPlus(link: PsnLink, isPlus: boolean): PsnLink | null {
  return link.plus === isPlus ? null : { ...link, plus: isPlus };
}
