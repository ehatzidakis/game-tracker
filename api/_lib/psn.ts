// PlayStation Network, through psn-api (unofficial: it uses PlayStation's own website calls).
// A spare PlayStation account signs in for the app with its NPSSO token (PSN_NPSSO); it then reads
// the profiles of the users who entered their Online ID, as far as their privacy lets it.
// The NPSSO gives an access token (about an hour) and a refresh token (about 2 months). Both are
// kept in meta/psnAuth (server only) and renewed as they go; the NPSSO itself is never stored,
// only a fingerprint of it, so a new one in PSN_NPSSO is noticed and used.
import { createHash } from 'node:crypto';
import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import {
  exchangeAccessCodeForAuthTokens,
  exchangeNpssoForAccessCode,
  exchangeRefreshTokenForAuthTokens,
  getProfileFromAccountId,
  getProfileFromUserName,
  getTitleTrophyGroups,
  getUserPlayedGames,
  getUserTitles,
  getUserTrophyGroupEarningsForTitle,
  getUserTrophiesEarnedForTitle,
  getUserTrophiesForSpecificTitle,
  type AuthTokensResponse,
} from 'psn-api';
import { igdbQuery } from './igdb-client.js';
import {
  PSN_SYNC_EVERY_MS,
  type PsnGameRecord,
  type PsnLink,
  type PsnSyncState,
  type TrackedGame,
  type TrophyCounts,
  type TrophyGroupData,
} from './models.js';
import { groupsFrom, listsToRead, storedGroups } from './psn-groups.js';
import { sendToUser } from './jobs.js';
import {
  isPart,
  needsLookup,
  pickIgdbGame,
  platinumOf,
  PLAYSTATION_PLATFORMS,
  psnPlatform,
  SEARCH_EXCLUDED_TYPES,
  searchTerm,
  type IgdbCandidate,
  type IgdbFound,
} from './psn-igdb.js';
import { platinumMoves, platinumUpdate, psnUpdates, shouldAlert, withPlus } from './psn-sync.js';
import {
  gamesWithoutLists,
  listsByTitleId,
  groupPlayed,
  linkTrophyLists,
  matchProfile,
  type PsnGame,
  type PsnPlayedTitle,
  type PsnTrophyTitle,
} from './psn-match.js';

/** The spare account can't sign in: no token, or it no longer works. Needs a new PSN_NPSSO. */
export class PsnAuthError extends Error {}

/** What's kept in meta/psnAuth. */
interface StoredAuth {
  accessToken: string;
  /** ms */
  accessExpiresAt: number;
  refreshToken: string;
  /** ms */
  refreshExpiresAt: number;
  /** sha256 of the NPSSO the tokens came from. */
  npssoFingerprint: string;
  updatedAt: number;
  /**
   * Set when signing in with the NPSSO failed (expired, or Sony changed something): no new
   * attempt with the same NPSSO for a day, so the spare account doesn't fail logins every hour.
   * A new PSN_NPSSO is tried straight away. Cleared by the next sign-in that works.
   */
  broken?: { npssoFingerprint: string; at: number; reason: string } | null;
}

/** How long a sign-in that failed is left alone before trying the same NPSSO again. */
const RETRY_SIGN_IN_AFTER_MS = 24 * 3_600_000;

const authRef = (db: Firestore) => db.collection('meta').doc('psnAuth');
const fingerprint = (npsso: string) => createHash('sha256').update(npsso).digest('hex');
/** Renew a little before PlayStation says a token runs out. */
const MARGIN = 5 * 60_000;

function stored(tokens: AuthTokensResponse, npsso: string, now: number): StoredAuth {
  return {
    accessToken: tokens.accessToken,
    accessExpiresAt: now + tokens.expiresIn * 1000,
    refreshToken: tokens.refreshToken,
    refreshExpiresAt: now + tokens.refreshTokenExpiresIn * 1000,
    npssoFingerprint: fingerprint(npsso),
    updatedAt: now,
  };
}

