// Trophy groups (2026-12-08): PlayStation splits a game's trophy list into groups, the base game
// ("default") then one per add-on. It never says which groups are paid DLC and which are free
// updates (New Game+ and the like), so:
// - A group belongs to a DLC you track only by your pick on the DLC's page, else when its name
//   matches the DLC's. Every other group is the base game's, updates included.
// - A Completed base game is dated by the latest "last earned" of its own groups, a Completed
//   DLC by its group's. Kept in step by the sync, never when you set the date yourself.
// - The groups are read only for lists with new trophies, of Completed games and of main games of
//   DLC you own (every list of those: a PS4 and a PS5 one, say).
// - A game with more than one list keeps the others (PlaystationData.otherLists). A DLC takes its
//   group from whichever list it got furthest on (its main game done on PS4, the DLC on PS5).
// No network or database here, so it's easy to test.
import type {
  PlaystationData,
  TrackedGame,
  TrophyCounts,
  TrophyGroupData,
  TrophyProgress,
} from './models.js';
import { comparableName } from './psn-match.js';
import { rankTrophyLists, type TrophyListData } from './psn-sync.js';

const BASE = 'default';

/** What's left of a name once the words it starts with in common with the main game's are cut. */
function afterShared(name: string, parent: string): string {
  const words = name.split(' ');
  const parentWords = parent.split(' ');
  let i = 0;
  while (i < words.length && i < parentWords.length && words[i] === parentWords[i]) i++;
  return words.slice(i).join(' ');
}

/**
 * Whether a trophy group is this DLC, by name: the same name, or the same once the start they
 * share with the main game's name is cut ("DOOM: The Dark Ages | Revelations" is "Revelations").
 */
export function matchesDlc(
  groupName: string,
  dlc: Pick<TrackedGame, 'name' | 'parentName'>,
): boolean {
  const group = comparableName(groupName);
  const name = comparableName(dlc.name);
  if (!group || !name) return false;
  if (group === name) return true;
  const parent = comparableName(dlc.parentName ?? '');
  const groupRest = afterShared(group, parent);
  const nameRest = afterShared(name, parent);
  return !!groupRest && !!nameRest && groupRest === nameRest;
}

type Claimant = Pick<
  TrackedGame,
  'igdbId' | 'name' | 'parentName' | 'trophyGroupId' | 'trophyGroupBy' | 'trophyGroupList'
>;

/** A pick made on another list than `listId`: it doesn't hold there. */
const pickedElsewhere = (dlc: Claimant, listId: string | undefined) =>
  !!listId && !!dlc.trophyGroupId && !!dlc.trophyGroupList && dlc.trophyGroupList !== listId;

/**
 * Which DLC each add-on group of a list is (group id → DLC's IGDB id). Your picks first ("None"
 * takes nothing; a pick made on another list than `listId` is left out there, and that DLC is
 * matched by name), then name matches; a group goes to one DLC (the longer name, then the lower
 * id) and a DLC takes one group. The base game's group is never a DLC's.
 */
export function groupOwners(
  groups: readonly TrophyGroupData[],
  dlcs: readonly Claimant[],
  listId?: string,
): Map<string, number> {
  const owners = new Map<string, number>();
  const ids = new Set(groups.map((g) => g.id));
  const placed = new Set<number>();
  for (const dlc of dlcs) {
    if (dlc.trophyGroupBy !== 'manual' || pickedElsewhere(dlc, listId)) continue;
    placed.add(dlc.igdbId);
    const id = dlc.trophyGroupId;
    if (id && id !== BASE && ids.has(id) && !owners.has(id)) owners.set(id, dlc.igdbId);
  }
  const ranked = dlcs
    .filter((d) => !placed.has(d.igdbId))
    .sort(
      (a, b) =>
        comparableName(b.name).length - comparableName(a.name).length || a.igdbId - b.igdbId,
    );
  for (const group of groups) {
    if (group.id === BASE || owners.has(group.id)) continue;
    const dlc = ranked.find((d) => !placed.has(d.igdbId) && matchesDlc(group.name, d));
    if (!dlc) continue;
    owners.set(group.id, dlc.igdbId);
    placed.add(dlc.igdbId);
  }
  return owners;
}

const total = (c: TrophyCounts) => c.bronze + c.silver + c.gold + c.platinum;

