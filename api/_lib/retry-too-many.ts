// IGDB allows 4 requests a second; a burst over it gets 429 Too Many Requests.

/** Sends again once, after `waitMs`, when the answer is 429; a second 429 is given back. */
export async function retryTooMany(send: () => Promise<Response>, waitMs = 300): Promise<Response> {
  const res = await send();
  if (res.status !== 429) return res;
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  return send();
}