let cached: StoredAuth | null = null;

/**
 * An access token for the spare account: the cached one while it's good, else renewed with the
 * refresh token, else a fresh sign-in with PSN_NPSSO. Throws PsnAuthError when none of that works.
 */
export async function psnAccessToken(
  db: Firestore,
  now = Date.now(),
): Promise<{ accessToken: string; refreshExpiresAt: number }> {
  const npsso = process.env['PSN_NPSSO']?.trim();
  if (!npsso) throw new PsnAuthError('PSN_NPSSO is not set');
  const print = fingerprint(npsso);

  const snap = cached && cached.npssoFingerprint === print ? null : await authRef(db).get();
  const saved = snap?.exists ? (snap.data() as StoredAuth) : null;
  if (snap) cached = saved?.npssoFingerprint === print ? saved : null;
  if (cached && cached.accessExpiresAt - MARGIN > now) return cached;

  let auth: StoredAuth | null = null;
  if (cached && cached.refreshExpiresAt - MARGIN > now) {
    try {
      auth = stored(await exchangeRefreshTokenForAuthTokens(cached.refreshToken), npsso, now);
    } catch (error) {
      console.error('PSN refresh failed, signing in again', error);
    }
  }
  if (!auth) {
    // This NPSSO already failed less than a day ago: don't ask Sony again yet.
    const broken = (saved ?? (await authRef(db).get()).data())?.broken as StoredAuth['broken'];
    if (broken?.npssoFingerprint === print && now - broken.at < RETRY_SIGN_IN_AFTER_MS) {
      throw new PsnAuthError(`PlayStation sign-in failed earlier: ${broken.reason}`);
    }
    try {
      const code = await exchangeNpssoForAccessCode(npsso);
      auth = stored(await exchangeAccessCodeForAuthTokens(code), npsso, now);
    } catch (error) {
      const reason = (error as Error).message.slice(0, 200);
      await authRef(db).set(
        { broken: { npssoFingerprint: print, at: now, reason } },
        { merge: true },
      );
      throw new PsnAuthError(`PlayStation sign-in failed: ${reason}`);
    }
  }
  cached = auth;
  await authRef(db).set(auth);
  return auth;
}

/** Everything read from one PlayStation profile, ready to match to a library. */
export interface PsnSnapshot {
  games: PsnGame[];
  lists: PsnTrophyList[];
  /** Trophy list id → the PlayStation game (concept) it belongs to. */
  links: Map<string, number>;
  /** PlayStation Store concept id → IGDB game ids, from IGDB. */
  storeIds: Map<number, number[]>;
}

/** psn-api's trophy list, with the counts the sync uses. */
export type PsnTrophyList = PsnTrophyTitle & {
  progress: number;
  definedTrophies: TrophyCounts;
  earnedTrophies: TrophyCounts;
  lastUpdatedDateTime: string;
};

/**
 * Reads a profile's played games and trophy lists (a few requests), links the lists to the games
 * (by name, then by asking PlayStation about the games left over), and looks up IGDB's store ids.
 */
