import type { SaleOffers } from '../../../api/_lib/ps-price-record.js';
import type { SaleGame } from './ps-price';
import { checkOrder, countLine, runSaleCheck, SALE_BATCH, withChecked } from './sale-check';

const sale = (final: number): SaleOffers => ({
  price: { base: 5999, final, discount: null, endsAt: null },
  plusPrice: null,
});
const games = (n: number): SaleGame[] => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

describe('checkOrder', () => {
  it('puts the shown games first, in shown order, then the rest', () => {
    const order = checkOrder([5, 2], [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 5 }]);
    expect(order.map((g) => g.id)).toEqual([5, 2, 1, 3]);
  });

  it('keeps each game’s edition pick', () => {
    expect(checkOrder([2], [{ id: 1 }, { id: 2, edition: 'DLX' }])[0]).toEqual({
      id: 2,
      edition: 'DLX',
    });
  });
});

describe('runSaleCheck', () => {
  it('sends batches of 20, in order, never two at once', async () => {
    const sent: number[][] = [];
    let running = 0;
    let most = 0;
    const check = async (batch: SaleGame[]) => {
      running++;
      most = Math.max(most, running);
      sent.push(batch.map((g) => g.id));
      await Promise.resolve();
      running--;
      return {};
    };
    await runSaleCheck(games(45), check, () => undefined, new AbortController().signal);
    expect(SALE_BATCH).toBe(20);
    expect(sent.map((b) => b.length)).toEqual([20, 20, 5]);
    expect(sent[1][0]).toBe(21);
    expect(most).toBe(1);
  });

  it('gives each batch’s answer, null for a failed one, and goes on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let call = 0;
    const check = async () => {
      if (call++ === 0) throw new Error('502');
      return { '21': sale(2999) };
    };
    const answers: (Record<string, SaleOffers | null> | null)[] = [];
    await runSaleCheck(
      games(25),
      check,
      (_batch, sales) => answers.push(sales),
      new AbortController().signal,
    );
    expect(answers).toEqual([null, { '21': sale(2999) }]);
  });

  it('stops once aborted and drops the answer it was waiting for', async () => {
    const abort = new AbortController();
    const check = vi.fn(async () => {
      abort.abort();
      return {};
    });
    const onBatch = vi.fn();
    await runSaleCheck(games(45), check, onBatch, abort.signal);
    expect(check).toHaveBeenCalledTimes(1);
    expect(onBatch).not.toHaveBeenCalled();
  });
});

describe('withChecked', () => {
  it('lays the checked answers over the stored ones; null takes a game off', () => {
    const merged = withChecked(
      { '1': sale(1), '2': sale(2) },
      new Map([
        [1, null],
        [3, sale(3)],
      ]),
    );
    expect(merged).toEqual({ '2': sale(2), '3': sale(3) });
  });
});

describe('countLine', () => {
  it('counts the games, or says how far the sale check has got in the same place', () => {
    expect(countLine(6, null)).toBe('6 games');
    expect(countLine(1, null)).toBe('1 game');
    expect(countLine(6, { done: 20, total: 64 })).toBe('Checking 20 of 64');
  });
});
