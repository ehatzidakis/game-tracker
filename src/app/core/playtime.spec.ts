import type { TrackedGame } from '../../../api/_lib/models.js';
import { formatPlaytimeHours, playedDlc, playedHours } from './playtime';

describe('formatPlaytimeHours', () => {
  it('rounds to the nearest hour, up from half past', () => {
    expect(formatPlaytimeHours(5 + 29 / 60)).toBe('5h');
    expect(formatPlaytimeHours(5.5)).toBe('6h');
    expect(formatPlaytimeHours(5 + 59 / 60)).toBe('6h');
    expect(formatPlaytimeHours(137 + 51 / 60)).toBe('138h');
    expect(formatPlaytimeHours(12)).toBe('12h');
  });

  it('says under an hour for less than half an hour, nothing for none', () => {
    expect(formatPlaytimeHours(20 / 60)).toBe('<1h');
    expect(formatPlaytimeHours(0.5)).toBe('1h');
    expect(formatPlaytimeHours(0)).toBe('');
    expect(formatPlaytimeHours(null)).toBe('');
  });
});

describe('whose time shows', () => {
  const game = (extra: Partial<TrackedGame>) =>
    ({ igdbId: 1, status: 'completed', ...extra }) as TrackedGame;

  it('is a game’s own hours, and none for DLC, wherever its hours came from', () => {
    expect(playedHours(game({ hoursPlayed: 12.5 }))).toBe(12.5);
    expect(playedHours(game({ hoursPlayed: 0 }))).toBeNull();
    expect(playedHours(game({ hoursPlayed: null }))).toBeNull();
    // PlayStation's (its main game's) and typed in, before DLC stopped asking for hours.
    const playstation = { playSeconds: 3600 } as TrackedGame['playstation'];
    expect(playedHours(game({ parentId: 1, hoursPlayed: 1, playstation }))).toBeNull();
    expect(playedHours(game({ parentId: 1, hoursPlayed: 5 }))).toBeNull();
  });

  it('counts each main game’s DLC you played: Completed, Shelved or Playing', () => {
    const dlc = (igdbId: number, parentId: number, extra: Partial<TrackedGame>) =>
      game({ igdbId, parentId, ...extra });
    const counts = playedDlc([
      game({ igdbId: 1 }),
      game({ igdbId: 2 }),
      dlc(11, 1, { status: 'completed' }),
      dlc(12, 1, { status: 'shelved' }),
      dlc(13, 1, { status: 'backlog', playing: true }),
      dlc(14, 1, { status: 'backlog' }),
      dlc(15, 1, { status: 'wishlist' }),
      dlc(21, 2, { status: 'backlog' }),
    ]);
    expect(counts.get(1)).toBe(3);
    expect(counts.get(2)).toBeUndefined();
  });
});