export async function readPsnProfile(db: Firestore, accountId: string): Promise<PsnSnapshot> {
  const auth = { accessToken: (await psnAccessToken(db)).accessToken };

  const played: PsnPlayedTitle[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await getUserPlayedGames(auth, accountId, { limit: 200, offset });
    played.push(...(page.titles as PsnPlayedTitle[]));
    if (!page.titles.length || played.length >= page.totalItemCount) break;
  }
  const lists: PsnTrophyList[] = [];
  for (let offset = 0; ; offset += 800) {
    const page = await getUserTitles(auth, accountId, { limit: 800, offset });
    lists.push(...(page.trophyTitles as PsnTrophyList[]));
    if (!page.trophyTitles.length || lists.length >= page.totalItemCount) break;
  }
  const games = groupPlayed(played);

  // Games no list matched by name: ask PlayStation which lists their title ids have (5 at a time).
  const byName = linkTrophyLists(games, lists);
  const titleIds = gamesWithoutLists(games, byName).flatMap((g) => g.titleIds);
  const byTitleId = await listsByTitleId(titleIds, (ids) =>
    getUserTrophiesForSpecificTitle(auth, accountId, { npTitleIds: ids.join(',') }),
  );

  // IGDB: which of its games each PlayStation Store concept is.
  const storeIds = new Map<number, number[]>();
  const concepts = games.map((g) => g.conceptId).filter((id) => id > 0);
  for (let i = 0; i < concepts.length; i += 400) {
    const ids = concepts
      .slice(i, i + 400)
      .map((c) => `"${c}"`)
      .join(',');
    const rows = await igdbQuery<{ uid: string; game: number }[]>(
      'external_games',
      `fields uid, game; where external_game_source = ${PLAYSTATION_STORE} & uid = (${ids}); limit 500;`,
    );
    for (const r of rows) {
      const id = Number(r.uid);
      storeIds.set(id, [...(storeIds.get(id) ?? []), r.game]);
    }
  }

  return { games, lists, links: linkTrophyLists(games, lists, byTitleId), storeIds };
}

/**
 * Reads a user's PlayStation profile and saves which library game each PlayStation game is
 * (users/{uid}/psnGames), keeping matches set by hand. Writes nothing to the library games
 * themselves. Null when the user hasn't linked PlayStation. Throws, writing nothing, when
 * PlayStation can't be read or answers with nothing at all.
 */
export async function refreshPsnGames(db: Firestore, uid: string, now = Date.now()) {
  const userRef = db.collection('users').doc(uid);
  const link = (await userRef.get()).data()?.['psn'] as PsnLink | undefined;
  if (!link) return null;

  const snapshot = await readPsnProfile(db, link.accountId);
  if (!snapshot.games.length && !snapshot.lists.length) {
    throw new Error(`PlayStation returned no games or trophies for ${link.onlineId}`);
  }
  const library = (await userRef.collection('games').get()).docs.map(
    (d) => d.data() as TrackedGame,
  );
  const records = userRef.collection('psnGames');
  const previous = new Map(
    (await records.get()).docs.map((d) => {
      const record = d.data() as PsnGameRecord;
      return [record.conceptId, record] as const;
    }),
  );
  const manual = new Map(
    [...previous.values()]
      .filter((r) => r.matchedBy === 'manual')
      .map((r) => [r.conceptId, r.igdbId]),
  );
  const { matches, listsByGame } = matchProfile(snapshot, library, manual);
  const matchOf = new Map(matches.map((m) => [m.conceptId, m]));

  // Games not in the library: which IGDB game each is, so they can be added. Asked once (again
  // after a week if IGDB had none); if IGDB fails, what was found before stays.
  const toLookUp = snapshot.games.filter(
    (g) => matchOf.get(g.conceptId)?.igdbId == null && needsLookup(previous.get(g.conceptId), now),
  );
  let looked = new Map<number, IgdbFound | null>();
  try {
    looked = await findOnIgdb(toLookUp, snapshot.storeIds);
  } catch (error) {
    console.error('IGDB lookup for PlayStation games failed', error);
  }

  for (let i = 0; i < snapshot.games.length; i += 400) {
    const batch = db.batch();
    for (const game of snapshot.games.slice(i, i + 400)) {
      const match = matchOf.get(game.conceptId);
      const before = previous.get(game.conceptId);
      const record: PsnGameRecord = {
        ...game,
        igdbId: match?.igdbId ?? null,
        matchedBy: match?.by ?? null,
        seenAt: now,
        platform: psnPlatform(game),
        ...platinumOf(game.conceptId, snapshot.lists, snapshot.links),
        ...(looked.has(game.conceptId)
          ? { igdb: looked.get(game.conceptId) ?? null, igdbCheckedAt: now }
          : before?.igdb !== undefined
            ? { igdb: before.igdb, igdbCheckedAt: before.igdbCheckedAt }
            : {}),
      };
      batch.set(records.doc(String(game.conceptId)), record);
    }
    await batch.commit();
  }
  return { link, snapshot, matches, listsByGame, library };
}

