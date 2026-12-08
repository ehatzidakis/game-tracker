import {
  baseFinishedAt,
  dlcGroupIn,
  dlcTrophies,
  groupFinishedAt,
  groupOwners,
  groupsFrom,
  listsToRead,
  matchesDlc,
  storedGroups,
  trophiesFromMain,
  trophyCompletedAt,
  trophyDateOf,
} from '../../../api/_lib/psn-groups.js';
import type { TrophyListData } from '../../../api/_lib/psn-sync.js';
import type {
  PlaystationData,
  TrackedGame,
  TrophyCounts,
  TrophyGroupData,
  TrophyProgress,
} from '../../../api/_lib/models.js';

const counts = (bronze = 0): TrophyCounts => ({ bronze, silver: 0, gold: 0, platinum: 0 });
const group = (id: string, name: string, earned: number, lastEarnedAt: number | null) =>
  ({
    id,
    name,
    earned: counts(earned),
    defined: counts(10),
    progress: earned * 10,
    lastEarnedAt,
  }) satisfies TrophyGroupData;
const doom = { parentName: 'DOOM: The Dark Ages' };

describe('which DLC a trophy group is', () => {
  it('matches by name, with or without the main game’s name in front', () => {
    const revelations = 'DOOM: The Dark Ages | Revelations';
    expect(matchesDlc(revelations, { name: 'Revelations', ...doom })).toBe(true);
    expect(matchesDlc(revelations, { name: 'DOOM: The Dark Ages – Revelations', ...doom })).toBe(
      true,
    );
    expect(matchesDlc(revelations, { name: 'Season Pass', ...doom })).toBe(false);
    // Only the start they share is left out: "Cronos" here.
    const cronos = { parentName: 'Cronos: The New Dawn' };
    expect(matchesDlc('Cronos: Lazarus', { name: 'Lazarus', ...cronos })).toBe(true);
    expect(
      matchesDlc('Cronos: Lazarus', { name: 'Cronos: The New Dawn – Lazarus', ...cronos }),
    ).toBe(true);
    expect(matchesDlc('Cronos: The New Dawn', { name: 'Lazarus', ...cronos })).toBe(false);
  });

  it('gives a group to at most one DLC: your pick first, then a name match, never the base group', () => {
    const groups = [
      group('default', 'DOOM: The Dark Ages', 30, 1),
      group('001', 'DOOM: The Dark Ages | Revelations', 3, 2),
      group('002', 'New Game+', 2, 3),
    ];
    const revelations = { igdbId: 10, name: 'Revelations', ...doom };
    expect([...groupOwners(groups, [revelations])]).toEqual([['001', 10]]);
    // Your pick wins over the name match.
    const picked = {
      igdbId: 11,
      name: 'Other',
      ...doom,
      trophyGroupId: '001',
      trophyGroupBy: 'manual' as const,
    };
    expect([...groupOwners(groups, [revelations, picked])]).toEqual([['001', 11]]);
    // "None": no group, even when the name matches.
    const none = { ...revelations, trophyGroupId: null, trophyGroupBy: 'manual' as const };
    expect(groupOwners(groups, [none]).size).toBe(0);
    // Two DLC claiming one group: the longer name wins.
    const longer = { igdbId: 12, name: 'DOOM: The Dark Ages – Revelations', ...doom };
    expect([...groupOwners(groups, [revelations, longer])]).toEqual([['001', 12]]);
    // The base group is never a DLC's, even when picked.
    const base = { ...picked, trophyGroupId: 'default' };
    expect(groupOwners(groups, [base]).size).toBe(0);
  });
});

