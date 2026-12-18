import type { Firestore } from 'firebase-admin/firestore';
import type { PlaystationData, PsnLink, TrackedGame } from '../../../api/_lib/models.js';
import type { PsnGame, PsnMatch } from '../../../api/_lib/psn-match.js';
import { savePlus } from '../../../api/_lib/psn.js';
import {
  listsForPlatform,
  pickTrophyList,
  platinumMoves,
  platinumUpdate,
  psnUpdates,
  shouldAlert,
  withPlus,
  type TrophyListData,
} from '../../../api/_lib/psn-sync.js';

const now = Date.parse('2026-11-14T12:00:00Z');
const counts = (bronze: number, silver: number, gold: number, platinum: number) => ({
  bronze,
  silver,
  gold,
  platinum,
});

const game = (igdbId: number, extra: Partial<TrackedGame> = {}) =>
  ({
    igdbId,
    name: `Game ${igdbId}`,
    myPlatform: 'ps5',
    hoursPlayed: null,
    ...extra,
  }) as TrackedGame;
const psnGame = (conceptId: number, hours: number, last = '2026-11-01T20:00:00Z'): PsnGame => ({
  conceptId,
  name: `PSN ${conceptId}`,
  titleIds: [],
  playSeconds: hours * 3600,
  firstPlayedAt: Date.parse('2026-10-01T20:00:00Z'),
  lastPlayedAt: Date.parse(last),
});
const list = (id: string, platform: string, progress: number): TrophyListData => ({
  npCommunicationId: id,
  trophyTitlePlatform: platform,
  progress,
  definedTrophies: counts(40, 10, 3, 1),
  earnedTrophies: counts(30, 6, 1, 0),
  lastUpdatedDateTime: '2026-11-01T21:00:00Z',
});
const match = (conceptId: number, igdbId: number | null): PsnMatch => ({
  conceptId,
  igdbId,
  by: 'store',
});

describe('PlayStation sync updates', () => {
  it('replaces your hours with PlayStation’s, keeping yours the first time, and adds the trophies', () => {
    const updates = psnUpdates(
      [game(1, { hoursPlayed: 40.5 })],
      [psnGame(100, 45.5)],
      [match(100, 1)],
      [list('NPWR1', 'PS5', 72)],
      new Map([[1, ['NPWR1']]]),
      now,
    );
    expect(updates.get(1)).toEqual({
      hoursPlayed: 45.5,
      hoursPlayedManual: 40.5,
      playstation: {
        playSeconds: 45.5 * 3600,
        firstPlayedAt: Date.parse('2026-10-01T20:00:00Z'),
        lastPlayedAt: Date.parse('2026-11-01T20:00:00Z'),
        trophies: {
          earned: counts(30, 6, 1, 0),
          defined: counts(40, 10, 3, 1),
          progress: 72,
          lastEarnedAt: Date.parse('2026-11-01T21:00:00Z'),
          platform: 'PS5',
          listId: 'NPWR1',
        },
        syncedAt: now,
      },
    });
  });

  it('adds up every PlayStation game matched to one library game (the CoD launcher and the game)', () => {
    const updates = psnUpdates(
      [game(1)],
      [psnGame(100, 3), psnGame(101, 11.5, '2026-10-20T10:00:00Z')],
      [match(100, 1), match(101, 1)],
      [],
      new Map(),
      now,
    );
    expect(updates.get(1)?.hoursPlayed).toBe(14.5);
    // Nothing typed in before: nothing to keep.
    expect(updates.get(1)?.hoursPlayedManual).toBeUndefined();
    expect(updates.get(1)?.playstation?.lastPlayedAt).toBe(Date.parse('2026-11-01T20:00:00Z'));
  });

  it('rounds PlayStation’s time down to the minute, as PlayStation shows it', () => {
    const g = psnGame(100, 0);
    g.playSeconds = 113 * 3600 + 9 * 60 + 33;
    const update = psnUpdates([game(1)], [g], [match(100, 1)], [], new Map(), now).get(1)!;
    expect(update.hoursPlayed).toBe((113 * 60 + 9) / 60);
    // Already what you typed: no change.
    const typed = game(1, { hoursPlayed: (113 * 60 + 9) / 60 });
    expect(
      psnUpdates([typed], [g], [match(100, 1)], [], new Map(), now).get(1)?.hoursPlayed,
    ).toBeUndefined();
  });

  it('never writes 0 hours over yours, and changes nothing when nothing changed', () => {
    const first = psnUpdates(
      [game(1, { hoursPlayed: 12 })],
      [psnGame(100, 0)],
      [match(100, 1)],
      [],
      new Map(),
      now,
    ).get(1)!;
    expect(first.hoursPlayed).toBeUndefined();
    expect(first.playstation?.playSeconds).toBe(0);

    // The same again later: no update at all.
    const synced = game(1, { hoursPlayed: 12, playstation: first.playstation });
    expect(
      psnUpdates([synced], [psnGame(100, 0)], [match(100, 1)], [], new Map(), now + 1000).size,
    ).toBe(0);
  });

  it('keeps only your first hours: later PlayStation changes don’t overwrite the backup', () => {
    const synced = game(1, {
      hoursPlayed: 45.5,
      hoursPlayedManual: 40.5,
      playstation: { playSeconds: 45.5 * 3600 } as TrackedGame['playstation'],
    });
    const update = psnUpdates([synced], [psnGame(100, 50)], [match(100, 1)], [], new Map(), now);
    expect(update.get(1)?.hoursPlayed).toBe(50);
    expect(update.get(1)?.hoursPlayedManual).toBeUndefined();
  });

  it('drops the PlayStation block of a game no longer matched, but never its hours', () => {
    const was = game(1, {
      hoursPlayed: 20,
      playstation: { playSeconds: 72000 } as TrackedGame['playstation'],
    });
    const update = psnUpdates(
      [was, game(2)],
      [psnGame(100, 5)],
      [match(100, null)],
      [],
      new Map(),
      now,
    );
    expect(update.get(1)).toEqual({ playstation: null });
    // Never matched, nothing there: untouched.
    expect(update.has(2)).toBe(false);
  });

  it('shows the trophy list for your platform, else the one furthest along', () => {
    const ps4 = list('A', 'PS4', 90);
    const ps5 = list('B', 'PS5,PSPC', 20);
    expect(pickTrophyList([ps4, ps5], 'ps5')?.npCommunicationId).toBe('B');
    expect(pickTrophyList([ps4, ps5], 'pc')?.npCommunicationId).toBe('A');
    expect(pickTrophyList([], 'ps5')).toBeNull();
  });
});