const LOOKUP_FIELDS = 'fields name, game_type, cover.image_id;';

/**
 * The IGDB game for each of these PlayStation games (rules in psn-igdb.ts): from the games IGDB
 * lists for its PlayStation Store id, else a search by name among PS4 and PS5 games, one request
 * each (IGDB's multiquery answers searches with nothing). Null where IGDB has none.
 */
export async function findOnIgdb(
  games: readonly PsnGame[],
  storeIds: ReadonlyMap<number, readonly number[]>,
): Promise<Map<number, IgdbFound | null>> {
  const result = new Map<number, IgdbFound | null>();
  const ids = [...new Set(games.flatMap((g) => storeIds.get(g.conceptId) ?? []))];
  const details = new Map<number, IgdbCandidate>();
  for (let i = 0; i < ids.length; i += 500) {
    const rows = await igdbQuery<IgdbCandidate[]>(
      'games',
      `${LOOKUP_FIELDS} where id = (${ids.slice(i, i + 500).join(',')}); limit 500;`,
    );
    for (const row of rows) details.set(row.id, row);
  }

  const toSearch: { game: PsnGame; byStore: IgdbCandidate[] }[] = [];
  for (const game of games) {
    const byStore = (storeIds.get(game.conceptId) ?? [])
      .map((id) => details.get(id))
      .filter((c) => c !== undefined);
    const picked = pickIgdbGame(game.name, byStore);
    if (picked && !isPart(details.get(picked.id))) result.set(game.conceptId, picked);
    else toSearch.push({ game, byStore });
  }

  const where = `where platforms = (${PLAYSTATION_PLATFORMS.join(',')}) & game_type != (${SEARCH_EXCLUDED_TYPES.join(',')});`;
  for (const [i, { game, byStore }] of toSearch.entries()) {
    // IGDB allows 4 requests a second.
    if (i) await new Promise((resolve) => setTimeout(resolve, 260));
    const bySearch = await igdbQuery<IgdbCandidate[]>(
      'games',
      `search ${searchTerm(game.name)}; ${LOOKUP_FIELDS} ${where} limit 10;`,
    );
    result.set(game.conceptId, pickIgdbGame(game.name, byStore, bySearch));
  }
  return result;
}

/**
 * The sync for one user: reads PlayStation, saves the matches, then writes playtime, first and
 * last played and trophies onto the matched library games (see psn-sync.ts for the rules).
 * Records how it went on users/{uid}.psnSync. When PlayStation can't be read, nothing is written
 * to any game: only the failure is recorded.
 */