describe('the dates trophy groups give', () => {
  it('dates the base game by its own groups, updates included, DLC groups left out', () => {
    expect(baseFinishedAt([group('default', 'Game', 30, 100)], new Map())).toBe(100);
    const groups = [
      group('default', 'Game', 30, 100),
      group('001', 'Revelations', 3, 300),
      group('002', 'New Game+', 2, 200),
    ];
    expect(baseFinishedAt(groups, new Map())).toBe(300);
    expect(baseFinishedAt(groups, new Map([['001', 10]]))).toBe(200);
  });

  it('never dates by a group with nothing earned, whatever PlayStation says it updated', () => {
    const groups = [group('default', 'Game', 30, 100), group('002', 'New Game+', 0, 500)];
    expect(baseFinishedAt(groups, new Map())).toBe(100);
    expect(groupFinishedAt(group('001', 'Revelations', 0, 500))).toBeNull();
    expect(groupFinishedAt(group('001', 'Revelations', 3, 500))).toBe(500);
    expect(baseFinishedAt([group('default', 'Game', 0, 100)], new Map())).toBeNull();
  });

  it('moves only a Completed game’s date, and never one you set', () => {
    const completed = { status: 'completed' as const, completedAt: 100 };
    expect(trophyCompletedAt(completed, 300)).toBe(300);
    expect(trophyCompletedAt(completed, 100)).toBeNull();
    expect(trophyCompletedAt({ ...completed, completedAtManual: true }, 300)).toBeNull();
    expect(trophyCompletedAt({ status: 'backlog', completedAt: null }, 300)).toBeNull();
    expect(trophyCompletedAt(completed, null)).toBeNull();
  });

  it('gives the page the date the sync gives: a game its own groups’, a DLC its group’s', () => {
    const main = {
      igdbId: 1,
      name: 'DOOM: The Dark Ages',
      status: 'completed',
      playstation: {
        playSeconds: 0,
        firstPlayedAt: null,
        lastPlayedAt: null,
        trophies: {
          earned: counts(35),
          defined: counts(30),
          progress: 100,
          lastEarnedAt: 300,
          platform: 'PS5',
          listId: 'L1',
        },
        groups: [
          group('default', 'DOOM: The Dark Ages', 30, 100),
          group('001', 'DOOM: The Dark Ages | Revelations', 3, 300),
          group('002', 'New Game+', 2, 200),
        ],
        syncedAt: 0,
      },
    } as unknown as TrackedGame;
    const dlc = { igdbId: 10, name: 'Revelations', ...doom, parentId: 1 } as TrackedGame;
    expect(trophyDateOf(main, [main, dlc])).toBe(200);
    expect(trophyDateOf(dlc, [main, dlc])).toBe(300);
    // No DLC tracked: every group is the game's.
    expect(trophyDateOf(main, [main])).toBe(300);
    // Without groups read, or its main game, trophies give no date.
    expect(trophyDateOf(dlc, [dlc])).toBeNull();
    expect(trophyDateOf({ ...main, playstation: undefined } as TrackedGame, [])).toBeNull();
    // Groups with nothing earned give none either.
    const nothing = {
      ...main,
      playstation: { ...main.playstation!, groups: [group('default', 'Game', 0, 100)] },
    } as TrackedGame;
    expect(trophyDateOf(nothing, [nothing])).toBeNull();
  });

  it('shows a DLC its own group of its main game’s list', () => {
    const list: TrophyProgress = {
      earned: counts(33),
      defined: counts(40),
      progress: 80,
      lastEarnedAt: 900,
      platform: 'PS5',
      listId: 'NPWR1',
      serviceName: 'trophy2',
    };
    expect(dlcTrophies(group('001', 'Revelations', 3, 500), list)).toEqual({
      earned: counts(3),
      defined: counts(10),
      progress: 30,
      lastEarnedAt: 500,
      platform: 'PS5',
      listId: 'NPWR1',
      serviceName: 'trophy2',
      groupId: '001',
    });
  });
});