describe('a Platinum completes its game', () => {
  const plat = (id: string, platinum: number, platform = 'PS5'): TrophyListData => ({
    ...list(id, platform, platinum ? 100 : 60),
    earnedTrophies: counts(40, 10, 3, platinum),
    npServiceName: platform === 'PS5' ? 'trophy2' : 'trophy',
  });

  it('finds games with a Platinum that aren’t Completed with Platinum yet', () => {
    const library = [
      game(1, { status: 'backlog', playing: true }),
      game(2, { status: 'completed', completion: 'main', completedAt: now }),
      game(3, { status: 'completed', completion: 'platinum', completedAt: now }),
      game(4, { status: 'shelved' }),
    ];
    const moves = platinumMoves(
      library,
      [plat('A', 1), plat('B', 1, 'PS4'), plat('C', 1), plat('D', 0)],
      new Map([
        [1, ['A']],
        [2, ['B']],
        [3, ['C']],
        [4, ['D']],
      ]),
    );
    expect(moves).toEqual([
      { igdbId: 1, listId: 'A', serviceName: 'trophy2', completes: true, dates: false },
      { igdbId: 2, listId: 'B', serviceName: 'trophy', completes: false, dates: false },
    ]);
  });

  it('reaches every list, playing or not, and every completion below Platinum', () => {
    const states: Partial<TrackedGame>[] = [
      { status: 'backlog' },
      { status: 'backlog', playing: true },
      { status: 'shelved' },
      { status: 'wishlist' },
      { status: 'completed', completion: 'main', completedAt: 5 },
      { status: 'completed', completion: 'main_sides', completedAt: 5 },
      { status: 'completed', completion: null, completedAt: 5 },
    ];
    for (const state of states) {
      const g = game(1, state);
      const moves = platinumMoves([g], [plat('A', 1)], new Map([[1, ['A']]]));
      expect(moves.length, JSON.stringify(state)).toBe(1);
      const after = { ...g, ...platinumUpdate(g, now - 1, now) };
      expect(after.status).toBe('completed');
      expect(after.completion).toBe('platinum');
      expect(after.playing ?? false).toBe(false);
      expect(after.completedAt).toBe(state.completedAt ?? now - 1);
    }
  });

  it('dates a game added from PlayStation as Completed with its Platinum, quietly', () => {
    const added = game(3, { status: 'completed', completion: 'platinum', completedAt: null });
    const moves = platinumMoves([added], [plat('C', 1)], new Map([[3, ['C']]]));
    expect(moves).toEqual([
      { igdbId: 3, listId: 'C', serviceName: 'trophy2', completes: false, dates: true },
    ]);
    const platinumAt = Date.parse('2026-11-10T21:30:00Z');
    expect(platinumUpdate(added, platinumAt, now)).toEqual({
      completion: 'platinum',
      completedAt: platinumAt,
      purchasedAt: added.purchasedAt ?? platinumAt,
      updatedAt: now,
    });
  });

  it('moves it to Completed on the day of the Platinum, and stops Playing', () => {
    const platinumAt = Date.parse('2026-11-10T21:30:00Z');
    expect(platinumUpdate(game(1, { status: 'backlog', playing: true }), platinumAt, now)).toEqual({
      status: 'completed',
      completion: 'platinum',
      completedAt: platinumAt,
      purchasedAt: platinumAt,
      playing: false,
      updatedAt: now,
    });
  });

  it('only raises how far you got on a game already Completed, keeping its date', () => {
    const done = game(2, { status: 'completed', completion: 'main', completedAt: 5 });
    expect(platinumUpdate(done, Date.parse('2026-11-10T21:30:00Z'), now)).toEqual({
      completion: 'platinum',
      updatedAt: now,
    });
  });
});