export async function syncPsnUser(
  db: Firestore,
  uid: string,
  now = Date.now(),
): Promise<PsnSyncState | null> {
  const userRef = db.collection('users').doc(uid);
  const before = (await userRef.get()).data()?.['psnSync'] as PsnSyncState | undefined;
  let state: PsnSyncState;
  try {
    const read = await refreshPsnGames(db, uid, now);
    if (!read) return null;
    const groupsByList = await readTrophyGroups(
      db,
      read.link.accountId,
      read.library,
      read.listsByGame,
      read.snapshot.lists,
      now,
    );
    const updates = psnUpdates(
      read.library,
      read.snapshot.games,
      read.matches,
      read.snapshot.lists,
      read.listsByGame,
      now,
      groupsByList,
    );
    // A new Platinum completes its game, dated the day it was earned.
    const moves = platinumMoves(read.library, read.snapshot.lists, read.listsByGame);
    const byId = new Map(read.library.map((g) => [g.igdbId, g]));
    const completed: string[] = [];
    for (const move of moves) {
      const game = byId.get(move.igdbId)!;
      const at =
        move.completes || move.dates
          ? await platinumEarnedAt(db, read.link.accountId, move, read.snapshot.lists, now)
          : now;
      updates.set(move.igdbId, {
        ...(updates.get(move.igdbId) ?? {}),
        ...platinumUpdate(game, at, now),
      });
      if (move.completes) completed.push(game.name);
    }

    const entries = [...updates];
    for (let i = 0; i < entries.length; i += 400) {
      const batch = db.batch();
      for (const [igdbId, update] of entries.slice(i, i + 400)) {
        batch.update(userRef.collection('games').doc(String(igdbId)), { ...update });
      }
      await batch.commit();
    }
    await announcePlatinums(userRef, moves, completed, byId);
    await refreshPlus(db, uid, read.link, now);
    state = {
      at: now,
      ok: true,
      error: null,
      lastOkAt: now,
      changed: updates.size,
      platinums: completed.length,
      needsToken: false,
      alertedAt: null,
    };
  } catch (error) {
    console.error(`PlayStation sync for ${uid} failed`, error);
    const needsToken = error instanceof PsnAuthError;
    const alert = shouldAlert(before, needsToken, now);
    state = {
      at: now,
      ok: false,
      error: needsToken ? 'PlayStation needs a new token.' : 'PlayStation didn’t answer.',
      needsToken,
      lastOkAt: before?.lastOkAt ?? null,
      changed: before?.changed ?? 0,
      alertedAt: alert ? now : (before?.alertedAt ?? null),
    };
    if (alert) {
      const since = before?.lastOkAt
        ? ` It last worked on ${new Date(before.lastOkAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`
        : '';
      await sendToUser(userRef, {
        title: needsToken ? 'PlayStation sync paused' : 'PlayStation sync isn’t working',
        body: needsToken
          ? 'The app needs a new PlayStation token. Your games are unchanged.'
          : `It couldn’t read your PlayStation.${since} Your games are unchanged.`,
        url: '/settings',
        tag: 'psn-sync',
      }).catch((sendError: unknown) => console.error(sendError));
    }
  }
  await userRef.set({ psnSync: state }, { merge: true });
  return state;
}

/**
 * Keeps users/{uid}.psn.plus (PS Plus membership) up to date from the user's PlayStation profile.
 * A profile that can't be read is logged and ignored: it never fails the sync.
 */
async function refreshPlus(db: Firestore, uid: string, link: PsnLink, now: number): Promise<void> {
  try {
    const auth = { accessToken: (await psnAccessToken(db, now)).accessToken };
    const { isPlus } = await getProfileFromAccountId(auth, link.accountId);
    await savePlus(db, uid, link.accountId, isPlus === true);
  } catch (error) {
    console.error(`PSN PS Plus check for ${link.accountId} failed`, error);
  }
}

/**
 * Saves psn.plus, and only that field, when the stored link is still the account that was checked
 * (a relink during the sync must not be overwritten) and the value changed.
 */
export async function savePlus(
  db: Firestore,
  uid: string,
  accountId: string,
  isPlus: boolean,
): Promise<void> {
  const ref = db.collection('users').doc(uid);
  await db.runTransaction(async (tx) => {
    const stored = (await tx.get(ref)).data()?.['psn'] as PsnLink | undefined;
    if (stored?.accountId !== accountId || !withPlus(stored, isPlus)) return;
    tx.update(ref, { 'psn.plus': isPlus });
  });
}

/**
 * The trophy groups of the lists that need them (listsToRead: Completed games and main games of
 * DLC you own, only when they have new trophies), by list id: one request per list for your
 * earnings, and one for the groups' names when they aren't known yet. A list PlayStation won't
 * answer for is left out (its game keeps the groups it had).
 */
