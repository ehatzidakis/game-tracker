import { retryTooMany } from '../../../api/_lib/retry-too-many.js';

describe('retryTooMany', () => {
  it('waits and tries once more when the answer is too many requests', async () => {
    const answers = [new Response('', { status: 429 }), new Response('[]', { status: 200 })];
    const send = vi.fn(async () => answers.shift()!);
    const res = await retryTooMany(send, 1);
    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('gives back a second 429 rather than trying forever', async () => {
    const send = vi.fn(async () => new Response('', { status: 429 }));
    expect((await retryTooMany(send, 1)).status).toBe(429);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