describe('a game with two trophy lists (PS4 and PS5)', () => {
  const progress = (listId: string, platform: string): TrophyProgress => ({
    earned: counts(20),
    defined: counts(57),
    progress: 40,
    lastEarnedAt: 1,
    platform,
    listId,
  });
  /** Resident Evil Village: the game done on PS4, its DLC on PS5. */
  const village = (dlcOnPs4 = 0, dlcOnPs5 = 13): PlaystationData => ({
    playSeconds: 0,
    firstPlayedAt: null,
    lastPlayedAt: null,
    trophies: progress('P4', 'PS4'),
    groups: [group('default', 'Game', 26, 100), group('001', 'Shadows of Rose', dlcOnPs4, 500)],
    groupsReadFor: 'r4',
    otherLists: [
      {
        trophies: progress('P5', 'PS5'),
        groups: [group('default', 'Game', 0, null), group('001', 'Shadows of Rose', dlcOnPs5, 900)],
        groupsReadFor: 'r5',
      },
    ],
    syncedAt: 0,
  });
  const shadows = { igdbId: 10, name: 'Shadows of Rose', parentName: 'Resident Evil Village' };

  it('takes a DLC’s group from the list where it got furthest', () => {
    const found = dlcGroupIn(village(), 10, [shadows]);
    expect(found?.group.earned.bronze).toBe(13);
    expect(found?.list.listId).toBe('P5');
  });

  it('keeps a DLC on the list shown when both are as far along', () => {
    expect(dlcGroupIn(village(0, 0), 10, [shadows])?.list.listId).toBe('P4');
    expect(dlcGroupIn(village(10, 10), 10, [shadows])?.list.listId).toBe('P4');
  });

  it('applies a DLC’s own pick on every list', () => {
    const picked = {
      ...shadows,
      name: 'Nothing alike',
      trophyGroupId: '001',
      trophyGroupBy: 'manual' as const,
    };
    expect(dlcGroupIn(village(), 10, [picked])?.list.listId).toBe('P5');
  });

  it('keeps a pick on the list it was picked on', () => {
    // Picked on PS4, though it got further on PS5.
    const picked = {
      ...shadows,
      trophyGroupId: '001',
      trophyGroupList: 'P4',
      trophyGroupBy: 'manual' as const,
    };
    const found = dlcGroupIn(village(2, 13), 10, [picked]);
    expect(found?.list.listId).toBe('P4');
    expect(found?.group.earned.bronze).toBe(2);
  });

  it('lands a pick only on its own list when the ids mean different groups', () => {
    // On PS5, "001" is another add-on: the pick on PS4 mustn't claim it there.
    const ps5 = village(2, 13);
    ps5.otherLists![0].groups = [
      group('default', 'Game', 0, null),
      group('001', 'Something else', 13, 900),
    ];
    const picked = {
      ...shadows,
      name: 'Nothing alike',
      trophyGroupId: '001',
      trophyGroupList: 'P4',
      trophyGroupBy: 'manual' as const,
    };
    expect(groupOwners(ps5.otherLists![0].groups!, [picked], 'P5').size).toBe(0);
    expect(groupOwners(ps5.groups!, [picked], 'P4').get('001')).toBe(10);
  });

  it('matches a picked DLC by name on its other lists', () => {
    const picked = {
      ...shadows,
      trophyGroupId: '001',
      trophyGroupList: 'P4',
      trophyGroupBy: 'manual' as const,
    };
    const ps5Groups = village().otherLists![0].groups!;
    expect(groupOwners(ps5Groups, [picked], 'P5').get('001')).toBe(10);
  });

  it('falls back to the furthest list when the picked list is gone', () => {
    const picked = {
      ...shadows,
      trophyGroupId: '001',
      trophyGroupList: 'GONE',
      trophyGroupBy: 'manual' as const,
    };
    expect(dlcGroupIn(village(), 10, [picked])?.list.listId).toBe('P5');
  });

  it('keeps None on every list', () => {
    const none = {
      ...shadows,
      trophyGroupId: null,
      trophyGroupList: null,
      trophyGroupBy: 'manual' as const,
    };
    expect(dlcGroupIn(village(), 10, [none])).toBeNull();
  });

  it('dates the DLC by the list it’s on', () => {
    const main = {
      igdbId: 1,
      name: 'Resident Evil Village',
      playstation: village(),
    } as TrackedGame;
    const dlc = { ...shadows, parentId: 1, status: 'completed' } as TrackedGame;
    expect(trophyDateOf(dlc, [main, dlc])).toBe(900);
  });

  it('finds the groups stored for a list, shown or not', () => {
    expect(storedGroups(village(), 'P5')).toEqual({
      groups: village().otherLists![0].groups,
      readFor: 'r5',
    });
    expect(storedGroups(village(), 'P4')).toEqual({ groups: village().groups, readFor: 'r4' });
    expect(storedGroups(village(), 'X')).toEqual({});
    expect(storedGroups(undefined, 'P4')).toEqual({});
  });
});

