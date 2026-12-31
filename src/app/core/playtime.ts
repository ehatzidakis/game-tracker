// Time played is stored as hours (hoursPlayed), possibly with a fraction for the minutes:
// 34h 21m is 34.35. Older entries like 12.5 read as 12h 30m.

import { isDlc, type TrackedGame } from '../../../api/_lib/models.js';

/**
 * The hours a game shows and sorts by, null without any. A DLC never has any (since 2026-12-31):
 * PlayStation can't split a game's time, so it all belongs to the main game, which says it
 * includes its DLC (`playedDlc`). What's saved on the DLC is left alone.
 */
export function playedHours(game: Pick<TrackedGame, 'hoursPlayed' | 'parentId'>): number | null {
  return isDlc(game) ? null : game.hoursPlayed || null;
}

/** Games whose cover shows your time played: Completed, Shelved, and Backlog games you're playing. */
export function showsPlaytime(game: TrackedGame): boolean {
  return (
    game.status === 'completed' ||
    game.status === 'shelved' ||
    (game.status === 'backlog' && !!game.playing)
  );
}

/**
 * How many DLC each main game's time includes, by the main game's id: the ones in your library
 * you've played (Completed, Shelved or Playing). Games with none aren't in it.
 */
export function playedDlc(games: readonly TrackedGame[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const g of games) {
    if (g.parentId == null || !showsPlaytime(g)) continue;
    counts.set(g.parentId, (counts.get(g.parentId) ?? 0) + 1);
  }
  return counts;
}

/** 34.35 → { hours: 34, minutes: 21 }. */
export function splitPlaytime(hours: number): { hours: number; minutes: number } {
  const total = Math.round(hours * 60);
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** 34.35 → "34h 21m", 34 → "34h", 0.35 → "21m". Empty for nothing played. */
export function formatPlaytime(hours: number | null | undefined): string {
  if (!hours) return '';
  const split = splitPlaytime(hours);
  if (!split.hours && !split.minutes) return '';
  if (!split.minutes) return `${split.hours}h`;
  return split.hours ? `${split.hours}h ${split.minutes}m` : `${split.minutes}m`;
}

/** Cover badges, minutes always two digits: 34.35 → "34h 21m", 5.1 → "5h 06m". Empty for nothing played. */
export function formatPlaytimeClock(hours: number | null | undefined): string {
  if (!hours) return '';
  const split = splitPlaytime(hours);
  if (!split.hours && !split.minutes) return '';
  return `${split.hours}h ${String(split.minutes).padStart(2, '0')}m`;
}

/**
 * Whole hours for a small cover, to the nearest hour: 5h 29m → "5h", 5h 30m → "6h". Under half
 * an hour, "<1h" (rather than nothing, or 0h). Empty for nothing played.
 */
export function formatPlaytimeHours(hours: number | null | undefined): string {
  if (!hours) return '';
  const minutes = Math.round(hours * 60);
  if (!minutes) return '';
  return minutes < 30 ? '<1h' : `${Math.floor((minutes + 30) / 60)}h`;
}

/**
 * The hours and minutes fields → hours ("34", "21" → 34.35). An empty field counts as 0, both
 * empty (or both 0) → null. Anything that isn't a whole number, or minutes over 59 → undefined.
 */
export function parsePlaytime(hoursText: string, minutesText: string): number | null | undefined {
  const read = (text: string) => {
    const clean = text.trim();
    if (clean === '') return 0;
    return /^\d{1,6}$/.test(clean) ? Number(clean) : undefined;
  };
  const hours = read(hoursText);
  const minutes = read(minutesText);
  if (hours === undefined || minutes === undefined || minutes > 59) return undefined;
  const total = hours * 60 + minutes;
  return total ? total / 60 : null;
}
