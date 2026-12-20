// Hourly: moves pre-orders that came out today to the Backlog, sends release alerts that are
// due, announces a new What's new entry once it's live, syncs PlayStation for those whose last sync is 8 hours old, then fills in OpenCritic
// scores with whatever is left of its allowance, from the queue the daily job builds (so it
// doesn't read every library each hour). Then refreshes due PS Store prices (up to 40 lookups,
// from the daily queue) and alerts Wishlist price drops. Called by the hourly trigger with CRON_SECRET.
// With ?only=events it only sends event alerts: the trigger calls that every 5 minutes, so an
// alert "1 hour before" lands within minutes of it. (Its own path, not its own file: the free
// Vercel plan allows 12 functions; the app has 11 since push-test went on 2026-12-19.)
import { adminDb } from '../_lib/admin.js';
import { isCron, json } from '../_lib/auth.js';
import { runAnnounce, runEventAlerts, runNotify, runPreorderArrivals } from '../_lib/jobs.js';
import { runOpenCriticRefresh } from '../_lib/opencritic.js';
import { runPsPriceRefresh, runPriceAlerts } from '../_lib/ps-prices.js';
import { runPsnSync } from '../_lib/psn.js';

/** OpenCritic calls per hourly run: room for the day's searches, and quick to finish. */
const HOURLY_OPENCRITIC_CALLS = 50;
/** PS Store price lookups per hourly run. */
const HOURLY_PRICE_FETCHES = 40;

export async function GET(request: Request): Promise<Response> {
  if (!isCron(request)) return json({ error: 'Forbidden' }, 403);
  try {
    const db = adminDb();
    if (new URL(request.url).searchParams.get('only') === 'events') {
      return json({ events: await runEventAlerts(db) });
    }
    const arrivals = await runPreorderArrivals(db);
    const notify = await runNotify(db);
    // On their own: a What's new, PlayStation or OpenCritic problem never holds up alerts.
    const whatsNew = await runAnnounce(db).catch((error: unknown) => {
      console.error(error);
      return { error: "What's new failed" };
    });
    const playstation = await runPsnSync(db).catch((error: unknown) => {
      console.error(error);
      return { error: 'PlayStation sync failed' };
    });
    const opencritic = await runOpenCriticRefresh(db, Date.now(), HOURLY_OPENCRITIC_CALLS).catch(
      (error: unknown) => {
        console.error(error);
        return { error: 'OpenCritic refresh failed' };
      },
    );
    const psPrices = await runPsPriceRefresh(db, Date.now(), HOURLY_PRICE_FETCHES).catch(
      (error: unknown) => {
        console.error(error);
        return { error: 'PS price refresh failed' };
      },
    );
    const priceAlerts = await runPriceAlerts(db).catch((error: unknown) => {
      console.error(error);
      return { error: 'Price alerts failed' };
    });
    return json({ ...notify, arrivals, whatsNew, playstation, opencritic, psPrices, priceAlerts });
  } catch (error) {
    console.error(error);
    return json({ error: 'Notify failed' }, 500);
  }
}