describe('telling you the sync isn’t working', () => {
  const hour = 3_600_000;
  it('tells you right away when the sign-in needs a new token, once per outage', () => {
    expect(shouldAlert({ lastOkAt: now - hour }, true, now)).toBe(true);
    expect(shouldAlert({ lastOkAt: now - hour, alertedAt: now - 1 }, true, now)).toBe(false);
  });

  it('waits a day before telling you about other failures', () => {
    expect(shouldAlert({ lastOkAt: now - 8 * hour }, false, now)).toBe(false);
    expect(shouldAlert({ lastOkAt: now - 25 * hour }, false, now)).toBe(true);
    // Never worked yet (just linked): nothing to compare with.
    expect(shouldAlert(undefined, false, now)).toBe(false);
  });
});

describe('the date of a game added straight to Completed', () => {
  it('becomes the day it was last played, once PlayStation says', () => {
    const added = game(1, { status: 'completed', addedAt: now - 5000, completedAt: now - 5000 });
    const update = psnUpdates([added], [psnGame(100, 30)], [match(100, 1)], [], new Map(), now);
    expect(update.get(1)?.completedAt).toBe(Date.parse('2026-11-01T20:00:00Z'));
  });

  it('stays when it was set some other way', () => {
    const done = game(1, { status: 'completed', addedAt: 1, completedAt: 2 });
    const update = psnUpdates([done], [psnGame(100, 30)], [match(100, 1)], [], new Map(), now);
    expect(update.get(1)?.completedAt).toBeUndefined();
  });
});

