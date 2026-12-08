// A game's trophies, for its Trophies page: GET /api/psn-trophies?game=<igdbId> with the Firebase
// ID token. Reads each of the game's trophy lists (the one shown, then its others: a PS4 and a
// PS5 one, say) and your progress in them from PlayStation (three requests a list, the lists at
// once) and answers with a TrophyListView per list (api/_lib/psn-trophies.ts). A DLC whose
// trophies are its main game's gets its main game's lists. Games synced before the list's id was
// kept find it by their counts on your profile, and keep it.
import {
  getTitleTrophies,
  getTitleTrophyGroups,
  getUserTitles,
  getUserTrophiesEarnedForTitle,
} from 'psn-api';
import { adminDb } from './_lib/admin.js';
import { json, verifyUser } from './_lib/auth.js';
import type { PsnLink, TrackedGame, TrophyProgress } from './_lib/models.js';
import { psnAccessToken, PsnAuthError } from './_lib/psn.js';
import { trophiesFromMain } from './_lib/psn-groups.js';
import {
  buildTrophyList,
  findTrophyList,
  type ProfileTrophyList,
  type TrophyListView,
  type UserTrophyData,
} from './_lib/psn-trophies.js';

const ENGLISH = { 'Accept-Language': 'en-GB' };

export async function GET(request: Request): Promise<Response> {
  const uid = await verifyUser(request);
  if (!uid) return json({ error: 'Not signed in' }, 401);
  const igdbId = Number(new URL(request.url).searchParams.get('game'));
  if (!Number.isInteger(igdbId) || igdbId <= 0) return json({ error: 'Bad request' }, 400);

  const db = adminDb();
  const userRef = db.collection('users').doc(uid);
  let gameRef = userRef.collection('games').doc(String(igdbId));
  const [user, gameSnap] = await Promise.all([userRef.get(), gameRef.get()]);
  const link = user.data()?.['psn'] as PsnLink | undefined;
  let game = gameSnap.data() as TrackedGame | undefined;
  if (!link) return json({ error: 'PlayStation isn’t connected.' }, 404);
  // A DLC's trophies are in its main game's lists.
  if (game && trophiesFromMain(game)) {
    gameRef = userRef.collection('games').doc(String(game.parentId));
    game = (await gameRef.get()).data() as TrackedGame | undefined;
  }
  const trophies = game?.playstation?.trophies;
  if (!trophies) return json({ error: 'PlayStation has no trophies for this game.' }, 404);
  const others = (game?.playstation?.otherLists ?? []).map((o) => o.trophies);

  try {
    const auth = { accessToken: (await psnAccessToken(db)).accessToken };
    let listId = trophies.listId;
    let serviceName = trophies.serviceName;
    if (!listId) {
      const lists: ProfileTrophyList[] = [];
      for (let offset = 0; ; offset += 800) {
        const page = await getUserTitles(auth, link.accountId, { limit: 800, offset });
        lists.push(...(page.trophyTitles as ProfileTrophyList[]));
        if (!page.trophyTitles.length || lists.length >= page.totalItemCount) break;
      }
      const found = findTrophyList(lists, trophies);
      if (!found) return json({ error: 'Couldn’t find this game’s trophies on PlayStation.' }, 404);
      listId = found.npCommunicationId;
      serviceName = found.npServiceName;
      // On the document the trophies were read from (the main game's, for a DLC).
      await gameRef.update({
        'playstation.trophies.listId': listId,
        'playstation.trophies.serviceName': serviceName,
      });
    }
    const read = async (list: TrophyProgress & { listId: string }): Promise<TrophyListView> => {
      const service =
        list.serviceName ?? (list.platform.toUpperCase().includes('PS5') ? 'trophy2' : 'trophy');
      const options = { npServiceName: service, headerOverrides: ENGLISH } as const;
      const [title, mine, groups] = await Promise.all([
        getTitleTrophies(auth, list.listId, 'all', options),
        getUserTrophiesEarnedForTitle(auth, link.accountId, list.listId, 'all', options),
        getTitleTrophyGroups(auth, list.listId, options),
      ]);
      return buildTrophyList(
        list.listId,
        list.platform,
        title.trophies,
        mine.trophies as UserTrophyData[],
        groups.trophyGroups,
      );
    };
    const [shown, ...rest] = await Promise.allSettled([
      read({ ...trophies, listId, serviceName }),
      ...others.filter((o) => o.listId).map((o) => read(o as TrophyProgress & { listId: string })),
    ]);
    // The list shown failing is the page's error; another one is left out.
    if (shown.status === 'rejected') throw shown.reason;
    const lists = [shown.value];
    for (const other of rest) {
      if (other.status === 'fulfilled') lists.push(other.value);
      else console.error(`Another trophy list of game ${igdbId} failed`, other.reason);
    }
    return json(lists);
  } catch (error) {
    console.error(`Trophies for game ${igdbId} failed`, error);
    if (error instanceof PsnAuthError) {
      return json({ error: 'PlayStation needs a new token, so trophies can’t be read.' }, 503);
    }
    return json({ error: 'PlayStation didn’t answer. Try again in a moment.' }, 502);
  }
}
