import type { PlaystationData, TrackedGame } from '../../../api/_lib/models.js';
import { newTrackedGame, platformEdits } from './library.service';

const counts = (bronze: number) => ({ bronze, silver: 0, gold: 0, platinum: 0 });
const list = (listId: string, platform: string, earned: number, progress: number) => ({
  earned: counts(earned),
  defined: counts(57),
  progress,
  lastEarnedAt: 5,
  platform,
  listId,
});
const village = (otherLists = true): PlaystationData => ({
  playSeconds: 3600,
  firstPlayedAt: null,
  lastPlayedAt: null,
  trophies: list('P5', 'PS5', 13, 20),
  ...(otherLists ? { otherLists: [{ trophies: list('P4', 'PS4', 26, 40) }] } : {}),
  syncedAt: 0,
});
const game = (playstation: PlaystationData) =>
  ({ igdbId: 1, name: 'Resident Evil Village', myPlatform: 'ps5', playstation }) as TrackedGame;
const details = { id: 1, name: 'Resident Evil Village', platforms: [48, 167] };

describe('newTrackedGame', () => {
  it('writes the PS Store edition picked before the game was added', () => {
    const added = newTrackedGame(details, 'backlog', null, null, 'ps5', 7, { psEdition: 'B' });
    expect(added.psEdition).toBe('B');
    expect(added.igdbId).toBe(1);
  });

  it('leaves psEdition out when none was picked', () => {
    expect('psEdition' in newTrackedGame(details, 'backlog', null, null, 'ps5', 7)).toBe(false);
    expect('psEdition' in newTrackedGame(details, 'backlog', null, null, 'ps5', 7, {})).toBe(false);
  });
});

describe('platformEdits', () => {
  it('shows the trophy list for the platform picked, at once', () => {
    const edits = platformEdits(game(village()), details, 'ps4', 7);
    expect(edits.myPlatform).toBe('ps4');
    expect(edits.updatedAt).toBe(7);
    expect(edits.playstation?.trophies?.listId).toBe('P4');
    expect(edits.playstation?.otherLists?.map((l) => l.trophies.listId)).toEqual(['P5']);
  });

  it('leaves PlayStation alone for a game with one list', () => {
    const edits = platformEdits(game(village(false)), details, 'ps4', 7);
    expect(edits.myPlatform).toBe('ps4');
    expect('playstation' in edits).toBe(false);
  });
});