describe('trophy groups and dates', () => {
  const day = (d: string) => Date.parse(`${d}T20:00:00Z`);
  const group = (id: string, name: string, earned: number, at: string | null) => ({
    id,
    name,
    earned: counts(earned, 0, 0, 0),
    defined: counts(10, 0, 0, 0),
    progress: earned * 10,
    lastEarnedAt: at ? day(at) : null,
  });
  const base = group('default', 'DOOM: The Dark Ages', 9, '2026-02-01');
  const update = group('002', 'New Game+', 2, '2026-03-10');
  const revelations = group('001', 'DOOM: The Dark Ages | Revelations', 3, '2026-07-13');
  const doom = (extra: Partial<TrackedGame> = {}) =>
    game(1, { name: 'DOOM: The Dark Ages', status: 'completed', completedAt: 5, ...extra });
  const dlc = (extra: Partial<TrackedGame> = {}) =>
    game(2, {
      name: 'Revelations',
      parentId: 1,
      parentName: 'DOOM: The Dark Ages',
      status: 'completed',
      completedAt: 5,
      ...extra,
    });
  const sync = (library: TrackedGame[], groups: ReturnType<typeof group>[]) =>
    psnUpdates(
      library,
      [psnGame(100, 30)],
      [match(100, 1)],
      [list('L1', 'PS5', 60)],
      new Map([[1, ['L1']]]),
      now,
      new Map([['L1', groups]]),
    );

  it('dates a Completed game by its last trophy, an update’s included, and keeps the groups', () => {
    const updates = sync([doom()], [base, update]);
    expect(updates.get(1)?.completedAt).toBe(day('2026-03-10'));
    expect(updates.get(1)?.playstation?.groups).toEqual([base, update]);
    expect(updates.get(1)?.playstation?.groupsReadFor).toBe('2026-11-01T21:00:00Z');
  });

  it('never moves a date you set', () => {
    expect(sync([doom({ completedAtManual: true })], [base, update]).get(1)?.completedAt).toBe(
      undefined,
    );
  });

  it('gives a DLC its main game’s time and its own group, and dates each by its own', () => {
    const updates = sync([doom(), dlc()], [base, revelations, update]);
    const mine = updates.get(2)!;
    expect(mine.playstation?.playSeconds).toBe(30 * 3600);
    expect(mine.hoursPlayed).toBe(30);
    expect(mine.playstation?.trophies?.groupId).toBe('001');
    expect(mine.playstation?.trophies?.earned.bronze).toBe(3);
    expect(mine.completedAt).toBe(day('2026-07-13'));
    expect(updates.get(1)?.completedAt).toBe(day('2026-03-10'));
  });

  it('gives a DLC that isn’t Completed its time and progress, and no date', () => {
    const updates = sync(
      [
        doom({ status: 'backlog', completedAt: null }),
        dlc({ status: 'backlog', completedAt: null }),
      ],
      [base, revelations],
    );
    expect(updates.get(2)?.playstation?.playSeconds).toBe(30 * 3600);
    expect(updates.get(2)?.playstation?.trophies?.groupId).toBe('001');
    expect(updates.get(2)?.completedAt).toBeUndefined();
  });

  it('gives a DLC nothing from PlayStation when its main game isn’t in the library', () => {
    const updates = sync([dlc()], [base, revelations]);
    expect(updates.get(2)?.playstation).toBeUndefined();
    expect(updates.get(2)?.completedAt).toBeUndefined();
  });

  it('uses the groups read before when the list has nothing new', () => {
    const stored = doom({
      playstation: {
        playSeconds: 30 * 3600,
        firstPlayedAt: null,
        lastPlayedAt: null,
        trophies: {
          earned: counts(30, 6, 1, 0),
          defined: counts(40, 10, 3, 1),
          progress: 60,
          lastEarnedAt: null,
          platform: 'PS5',
          listId: 'L1',
        },
        groups: [base, update],
        groupsReadFor: '2026-11-01T21:00:00Z',
        syncedAt: 0,
      },
    });
    const updates = psnUpdates(
      [stored],
      [psnGame(100, 30)],
      [match(100, 1)],
      [list('L1', 'PS5', 60)],
      new Map([[1, ['L1']]]),
      now,
    );
    expect(updates.get(1)?.completedAt).toBe(day('2026-03-10'));
  });

  describe('a game with a PS4 and a PS5 list', () => {
    const ps4 = { ...list('P4', 'PS4', 46), lastUpdatedDateTime: '2021-05-13T20:00:00Z' };
    const ps5 = { ...list('P5', 'PS5', 23), lastUpdatedDateTime: '2022-10-31T20:00:00Z' };
    const village = (extra: Partial<TrackedGame> = {}) =>
      game(1, { name: 'Resident Evil Village', myPlatform: 'ps4', status: 'completed', ...extra });
    const shadows = game(2, {
      name: 'Shadows of Rose',
      parentId: 1,
      parentName: 'Resident Evil Village',
      status: 'completed',
      completedAt: 1,
    });
    const onPs4 = [
      group('default', 'Game', 26, '2021-05-13'),
      group('001', 'Shadows of Rose', 0, null),
    ];
    const onPs5 = [
      group('default', 'Game', 0, null),
      group('001', 'Shadows of Rose', 10, '2022-10-31'),
    ];

    it('keeps a game’s other trophy list, and dates its DLC by it', () => {
      const updates = psnUpdates(
        [village(), shadows],
        [psnGame(100, 30)],
        [match(100, 1)],
        [ps4, ps5],
        new Map([[1, ['P4', 'P5']]]),
        now,
        new Map([
          ['P4', onPs4],
          ['P5', onPs5],
        ]),
      );
      const others = updates.get(1)?.playstation?.otherLists;
      expect(others?.map((o) => o.trophies.listId)).toEqual(['P5']);
      expect(others?.[0].groups).toEqual(onPs5);
      expect(updates.get(1)?.playstation?.trophies?.listId).toBe('P4');
      const dlcTrophies = updates.get(2)?.playstation?.trophies;
      expect(dlcTrophies?.listId).toBe('P5');
      expect(dlcTrophies?.earned.bronze).toBe(10);
      expect(updates.get(2)?.completedAt).toBe(day('2022-10-31'));
    });

    it('stores the groups of the list shown, not the last list’s, when the list shown changes', () => {
      // Read on the PS5 list; now it's a PS4 game, whose groups weren't read.
      const before = village({
        playstation: {
          playSeconds: 30 * 3600,
          firstPlayedAt: null,
          lastPlayedAt: null,
          trophies: {
            ...{ earned: counts(0, 0, 0, 0), defined: counts(40, 10, 3, 1) },
            progress: 23,
            lastEarnedAt: null,
            platform: 'PS5',
            listId: 'P5',
          },
          groups: onPs5,
          groupsReadFor: 'r5',
          syncedAt: 0,
        },
      });
      const data = psnUpdates(
        [before],
        [psnGame(100, 30)],
        [match(100, 1)],
        [ps4, ps5],
        new Map([[1, ['P4', 'P5']]]),
        now,
      ).get(1)?.playstation;
      expect(data?.trophies?.listId).toBe('P4');
      expect(data?.groups).toBeUndefined();
      expect(data?.otherLists?.[0].groups).toEqual(onPs5);
      expect(data?.otherLists?.[0].groupsReadFor).toBe('r5');
    });
  });

  it('writes nothing new for a game with one list', () => {
    const first = sync([doom()], [base, update]).get(1)!;
    expect('otherLists' in first.playstation!).toBe(false);
    const again = psnUpdates(
      [doom({ ...first, completedAt: first.completedAt })],
      [psnGame(100, 30)],
      [match(100, 1)],
      [list('L1', 'PS5', 60)],
      new Map([[1, ['L1']]]),
      now,
    );
    expect(again.get(1)).toBeUndefined();
  });

  it('a Platinum never dates a game whose date you set', () => {
    const yours = game(1, {
      status: 'completed',
      completion: 'main',
      completedAt: null,
      completedAtManual: true,
    });
    expect(platinumUpdate(yours, now - 1, now).completedAt).toBeUndefined();
  });

  it('dates a game a Platinum completes again by the Platinum, not by a date you set before', () => {
    const replayed = game(1, { status: 'backlog', completedAt: 5, completedAtManual: true });
    expect(platinumUpdate(replayed, now - 1, now)).toMatchObject({
      completedAt: now - 1,
      completedAtManual: false,
    });
  });
});