async function readTrophyGroups(
  db: Firestore,
  accountId: string,
  library: readonly TrackedGame[],
  listsByGame: ReadonlyMap<number, readonly string[]>,
  lists: readonly PsnTrophyList[],
  now: number,
): Promise<Map<string, TrophyGroupData[]>> {
  const reads = listsToRead(library, listsByGame, lists);
  const groups = new Map<string, TrophyGroupData[]>();
  if (!reads.length) return groups;
  const auth = { accessToken: (await psnAccessToken(db, now)).accessToken };
  const byId = new Map(library.map((g) => [g.igdbId, g]));
  for (const read of reads) {
    try {
      const options = { npServiceName: read.serviceName, headerOverrides: ENGLISH } as const;
      const earnings = await getUserTrophyGroupEarningsForTitle(auth, accountId, read.listId, {
        npServiceName: read.serviceName,
      });
      const named = read.names
        ? (await getTitleTrophyGroups(auth, read.listId, options)).trophyGroups
        : (storedGroups(byId.get(read.igdbId)?.playstation, read.listId).groups ?? []).map((g) => ({
            trophyGroupId: g.id,
            trophyGroupName: g.name,
            definedTrophies: g.defined,
          }));
      groups.set(read.listId, groupsFrom(earnings.trophyGroups, named));
    } catch (error) {
      console.error(`PSN trophy groups for ${read.listId} failed`, error);
    }
  }
  return groups;
}

/** Group names in English, as the Trophies page asks for them. */
const ENGLISH = { 'Accept-Language': 'en-GB' };

/**
 * When the Platinum of a game was earned (ms): asks PlayStation for its trophy list. Falls back
 * to when the list last changed, then to now, if PlayStation won't say.
 */
async function platinumEarnedAt(
  db: Firestore,
  accountId: string,
  move: { listId: string; serviceName: 'trophy' | 'trophy2' },
  lists: readonly PsnTrophyList[],
  now: number,
): Promise<number> {
  try {
    const auth = { accessToken: (await psnAccessToken(db, now)).accessToken };
    const { trophies } = await getUserTrophiesEarnedForTitle(auth, accountId, move.listId, 'all', {
      npServiceName: move.serviceName,
    });
    const earned = trophies.find((t) => t.trophyType === 'platinum' && t.earned)?.earnedDateTime;
    const at = earned ? Date.parse(earned) : NaN;
    if (!Number.isNaN(at)) return at;
  } catch (error) {
    console.error('PSN Platinum date lookup failed', error);
  }
  const updated = lists.find((l) => l.npCommunicationId === move.listId)?.lastUpdatedDateTime;
  const at = updated ? Date.parse(updated) : NaN;
  return Number.isNaN(at) ? now : at;
}

/** "Platinum! Elden Ring moved to Completed", one each, or one for several at once. */
async function announcePlatinums(
  userRef: DocumentReference,
  moves: readonly { igdbId: number; completes: boolean }[],
  completed: readonly string[],
  byId: ReadonlyMap<number, TrackedGame>,
): Promise<void> {
  const moved = moves.filter((m) => m.completes);
  try {
    if (moved.length > 3) {
      await sendToUser(userRef, {
        title: `${moved.length} Platinums!`,
        body: `${completed.join(', ')} moved to Completed`,
        url: '/library',
        tag: 'platinums',
      });
      return;
    }
    for (const move of moved) {
      const game = byId.get(move.igdbId)!;
      await sendToUser(userRef, {
        title: `Platinum! ${game.name}`,
        body: 'Moved to Completed',
        url: `/game/${game.igdbId}`,
        tag: `platinum-${game.igdbId}`,
        icon: game.coverId
          ? `https://images.igdb.com/igdb/image/upload/t_cover_small/${game.coverId}.jpg`
          : undefined,
      });
    }
  } catch (error) {
    // The games are completed either way; a notification that didn't go out isn't worth failing.
    console.error('Platinum notification failed', error);
  }
}