describe('trophiesFromMain', () => {
  it('knows when a DLC’s trophies are its main game’s', () => {
    const trophies = {
      earned: counts(1),
      defined: counts(10),
      progress: 10,
      lastEarnedAt: 1,
      platform: 'PS5',
    };
    const ps = (t: TrophyProgress) =>
      ({
        playSeconds: 0,
        firstPlayedAt: null,
        lastPlayedAt: null,
        trophies: t,
        syncedAt: 0,
      }) as PlaystationData;
    expect(trophiesFromMain({ parentId: 1 })).toBe(true);
    expect(
      trophiesFromMain({ parentId: 1, playstation: ps({ ...trophies, groupId: '001' }) }),
    ).toBe(true);
    // A DLC PlayStation knows on its own (a standalone expansion).
    expect(trophiesFromMain({ parentId: 1, playstation: ps(trophies) })).toBe(false);
    expect(trophiesFromMain({ parentId: undefined })).toBe(false);
  });
});

describe('which trophy lists the sync reads groups for', () => {
  const list = (id: string, updated: string, defined = 40): TrophyListData => ({
    npCommunicationId: id,
    trophyTitlePlatform: 'PS5',
    progress: 50,
    definedTrophies: counts(defined),
    earnedTrophies: counts(20),
    lastUpdatedDateTime: updated,
    npServiceName: 'trophy2',
  });
  const tracked = (igdbId: number, extra: Partial<TrackedGame>) =>
    ({
      igdbId,
      name: `Game ${igdbId}`,
      status: 'completed',
      myPlatform: 'ps5',
      ...extra,
    }) as TrackedGame;
  const stored = (listId: string, readFor: string, defined = 40) => ({
    playstation: {
      playSeconds: 0,
      firstPlayedAt: null,
      lastPlayedAt: null,
      trophies: {
        earned: counts(),
        defined: counts(defined),
        progress: 0,
        lastEarnedAt: null,
        platform: 'PS5',
        listId,
      },
      groups: [group('default', 'Game', 20, 1)].map((g) => ({ ...g, defined: counts(defined) })),
      groupsReadFor: readFor,
      syncedAt: 0,
    },
  });

  it('reads a Completed game’s list when it moved, with names the first time', () => {
    const lists = [list('L1', '2026-12-01')];
    const byGame = new Map([[1, ['L1']]]);
    expect(listsToRead([tracked(1, {})], byGame, lists)).toEqual([
      { igdbId: 1, listId: 'L1', serviceName: 'trophy2', names: true },
    ]);
    // Read before, and nothing new: no request.
    expect(listsToRead([tracked(1, stored('L1', '2026-12-01'))], byGame, lists)).toEqual([]);
    // New trophies: read again, names kept while the count is the same.
    expect(
      listsToRead([tracked(1, stored('L1', '2026-11-01'))], byGame, lists).map((r) => r.names),
    ).toEqual([false]);
    // An update added trophies (a new group): names again.
    expect(
      listsToRead([tracked(1, stored('L1', '2026-11-01', 30))], byGame, lists).map((r) => r.names),
    ).toEqual([true]);
  });

  it('reads the main game of an owned DLC whatever its status, never for a wishlisted one', () => {
    const lists = [list('L1', '2026-12-01')];
    const byGame = new Map([[1, ['L1']]]);
    const main = tracked(1, { status: 'backlog' });
    const owned = tracked(2, { status: 'backlog', parentId: 1 });
    const wished = tracked(3, { status: 'wishlist', parentId: 1 });
    expect(listsToRead([main, owned], byGame, lists).map((r) => r.igdbId)).toEqual([1]);
    expect(listsToRead([main], byGame, lists)).toEqual([]);
    expect(listsToRead([main, wished], byGame, lists)).toEqual([]);
  });

  it('reads at most so many lists a sync, the latest trophies first; the rest wait for the next', () => {
    const lists = [list('L1', '2026-10-01'), list('L2', '2026-12-01'), list('L3', '2026-11-01')];
    const byGame = new Map([
      [1, ['L1']],
      [2, ['L2']],
      [3, ['L3']],
    ]);
    const library = [tracked(1, {}), tracked(2, {}), tracked(3, {})];
    expect(listsToRead(library, byGame, lists, 2).map((r) => r.listId)).toEqual(['L2', 'L3']);
    expect(listsToRead(library, byGame, lists).length).toBe(3);
  });

  it('reads the other lists of a main game of owned DLC, each when it moved', () => {
    const ps4 = {
      ...list('L1', '2026-12-01'),
      trophyTitlePlatform: 'PS4',
      npServiceName: 'trophy' as const,
    };
    const ps5 = list('L2', '2026-12-02');
    const byGame = new Map([[1, ['L1', 'L2']]]);
    const owned = tracked(2, { status: 'backlog', parentId: 1 });
    const main = tracked(1, { myPlatform: 'ps4' });
    expect(
      listsToRead([main, owned], byGame, [ps4, ps5])
        .map((r) => r.listId)
        .sort(),
    ).toEqual(['L1', 'L2']);
    const read = tracked(1, {
      myPlatform: 'ps4',
      playstation: {
        ...stored('L1', '2026-12-01').playstation,
        otherLists: [
          {
            trophies: { ...stored('L2', '').playstation.trophies, listId: 'L2' },
            groups: stored('L2', '').playstation.groups,
            groupsReadFor: '2026-12-02',
          },
        ],
      },
    });
    expect(listsToRead([read, owned], byGame, [ps4, ps5])).toEqual([]);
    // A Completed game without owned DLC: only the list shown.
    expect(listsToRead([main], byGame, [ps4, ps5]).map((r) => r.listId)).toEqual(['L1']);
  });
});