describe('listsForPlatform', () => {
  const list = (listId: string, platform: string, earned: number, progress: number) => ({
    earned: counts(earned, 0, 0, 0),
    defined: counts(57, 0, 0, 0),
    progress,
    lastEarnedAt: 5,
    platform,
    listId,
  });
  const g5 = [
    {
      id: 'default',
      name: 'Game',
      earned: counts(13, 0, 0, 0),
      defined: counts(57, 0, 0, 0),
      progress: 20,
      lastEarnedAt: 5,
    },
  ];
  const g4 = [
    {
      id: 'default',
      name: 'Game',
      earned: counts(26, 0, 0, 0),
      defined: counts(57, 0, 0, 0),
      progress: 40,
      lastEarnedAt: 4,
    },
  ];
  // Resident Evil Village: the PS5 list shown, the PS4 one (further along) kept beside it.
  const village = (): PlaystationData => ({
    playSeconds: 3600,
    firstPlayedAt: 1,
    lastPlayedAt: 2,
    trophies: list('P5', 'PS5', 13, 20),
    groups: g5,
    groupsReadFor: 'r5',
    otherLists: [{ trophies: list('P4', 'PS4', 26, 40), groups: g4, groupsReadFor: 'r4' }],
    syncedAt: 9,
  });

  it('shows the PS4 list when My platform is PS4', () => {
    expect(listsForPlatform(village(), 'ps4')).toEqual({
      playSeconds: 3600,
      firstPlayedAt: 1,
      lastPlayedAt: 2,
      trophies: list('P4', 'PS4', 26, 40),
      groups: g4,
      groupsReadFor: 'r4',
      otherLists: [{ trophies: list('P5', 'PS5', 13, 20), groups: g5, groupsReadFor: 'r5' }],
      syncedAt: 9,
    });
  });

  it('leaves the order alone when it already fits', () => {
    expect(listsForPlatform(village(), 'ps5')).toBeNull();
  });

  it('shows the furthest along when no list is for that platform', () => {
    expect(listsForPlatform(village(), 'xbox')?.trophies?.listId).toBe('P4');
  });

  it('counts a PS5,PSPC list as a PS5 one', () => {
    const data = { ...village(), trophies: list('P5', 'PS5,PSPC', 13, 20) };
    expect(listsForPlatform(data, 'ps5')).toBeNull();
    expect(listsForPlatform(data, 'pc')?.trophies?.listId).toBe('P4');
  });

  it('does nothing for one list', () => {
    const { otherLists: _, ...one } = village();
    expect(listsForPlatform(one, 'ps4')).toBeNull();
    expect(listsForPlatform(null, 'ps4')).toBeNull();
    expect(listsForPlatform(undefined, 'ps4')).toBeNull();
  });

  it('gives the order back when switched back', () => {
    const ps4 = listsForPlatform(village(), 'ps4')!;
    expect(listsForPlatform(ps4, 'ps5')).toEqual(village());
  });

  it('leaves out groups a list never had', () => {
    const data: PlaystationData = {
      ...village(),
      otherLists: [{ trophies: list('P4', 'PS4', 26, 40) }],
    };
    const shown = listsForPlatform(data, 'ps4')!;
    expect('groups' in shown).toBe(false);
    expect('groupsReadFor' in shown).toBe(false);
    expect(shown.otherLists).toEqual([
      { trophies: list('P5', 'PS5', 13, 20), groups: g5, groupsReadFor: 'r5' },
    ]);
  });
});