/**
 * The scheduled sync, from the hourly job: every user with PlayStation linked whose last sync is
 * PSN_SYNC_EVERY_MS old (8 hours), or who has never synced. One user failing doesn't stop the rest.
 */
export async function runPsnSync(db: Firestore, now = Date.now()) {
  const synced: string[] = [];
  const failed: string[] = [];
  const users = await db.collection('users').where('psn.accountId', '>', '').get();
  for (const user of users.docs) {
    const last = user.data()['psnSync'] as PsnSyncState | undefined;
    // A little early is fine: the hourly job may run a few minutes off.
    if (last && now - last.at < PSN_SYNC_EVERY_MS - 10 * 60_000) continue;
    const state = await syncPsnUser(db, user.id, now);
    if (state?.ok) synced.push(user.id);
    else if (state) failed.push(user.id);
  }
  return { synced: synced.length, failed: failed.length };
}

/** IGDB's external game source for the PlayStation Store (its ids are the store's concept ids). */
const PLAYSTATION_STORE = 36;

/** No PlayStation account has that Online ID. */
export class PsnNotFound extends Error {}

/**
 * Finds a PlayStation account by its Online ID and checks what the spare account can read: the
 * played games (with playtime) and the trophies. Each check is one small request.
 */
export async function checkPsnAccount(
  db: Firestore,
  onlineId: string,
  now = Date.now(),
): Promise<PsnLink> {
  const auth = { accessToken: (await psnAccessToken(db, now)).accessToken };
  let profile;
  try {
    ({ profile } = await getProfileFromUserName(auth, onlineId));
  } catch (error) {
    throw new PsnNotFound(`No PlayStation account "${onlineId}": ${(error as Error).message}`);
  }
  const readable = (read: Promise<unknown>) => read.then(() => true).catch(() => false);
  const [games, trophies] = await Promise.all([
    readable(getUserPlayedGames(auth, profile.accountId, { limit: 1, offset: 0 })),
    readable(getUserTitles(auth, profile.accountId, { limit: 1 })),
  ]);
  return {
    onlineId: profile.onlineId,
    accountId: profile.accountId,
    games,
    trophies,
    linkedAt: now,
    plus: profile.plus === 1,
  };
}

/** PlayStation Online IDs: 3–16 letters, digits, - and _. */
export const PSN_ONLINE_ID = /^[A-Za-z0-9_-]{3,16}$/;

/**
 * Links a PlayStation account to users/{uid} (field "psn"): checks it with PlayStation, saves it,
 * then matches its games to the library straight away (if that fails, the next sync does it).
 * Another PlayStation account than before: its games (and the matches) start over. Throws
 * PsnNotFound, PsnAuthError or PlayStation's own error; psnLinkError turns those into a message.
 */
export async function linkPsnAccount(
  db: Firestore,
  uid: string,
  onlineId: string,
): Promise<PsnLink> {
  const userRef = db.collection('users').doc(uid);
  const psn = await checkPsnAccount(db, onlineId);
  const before = (await userRef.get()).data()?.['psn'] as PsnLink | undefined;
  if (before && before.accountId !== psn.accountId) {
    await db.recursiveDelete(userRef.collection('psnGames'));
  }
  await userRef.set({ psn }, { merge: true });
  await refreshPsnGames(db, uid).catch((error: unknown) => console.error(error));
  return psn;
}

/** What to tell the user when linkPsnAccount fails, with the HTTP status to answer. */
export function psnLinkError(error: unknown): { status: number; message: string } {
  if (error instanceof PsnNotFound) {
    return { status: 404, message: 'No PlayStation account has that Online ID.' };
  }
  console.error(error);
  if (error instanceof PsnAuthError) {
    return { status: 503, message: 'The app can’t sign in to PlayStation right now.' };
  }
  return { status: 502, message: 'PlayStation didn’t answer. Try again in a moment.' };
}