/**
 * A DLC's trophy group and the list it's in. Picked on a list that's still there: that group on
 * that list. Otherwise, of its main game's lists (the one shown, then the others), the one where
 * its group (groupOwners) has the most earned; on a tie the earlier one, so the list shown wins.
 * Null without one.
 */
export function dlcGroupIn(
  main: PlaystationData,
  dlcId: number,
  dlcs: readonly Claimant[],
): { group: TrophyGroupData; list: TrophyProgress } | null {
  const lists = [{ trophies: main.trophies, groups: main.groups }, ...(main.otherLists ?? [])];
  const pick = dlcs.find((d) => d.igdbId === dlcId);
  const pickedOn = lists.find(
    (l) =>
      pick?.trophyGroupBy === 'manual' &&
      !!pick.trophyGroupList &&
      l.trophies?.listId === pick.trophyGroupList,
  );
  let best: { group: TrophyGroupData; list: TrophyProgress } | null = null;
  for (const list of pickedOn ? [pickedOn] : lists) {
    if (!list.trophies || !list.groups?.length) continue;
    const owners = groupOwners(list.groups, dlcs, list.trophies.listId);
    const group = list.groups.find((g) => owners.get(g.id) === dlcId);
    if (group && (!best || total(group.earned) > total(best.group.earned))) {
      best = { group, list: list.trophies };
    }
  }
  return best;
}

/** The groups stored for one of a game's lists (the one shown or another), and when read. */
export function storedGroups(
  data: PlaystationData | null | undefined,
  listId: string,
): { groups?: TrophyGroupData[]; readFor?: string } {
  const list =
    data?.trophies?.listId === listId
      ? { groups: data.groups, groupsReadFor: data.groupsReadFor }
      : data?.otherLists?.find((o) => o.trophies.listId === listId);
  if (!list) return {};
  return {
    ...(list.groups ? { groups: list.groups } : {}),
    ...(list.groupsReadFor ? { readFor: list.groupsReadFor } : {}),
  };
}

/**
 * A DLC whose trophies are its main game's: none yet, or a group of its main game's list. Not a
 * game, nor a DLC PlayStation knows on its own (a standalone expansion with its own list).
 */
export function trophiesFromMain(game: Pick<TrackedGame, 'parentId' | 'playstation'>): boolean {
  if (game.parentId == null) return false;
  const trophies = game.playstation?.trophies;
  return !trophies || trophies.groupId != null;
}

/** When a trophy in this group was last earned; null when none is. */
export function groupFinishedAt(group: TrophyGroupData): number | null {
  return total(group.earned) > 0 ? group.lastEarnedAt : null;
}

