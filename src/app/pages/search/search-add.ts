import type { Completion, Status } from '../../../../api/_lib/models.js';
import type { GameSearchResult } from '../../core/igdb';
import type { ChoiceSheet } from '../../shared/choice-sheet';

/**
 * Where a game from Search goes: the "Add to…" sheet (Wishlist suggested for one not out yet,
 * else Backlog), and how far you got for Completed. DLC the same way since 2026-12-08 (no
 * Platinum), with its main game. Null if you cancel.
 */
export async function chooseList(
  sheet: ChoiceSheet,
  game: GameSearchResult,
): Promise<{
  status: Status;
  completion: Completion | null;
  parent: { id: number; name: string } | null;
} | null> {
  const dlc = !!game.dlcOf;
  const choice = await sheet.addTo(game.name, game.upcoming ? 'wishlist' : 'backlog', dlc);
  return choice && { ...choice, parent: game.dlcOf };
}
