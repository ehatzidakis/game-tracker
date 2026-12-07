import { describe, expect, it } from 'vitest';
import { listsByTitleId, type TitleListsAnswer } from '../../../api/_lib/psn-match.js';

/** PlayStation as getUserTrophiesForSpecificTitle answers: one list per known title id. */
function playstation(unknown: readonly string[] = [], { throws = false } = {}) {
  const asked: string[][] = [];
  const ask = async (ids: string[]): Promise<TitleListsAnswer> => {
    asked.push(ids);
    if (ids.some((id) => unknown.includes(id))) {
      // One unknown id and PlayStation refuses the whole request (psn-api returns its error).
      if (throws) throw new Error('Resource not found');
      return { error: { message: 'Resource not found' } };
    }
    return {
      titles: ids.map((id) => ({
        npTitleId: id,
        trophyTitles: [{ npCommunicationId: `NPWR-${id}` }],
      })),
    };
  };
  return { ask, asked };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `PPSA0000${i}_00`);

describe('listsByTitleId', () => {
  it('asks 5 title ids at a time', async () => {
    const { ask, asked } = playstation();
    const lists = await listsByTitleId(ids(7), ask);
    expect(asked.map((a) => a.length)).toEqual([5, 2]);
    expect(lists.get('PPSA00006_00')).toEqual(['NPWR-PPSA00006_00']);
    expect(lists.size).toBe(7);
  });

  it('keeps the other games’ lists when one title id in a batch is unknown', async () => {
    const { ask } = playstation(['PPSA00002_00']);
    const lists = await listsByTitleId(ids(5), ask);
    expect([...lists.keys()].sort()).toEqual([
      'PPSA00000_00',
      'PPSA00001_00',
      'PPSA00003_00',
      'PPSA00004_00',
    ]);
  });

  it('does the same when the request throws', async () => {
    const { ask } = playstation(['PPSA00000_00'], { throws: true });
    const lists = await listsByTitleId(ids(3), ask);
    expect([...lists.keys()].sort()).toEqual(['PPSA00001_00', 'PPSA00002_00']);
  });

  it('asks nothing without title ids', async () => {
    const { ask, asked } = playstation();
    expect((await listsByTitleId([], ask)).size).toBe(0);
    expect(asked).toEqual([]);
  });
});