/** When the base game's last trophy was earned: its own groups (not a DLC's), updates included. */
export function baseFinishedAt(
  groups: readonly TrophyGroupData[],
  owners: ReadonlyMap<string, number>,
): number | null {
  let latest: number | null = null;
  for (const group of groups) {
    if (owners.has(group.id)) continue;
    const at = groupFinishedAt(group);
    if (at !== null && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

/** A DLC's trophies: its group's progress, in its main game's list. */
export function dlcTrophies(group: TrophyGroupData, list: TrophyProgress): TrophyProgress {
  return {
    earned: { ...group.earned },
    defined: { ...group.defined },
    progress: group.progress,
    lastEarnedAt: group.lastEarnedAt,
    platform: list.platform,
    ...(list.listId ? { listId: list.listId } : {}),
    ...(list.serviceName ? { serviceName: list.serviceName } : {}),
    groupId: group.id,
  };
}

/**
 * The completion date trophies give a game, when it should change: Completed, not set by you,
 * and different. Null otherwise.
 */
export function trophyCompletedAt(
  game: Pick<TrackedGame, 'status' | 'completedAt' | 'completedAtManual'>,
  at: number | null,
): number | null {
  if (game.status !== 'completed' || game.completedAtManual || at === null) return null;
  return at === game.completedAt ? null : at;
}

/**
 * The date trophies give a game, worked out as the sync does it (for the page, before a sync):
 * a game with groups of its own by them, a DLC by its group of its main game's. Null when they
 * give none (no groups read, nothing earned).
 */
export function trophyDateOf(game: TrackedGame, library: readonly TrackedGame[]): number | null {
  const own = game.playstation?.groups;
  if (own?.length) {
    return baseFinishedAt(
      own,
      groupOwners(
        own,
        library.filter((g) => g.parentId === game.igdbId),
        game.playstation?.trophies?.listId,
      ),
    );
  }
  if (game.parentId == null) return null;
  const main = library.find((g) => g.igdbId === game.parentId)?.playstation;
  const dlcs = library.filter((g) => g.parentId === game.parentId);
  const found = main ? dlcGroupIn(main, game.igdbId, dlcs) : null;
  return found ? groupFinishedAt(found.group) : null;
}

/** A trophy list whose groups the sync asks PlayStation for; `names` when they're asked too. */
export interface GroupRead {
  igdbId: number;
  listId: string;
  serviceName: 'trophy' | 'trophy2';
  names: boolean;
}

/**
 * Lists read for groups in one sync, at most: the first sync reads a whole Completed tab, so it's
 * spread over several syncs (2 requests a list) rather than one run that may never finish.
 */
export const MAX_GROUP_READS = 40;

/**
 * The lists to read groups for: the list shown (pickTrophyList) of each Completed game, and every
 * list of each main game of a DLC you own, when it has new trophies since its groups were last
 * read (storedGroups). Names again only when its trophy count changed (an update added a group).
 * At most `max`, the latest trophies first; the others are read by a later sync.
 */
export function listsToRead(
  library: readonly TrackedGame[],
  listsByGame: ReadonlyMap<number, readonly string[]>,
  lists: readonly TrophyListData[],
  max = MAX_GROUP_READS,
): GroupRead[] {
  const listById = new Map(lists.map((l) => [l.npCommunicationId, l]));
  const ownedDlcOf = new Set(
    library.filter((g) => g.parentId != null && g.status !== 'wishlist').map((g) => g.parentId!),
  );
  const reads: (GroupRead & { updated: string })[] = [];
  for (const game of library) {
    if (game.status !== 'completed' && !ownedDlcOf.has(game.igdbId)) continue;
    const gameLists = (listsByGame.get(game.igdbId) ?? [])
      .map((id) => listById.get(id))
      .filter((l) => l !== undefined);
    const ranked = rankTrophyLists(gameLists, game.myPlatform);
    for (const list of ownedDlcOf.has(game.igdbId) ? ranked : ranked.slice(0, 1)) {
      const stored = storedGroups(game.playstation, list.npCommunicationId);
      if (stored.groups && stored.readFor === list.lastUpdatedDateTime) continue;
      const storedDefined = (stored.groups ?? []).reduce((sum, g) => sum + total(g.defined), 0);
      reads.push({
        igdbId: game.igdbId,
        listId: list.npCommunicationId,
        serviceName:
          list.npServiceName ??
          (list.trophyTitlePlatform.toUpperCase().includes('PS5') ? 'trophy2' : 'trophy'),
        names: !stored.groups?.length || storedDefined !== total(list.definedTrophies),
        updated: list.lastUpdatedDateTime ?? '',
      });
    }
  }
  return reads
    .sort((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, max)
    .map(({ updated: _, ...read }) => read);
}

/**
 * A list's groups, from PlayStation's per-group earnings and the groups' names and counts:
 * the base game first, then by id; an unnamed group is "Game" or "Add-on N", as on the Trophies page.
 */
export function groupsFrom(
  earnings: readonly {
    trophyGroupId: string;
    progress: number;
    earnedTrophies: TrophyCounts;
    lastUpdatedDateTime?: string;
  }[],
  named: readonly {
    trophyGroupId: string;
    trophyGroupName?: string;
    definedTrophies: TrophyCounts;
  }[],
): TrophyGroupData[] {
  const byId = new Map(named.map((g) => [g.trophyGroupId, g]));
  const sorted = [...earnings].sort((a, b) =>
    a.trophyGroupId === BASE
      ? -1
      : b.trophyGroupId === BASE
        ? 1
        : a.trophyGroupId.localeCompare(b.trophyGroupId),
  );
  return sorted.map((e, i) => {
    const info = byId.get(e.trophyGroupId);
    const at = e.lastUpdatedDateTime ? Date.parse(e.lastUpdatedDateTime) : NaN;
    return {
      id: e.trophyGroupId,
      name: info?.trophyGroupName?.trim() || (e.trophyGroupId === BASE ? 'Game' : `Add-on ${i}`),
      earned: { ...e.earnedTrophies },
      defined: info ? { ...info.definedTrophies } : { bronze: 0, silver: 0, gold: 0, platinum: 0 },
      progress: e.progress,
      lastEarnedAt: Number.isNaN(at) ? null : at,
    };
  });
}
