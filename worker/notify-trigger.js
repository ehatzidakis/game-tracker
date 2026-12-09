// Cloudflare Worker: calls the app's alert job every hour at :02, and its event alerts every
// 5 minutes (so "1 hour before" an event lands within minutes of it).
// Vercel's free plan only runs scheduled jobs once a day, which can't honour the alert time
// you pick in Settings. Deploy steps are in worker/README.md.
const EVERY_5_MINUTES = '*/5 * * * *';

export default {
  async scheduled(event, env, ctx) {
    const path = event.cron === EVERY_5_MINUTES ? '/api/cron/notify?only=events' : '/api/cron/notify';
    ctx.waitUntil(
      fetch(`${env.APP_URL}${path}`, {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }).then(async (res) => console.log(path, res.status, await res.text())),
    );
  },
};
