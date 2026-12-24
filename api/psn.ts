// Links your PlayStation account: POST /api/psn { onlineId } with the Firebase ID token checks it
// with PlayStation and saves it on users/{uid} (field "psn"). DELETE /api/psn unlinks it.
// GET /api/psn?game=<igdbId> gives a game's Greek PS Store price and its history for every edition
// (a PsPriceView), from the shared store, looked up again when it's a day old; with no concept,
// conceptId is null. A DLC's view is its add-on's price; storeUrl is the page to open (the
// add-on's, else the concept's, else null).
// POST /api/psn { sales: [{ id, edition }, …] } gives the games on sale now (a SaleOffers each, by
// IGDB id, for the edition with the biggest sale for you, `plus` saying whether you have PS Plus;
// your pick, else the default, when it's as big), for the Library's On sale filter. It reads
// only what's stored and never asks the store. With `check: true` (at most 20 games) it first asks
// the store again for each one whose price wasn't checked yet today: the Wishlist's sale check. Its
// answer also has null for each game seen not to be on sale (one with no price is left out).
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { adminDb } from './_lib/admin.js';
import { json, verifyUser } from './_lib/auth.js';
import { linkPsnAccount, PSN_ONLINE_ID, psnLinkError } from './_lib/psn.js';
import { priceViewOf } from './_lib/ps-price-record.js';
import { checkedSales, psPriceFor, storedSales } from './_lib/ps-prices.js';

const LinkBody = z.object({ onlineId: z.string().trim().regex(PSN_ONLINE_ID) });
const SaleGame = z.object({
  id: z.number().int().positive(),
  edition: z.string().max(100).nullish(),
});
/** `plus`: whether you have PS Plus (unknown counts as yes), for which edition's sale is biggest. */
const SalesBody = z.object({ sales: z.array(SaleGame).max(2000), plus: z.boolean().nullish() });
/** The sale check: one batch, asked of the store. */
const CheckBody = z.object({
  sales: z.array(SaleGame).max(20),
  check: z.literal(true),
  plus: z.boolean().nullish(),
});

export async function GET(request: Request): Promise<Response> {
  if (!(await verifyUser(request))) return json({ error: 'Not signed in' }, 401);
  const game = Number(new URL(request.url).searchParams.get('game'));
  if (!Number.isInteger(game) || game <= 0) return json({ error: 'Bad request' }, 400);
  try {
    const record = await psPriceFor(adminDb(), game);
    return json(priceViewOf(record));
  } catch (error) {
    console.error(error);
    return json({ error: "Couldn't read the price" }, 502);
  }
}

export async function POST(request: Request): Promise<Response> {
  const uid = await verifyUser(request);
  if (!uid) return json({ error: 'Not signed in' }, 401);
  const body: unknown = await request.json().catch(() => null);
  if (body && typeof body === 'object' && 'check' in body) {
    const batch = CheckBody.safeParse(body);
    if (!batch.success) return json({ error: 'Bad request' }, 400);
    try {
      const { sales, plus } = batch.data;
      return json({
        sales: await checkedSales(adminDb(), sales, Date.now(), { plus: plus ?? undefined }),
      });
    } catch (error) {
      console.error(error);
      return json({ error: "Couldn't check the prices" }, 502);
    }
  }
  if (body && typeof body === 'object' && 'sales' in body) {
    const sales = SalesBody.safeParse(body);
    if (!sales.success) return json({ error: 'Bad request' }, 400);
    try {
      const plus = sales.data.plus ?? undefined;
      return json({ sales: await storedSales(adminDb(), sales.data.sales, Date.now(), plus) });
    } catch (error) {
      console.error(error);
      return json({ error: "Couldn't read the prices" }, 502);
    }
  }
  const parsed = LinkBody.safeParse(body);
  if (!parsed.success) return json({ error: 'That isn’t a PlayStation Online ID.' }, 400);
  try {
    return json(await linkPsnAccount(adminDb(), uid, parsed.data.onlineId));
  } catch (error) {
    const { status, message } = psnLinkError(error);
    return json({ error: message }, status);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const uid = await verifyUser(request);
  if (!uid) return json({ error: 'Not signed in' }, 401);
  const db = adminDb();
  const userRef = db.collection('users').doc(uid);
  // Its games and your matches go too. What was synced onto your library games stays.
  await db.recursiveDelete(userRef.collection('psnGames'));
  await userRef.set({ psn: FieldValue.delete() }, { merge: true });
  return json({ ok: true });
}