describe('groupsFrom', () => {
  it('joins PlayStation’s earnings to the group names, the base game first', () => {
    const earnings = [
      {
        trophyGroupId: '001',
        progress: 30,
        earnedTrophies: counts(3),
        lastUpdatedDateTime: '2026-07-13T10:00:00Z',
      },
      {
        trophyGroupId: 'default',
        progress: 75,
        earnedTrophies: counts(30),
        lastUpdatedDateTime: '2026-02-01T10:00:00Z',
      },
      { trophyGroupId: '002', progress: 0, earnedTrophies: counts(0) },
    ];
    const named = [
      {
        trophyGroupId: 'default',
        trophyGroupName: 'DOOM: The Dark Ages',
        definedTrophies: counts(40),
      },
      {
        trophyGroupId: '001',
        trophyGroupName: 'DOOM: The Dark Ages | Revelations',
        definedTrophies: counts(10),
      },
      { trophyGroupId: '002', trophyGroupName: '', definedTrophies: counts(5) },
    ];
    expect(groupsFrom(earnings, named)).toEqual([
      {
        id: 'default',
        name: 'DOOM: The Dark Ages',
        earned: counts(30),
        defined: counts(40),
        progress: 75,
        lastEarnedAt: Date.parse('2026-02-01T10:00:00Z'),
      },
      {
        id: '001',
        name: 'DOOM: The Dark Ages | Revelations',
        earned: counts(3),
        defined: counts(10),
        progress: 30,
        lastEarnedAt: Date.parse('2026-07-13T10:00:00Z'),
      },
      {
        id: '002',
        name: 'Add-on 2',
        earned: counts(0),
        defined: counts(5),
        progress: 0,
        lastEarnedAt: null,
      },
    ]);
  });
});