describe('withPlus', () => {
  const link: PsnLink = {
    onlineId: 'Tatius94',
    accountId: '1',
    games: true,
    trophies: true,
    linkedAt: 1,
  };

  it('adds plus to a link that never had it', () => {
    expect(withPlus(link, true)).toEqual({ ...link, plus: true });
  });

  it('returns null when nothing changed', () => {
    expect(withPlus({ ...link, plus: true }, true)).toBeNull();
    expect(withPlus({ ...link, plus: false }, false)).toBeNull();
  });

  it('flips true to false', () => {
    expect(withPlus({ ...link, plus: true }, false)).toEqual({ ...link, plus: false });
  });
});

describe('savePlus', () => {
  const stored = (psn: Record<string, unknown> | undefined) => {
    const writes: Record<string, unknown>[] = [];
    const ref = {};
    const db = {
      collection: () => ({ doc: () => ref }),
      runTransaction: async (fn: (tx: unknown) => Promise<void>) =>
        fn({
          get: async () => ({ data: () => (psn ? { psn } : {}) }),
          update: (_ref: unknown, fields: Record<string, unknown>) => writes.push(fields),
        }),
    } as unknown as Firestore;
    return { db, writes };
  };
  const psn = { onlineId: 'A', accountId: '1', games: true, trophies: true, linkedAt: 1 };

  it('writes only psn.plus for the same account', async () => {
    const { db, writes } = stored({ ...psn, plus: false });
    await savePlus(db, 'u', '1', true);
    expect(writes).toEqual([{ 'psn.plus': true }]);
  });

  it('writes nothing when another account is linked now', async () => {
    const { db, writes } = stored({ ...psn, accountId: '2' });
    await savePlus(db, 'u', '1', true);
    expect(writes).toEqual([]);
  });

  it('writes nothing when the value is unchanged', async () => {
    const { db, writes } = stored({ ...psn, plus: true });
    await savePlus(db, 'u', '1', true);
    expect(writes).toEqual([]);
  });
});
